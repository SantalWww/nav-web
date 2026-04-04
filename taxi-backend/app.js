// taxi-backend/app.js
import 'dotenv/config' // 加载环境变量
import express from 'express'
import cors from 'cors'
import bodyParser from 'body-parser'
import mysql from 'mysql2/promise'
import crypto from 'crypto' // 用于MD5加密和生成token
import process from 'node:process'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import jwt from 'jsonwebtoken'

import multer from 'multer'
import path from 'path'
import fs from 'fs'

// 创建express实例
const app = express()
const PORT = process.env.PORT || 3000

// ====================== 中间件配置 ======================
app.use(cors())
app.use(bodyParser.json())
app.use(bodyParser.urlencoded({ extended: true }))
// 静态资源服务（上传的文件）
app.use('/uploads', express.static('uploads'))

// ====================== Multer配置 ======================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = 'uploads/'
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir)
    }
    cb(null, uploadDir)
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    const ext = path.extname(file.originalname) || '.jpg'
    cb(null, file.fieldname + '-' + uniqueSuffix + ext)
  }
})
const upload = multer({ storage: storage })

// ====================== MySQL连接池配置 ======================
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'taxi_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
})

// 测试MySQL连接
const testDBConnection = async () => {
  try {
    await pool.execute('SELECT 1')
    // 成功连接不再单独输出，由启动时的日志统一展示
  } catch (err) {
    console.error('❌ 数据库连接失败：', err.message)
    process.exit(1)
  }
}

// 简易迁移：确保数据库表和字段存在
const migrateSchema = async () => {
  let migrationCount = 0
  try {
    // 1. 迁移 orders 表
    const [rows] = await pool.query("SHOW COLUMNS FROM orders LIKE 'status'")
    const type = rows?.[0]?.Type || ''
    if (type && !type.includes('picked_up')) {
      await pool.query(
        "ALTER TABLE orders MODIFY COLUMN status ENUM('pending','accepted','picked_up','finished','cancelled') NOT NULL DEFAULT 'pending'"
      )
      migrationCount++
    }

    // 2. 迁移 users 表
    const [userCols] = await pool.query('SHOW COLUMNS FROM users')
    const userFields = userCols.map((c) => c.Field)

    const userFieldsToAdd = [
      { name: 'phone', type: 'VARCHAR(20) DEFAULT NULL' },
      { name: 'plate', type: 'VARCHAR(20) DEFAULT NULL' },
      { name: 'car_model', type: 'VARCHAR(50) DEFAULT NULL' },
      { name: 'avatar', type: 'VARCHAR(255) DEFAULT NULL' },
      { name: 'balance', type: 'DECIMAL(10,2) NOT NULL DEFAULT 10000.00' },
      {
        name: 'status',
        type: "ENUM('active', 'disabled') NOT NULL DEFAULT 'active'"
      },
      { name: 'gender', type: "VARCHAR(10) DEFAULT 'unknown'" },
      { name: 'average_rating', type: 'DECIMAL(3,2) NOT NULL DEFAULT 5.00' }
    ]

    for (const field of userFieldsToAdd) {
      if (!userFields.includes(field.name)) {
        await pool.query(`ALTER TABLE users ADD COLUMN ${field.name} ${field.type}`)
        migrationCount++
      }
    }

    // 2.5 迁移 orders 表（更多字段）
    const [orderCols] = await pool.query('SHOW COLUMNS FROM orders')
    const orderFields = orderCols.map((c) => c.Field)
    const orderFieldsToAdd = [
      { name: 'refund_status', type: "ENUM('none', 'refunded') NOT NULL DEFAULT 'none'" },
      { name: 'rating', type: 'TINYINT DEFAULT NULL' },
      { name: 'comment', type: 'TEXT DEFAULT NULL' },
      { name: 'rating_skipped', type: 'TINYINT(1) NOT NULL DEFAULT 0' }
    ]

    for (const field of orderFieldsToAdd) {
      if (!orderFields.includes(field.name)) {
        await pool.query(`ALTER TABLE orders ADD COLUMN ${field.name} ${field.type}`)
        migrationCount++
      }
    }

    // 3. 创建/重建表
    const [driverItemsCols] = await pool.query('SHOW COLUMNS FROM driver_items')
    const driverItemsFields = driverItemsCols.map((c) => c.Field)
    if (!driverItemsFields.includes('user_id')) {
      await pool.query('DROP TABLE IF EXISTS driver_items')
      await pool.query(`
        CREATE TABLE driver_items (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          name VARCHAR(50) NOT NULL,
          price DECIMAL(10, 2) NOT NULL,
          type ENUM('shared', 'disposable') NOT NULL DEFAULT 'shared',
          create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `)
      migrationCount++
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        item_id INT NOT NULL,
        name VARCHAR(50) NOT NULL,
        price DECIMAL(10, 2) NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `)

    await pool.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        type ENUM('recharge', 'withdraw', 'payment', 'income', 'refund', 'adjustment') NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        balance_after DECIMAL(10, 2) NOT NULL,
        description VARCHAR(255) DEFAULT NULL,
        create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `)

    await pool.query(`
      CREATE TABLE IF NOT EXISTS order_favorites (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        order_id INT NOT NULL,
        create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY \`idx_user_order\` (\`user_id\`, \`order_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `)

    // 7. 角色检查
    const roleType = userCols.find((c) => c.Field === 'role')?.Type || ''
    if (roleType && !roleType.includes('admin')) {
      await pool.query(
        "ALTER TABLE users MODIFY COLUMN role ENUM('passenger','driver','admin') NOT NULL DEFAULT 'passenger'"
      )
      migrationCount++
    }

    // 8. 创建默认管理员账号
    const [adminExists] = await pool.execute(
      'SELECT id FROM users WHERE username = ?',
      ['admin']
    )
    if (adminExists.length === 0) {
      const md5Password = crypto
        .createHash('md5')
        .update('admin123')
        .digest('hex')
      await pool.execute(
        'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
        ['admin', md5Password, 'admin']
      )
      migrationCount++
    }

    if (migrationCount > 0) {
      console.log(`🛠️ 数据库迁移完成，共执行了 ${migrationCount} 项变更`)
    }
  } catch (e) {
    console.warn('⚠️ 数据库初始化检查完成（部分警告已忽略）')
  }
}

// 鉴权中间件（校验JWT）
const auth = (req, res, next) => {
  const header = req.headers.authorization || ''
  const token = header.split(' ')[1]
  if (!token) {
    return res.status(401).json({ code: 401, msg: '未授权', data: null })
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret_change_me')
    req.user = payload
    next()
  } catch (e) {
    return res.status(401).json({ code: 401, msg: '登录已失效，请重新登录', data: null })
  }
}

// 管理员鉴权中间件
const adminAuth = (req, res, next) => {
  auth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ code: 403, msg: '无权访问', data: null })
    }
    next()
  })
}

// ====================== 地图相关接口 ======================
app.get('/api/map/inputtips', async (req, res) => {
  try {
    const { keywords, city, location } = req.query
    if (!keywords) return res.json({ code: 400, msg: '请输入关键字' })

    const key = process.env.AMAP_WEB_SERVICE_KEY

    // 构造请求 URL，增加 location 参数实现就近优先
    let url = `https://restapi.amap.com/v3/assistant/inputtips?key=${key}&keywords=${encodeURIComponent(keywords)}&city=${encodeURIComponent(city || '全国')}&datatype=all`

    if (location) {
      url += `&location=${encodeURIComponent(location)}`
    }

    const response = await fetch(url)
    const data = await response.json()

    if (data.status === '1') {
      res.json({
        code: 200,
        msg: '获取建议成功',
        data: data.tips || []
      })
    } else {
      res.json({ code: 400, msg: data.info || '获取建议失败' })
    }
  } catch (err) {
    console.error('输入建议接口报错：', err)
    res.json({ code: 500, msg: '服务异常', data: [] })
  }
})

app.get('/api/map/poisearch', async (req, res) => {
  try {
    const { keywords, city } = req.query
    if (!keywords) return res.json({ code: 400, msg: '请输入关键字' })

    const key = process.env.AMAP_WEB_SERVICE_KEY
    // 使用 V5 版本关键字搜索接口
    const url = `https://restapi.amap.com/v5/place/text?key=${key}&keywords=${encodeURIComponent(keywords)}&region=${encodeURIComponent(city || '全国')}`

    const response = await fetch(url)
    const data = await response.json()

    if (data.status === '1') {
      res.json({
        code: 200,
        msg: '搜索成功',
        data: data.pois || []
      })
    } else {
      res.json({ code: 400, msg: data.info || '搜索失败' })
    }
  } catch (err) {
    console.error('POI搜索接口报错：', err)
    res.json({ code: 500, msg: '服务异常', data: [] })
  }
})

app.get('/api/map/geocode', async (req, res) => {
  try {
    const { address } = req.query
    if (!address) return res.json({ code: 400, msg: '请输入有效的目的地地址' })

    const baseLng = 116.404
    const baseLat = 39.915
    const lng = Number((baseLng + (Math.random() - 0.5) * 0.2).toFixed(6))
    const lat = Number((baseLat + (Math.random() - 0.5) * 0.2).toFixed(6))

    res.json({
      code: 200,
      msg: '地址解析成功',
      data: { lng, lat }
    })
  } catch (err) {
    console.error('地址解析接口报错：', err)
    res.json({ code: 500, msg: '地址解析失败，请重试', data: null })
  }
})

app.get('/api/map/calc-fee', async (req, res) => {
  try {
    const { startLng, startLat, endLng, endLat } = req.query
    if (!startLng || !startLat || !endLng || !endLat) {
      return res.json({ code: 400, msg: '缺少经纬度参数' })
    }
    const fee = Math.floor(Math.random() * 25) + 5

    res.json({
      code: 200,
      msg: '费用计算成功',
      data: { fee }
    })
  } catch (err) {
    console.error('费用计算接口报错：', err)
    res.json({ code: 500, msg: '费用计算失败，请重试', data: null })
  }
})

// ====================== 上传接口 ======================
app.post('/api/upload', auth, upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.json({ code: 400, msg: '未上传文件' })
    }
    // 返回相对路径，由前端拼接域名，方便部署
    // 例如：/uploads/file-123456789.jpg
    const fileUrl = `/uploads/${req.file.filename}`
    res.json({
      code: 200,
      msg: '上传成功',
      data: { url: fileUrl }
    })
  } catch (err) {
    console.error('上传文件报错：', err)
    res.json({ code: 500, msg: '上传失败' })
  }
})

// ====================== 订单相关接口（受保护） ======================
app.post('/api/order/create', auth, async (req, res) => {
  try {
    const { userId, role, start, startLng, startLat, end, endLng, endLat, fee } = req.body

    console.log('[Create Order Debug] Body:', req.body);

    if (!userId || !start || !end || !fee) {
      return res.json({ code: 400, msg: '参数不全：用户ID、起点、终点、费用不能为空' })
    }

    // 确保数值类型正确
    const sLng = Number(startLng) || 0
    const sLat = Number(startLat) || 0
    const eLng = Number(endLng) || 0
    const eLat = Number(endLat) || 0
    const orderFee = Number(fee) || 0
    // 确保role有默认值
    const orderRole = role || 'passenger'

    const query = `INSERT INTO orders (user_id, role, start, start_lng, start_lat, end, end_lng, end_lat, fee) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const params = [userId, orderRole, start, sLng, sLat, end, eLng, eLat, orderFee];

    console.log('[Create Order Debug] SQL:', query);
    console.log('[Create Order Debug] Params:', params);

    const [result] = await pool.execute(query, params)

    const newOrder = {
      id: result.insertId,
      user_id: userId,
      role: orderRole,
      start,
      start_lng: sLng,
      start_lat: sLat,
      end,
      end_lng: eLng,
      end_lat: eLat,
      fee: orderFee,
      status: 'pending',
      create_time: new Date()
    }

    // 广播给所有司机：有新订单了
    io.emit('order:new', newOrder)

    res.json({
      code: 200,
      msg: '订单创建成功',
      data: newOrder
    })
  } catch (err) {
    console.error('创建订单报错：', err)
    res.json({ code: 500, msg: '订单创建失败，请重试', data: null })
  }
})

app.get('/api/order/list', auth, async (req, res) => {
  try {
    const { role, userId, favorites } = req.query
    const currentUserId = req.user.id

    let sql = `
      SELECT o.*,
             CASE WHEN f.id IS NOT NULL THEN 1 ELSE 0 END as is_favorite
      FROM orders o
      LEFT JOIN order_favorites f ON o.id = f.order_id AND f.user_id = ?
      WHERE 1=1
    `
    const params = [currentUserId]

    if (role === 'passenger') {
      if (userId) {
        sql += ' AND o.user_id = ?'
        params.push(userId)
      }
      if (favorites === 'true' || favorites === '1') {
        sql += ' AND f.id IS NOT NULL'
      }
    } else if (role === 'driver') {
      sql += ' AND (o.status = "pending" OR o.driver_id = ?)'
      params.push(userId)
    } else {
      if (userId) {
        sql += ' AND o.user_id = ?'
        params.push(userId)
      }
    }

    sql += ' ORDER BY o.create_time DESC'

    const [rows] = await pool.execute(sql, params)

    res.json({
      code: 200,
      msg: '获取订单列表成功',
      data: rows
    })
  } catch (err) {
    console.error('获取订单列表报错：', err)
    res.json({ code: 500, msg: '获取订单列表失败，请重试', data: null })
  }
})

// 收藏/取消收藏订单
app.post('/api/order/favorite', auth, async (req, res) => {
  try {
    const { orderId, isFavorite } = req.body
    const userId = req.user.id

    if (!orderId) {
      return res.json({ code: 400, msg: '缺少订单ID' })
    }

    if (isFavorite) {
      await pool.execute(
        'INSERT IGNORE INTO order_favorites (user_id, order_id) VALUES (?, ?)',
        [userId, orderId]
      )
    } else {
      await pool.execute(
        'DELETE FROM order_favorites WHERE user_id = ? AND order_id = ?',
        [userId, orderId]
      )
    }

    res.json({ code: 200, msg: '操作成功' })
  } catch (err) {
    console.error('操作收藏报错：', err)
    res.json({ code: 500, msg: '操作失败' })
  }
})

app.get('/api/order/detail/:id', auth, async (req, res) => {
  try {
    const { id } = req.params
    if (!id || isNaN(Number(id))) {
      return res.json({ code: 400, msg: '无效的订单ID', data: null })
    }

    // 联查司机和乘客信息
    // 强制使用最清晰的字段选择，避免任何可能的冲突
    const query = `
      SELECT
        o.id, o.user_id, o.driver_id, o.role, o.start, o.start_lng, o.start_lat,
        o.end, o.end_lng, o.end_lat, o.fee, o.status, o.create_time,
        o.rating, o.comment, o.rating_skipped,
        u_driver.username AS driver_name,
        u_driver.phone AS driver_phone,
        u_driver.plate AS driver_plate,
        u_driver.car_model AS driver_car_model,
        u_driver.avatar AS driver_avatar,
        u_driver.average_rating AS driver_average_rating,
        u_pass.username AS user_name,
        u_pass.phone AS user_phone,
        u_pass.avatar AS user_avatar
      FROM orders o
      LEFT JOIN users AS u_driver ON o.driver_id = u_driver.id
      LEFT JOIN users AS u_pass ON o.user_id = u_pass.id
      WHERE o.id = ?
    `
    const [rows] = await pool.execute(query, [id])

    if (rows.length === 0) {
      return res.json({ code: 404, msg: '订单不存在', data: null })
    }

    res.json({
      code: 200,
      msg: '获取订单详情成功',
      data: rows[0]
    })
  } catch (err) {
    console.error('获取订单详情报错：', err)
    res.json({ code: 500, msg: '获取订单详情失败，请重试', data: null })
  }
})

// 乘客跳过评分
app.post('/api/order/skip-rating', auth, async (req, res) => {
  try {
    const { orderId } = req.body
    if (!orderId) {
      return res.json({ code: 400, msg: '参数不全' })
    }

    await pool.execute(
      'UPDATE orders SET rating_skipped = 1 WHERE id = ?',
      [orderId]
    )

    res.json({ code: 200, msg: '已跳过评价' })
  } catch (err) {
    console.error('跳过评分报错：', err)
    res.json({ code: 500, msg: '跳过评分失败' })
  }
})

app.post('/api/order/accept', auth, async (req, res) => {
  try {
    const { orderId, driverId } = req.body

    if (!orderId || !driverId) {
      return res.json({ code: 400, msg: '参数不全', data: null })
    }

    const [rows] = await pool.execute(
      'SELECT * FROM orders WHERE id = ? AND status = ?',
      [orderId, 'pending']
    )

    if (rows.length === 0) {
      return res.json({ code: 400, msg: '订单不存在或已被接单', data: null })
    }

    await pool.execute(
      'UPDATE orders SET status = ?, driver_id = ? WHERE id = ?',
      ['accepted', driverId, orderId]
    )

    io.to(`order:${orderId}`).emit('order:status', { orderId, status: 'accepted', driverId })

    res.json({
      code: 200,
      msg: '接单成功',
      data: { orderId }
    })
  } catch (err) {
    console.error('司机接单报错：', err)
    res.json({ code: 500, msg: '接单失败，请重试', data: null })
  }
})

// 取消订单（乘客/司机）
app.post('/api/order/cancel', auth, async (req, res) => {
  try {
    const uid = req.user?.id
    const urole = req.user?.role
    const { orderId, userId, role } = req.body

    console.log(`[Cancel Debug] uid=${uid}, urole=${urole}, body=${JSON.stringify(req.body)}`)

    if (!orderId) return res.json({ code: 400, msg: '缺少订单ID', data: null })

    // 移除前端参数的一致性强校验，改用 Token 直接鉴权
    // if (userId && Number(userId) !== Number(uid)) ...
    // if (role && role !== urole) ...

    const [rows] = await pool.execute('SELECT id, user_id, driver_id, status FROM orders WHERE id = ?', [orderId])
    if (!rows.length) return res.json({ code: 404, msg: '订单不存在', data: null })
    const order = rows[0]

    // 权限与状态限制：
    // - 乘客可在 pending/accepted 阶段取消
    // - 司机可在 accepted 阶段取消（未接到乘客）
    let allowed = false

    // 乘客取消逻辑
    if (urole === 'passenger') {
      if (Number(order.user_id) === Number(uid)) {
        if (order.status === 'pending' || order.status === 'accepted') {
          allowed = true
        } else {
          return res.json({ code: 400, msg: '当前订单状态不可取消', data: null })
        }
      } else {
        return res.json({ code: 403, msg: '无权操作他人订单', data: null })
      }
    }

    // 司机取消逻辑
    else if (urole === 'driver') {
      if (Number(order.driver_id) === Number(uid)) {
        if (order.status === 'accepted') {
          allowed = true
        } else {
          return res.json({ code: 400, msg: '当前订单状态不可取消', data: null })
        }
      } else {
        return res.json({ code: 403, msg: '无权操作他人订单', data: null })
      }
    }

    if (!allowed) return res.json({ code: 400, msg: '操作不被允许', data: null })

    await pool.execute('UPDATE orders SET status = ? WHERE id = ?', ['cancelled', orderId])
    io.to(`order:${orderId}`).emit('order:status', { orderId, status: 'cancelled', cancelledBy: urole, userId: uid })
    return res.json({ code: 200, msg: '订单已取消', data: { orderId } })
  } catch (err) {
    console.error('取消订单报错：', err)
    res.json({ code: 500, msg: '取消失败，请重试', data: null })
  }
})

// 司机确认乘客上车（accepted -> picked_up）
app.post('/api/order/pickup', auth, async (req, res) => {
  try {
    const { orderId, driverId } = req.body
    if (!orderId || !driverId) return res.json({ code: 400, msg: '参数不全' })

    const [rows] = await pool.execute(
      'SELECT * FROM orders WHERE id = ? AND status = ? AND driver_id = ?',
      [orderId, 'accepted', driverId]
    )
    if (rows.length === 0) {
      return res.json({ code: 400, msg: '订单状态不允许或司机不匹配', data: null })
    }
    await pool.execute('UPDATE orders SET status = ? WHERE id = ?', ['picked_up', orderId])
    io.to(`order:${orderId}`).emit('order:status', { orderId, status: 'picked_up', driverId })
    res.json({ code: 200, msg: '已标记上车', data: { orderId } })
  } catch (err) {
    console.error('标记上车报错：', err)
    res.json({ code: 500, msg: '操作失败，请重试', data: null })
  }
})

// 司机确认完成（picked_up -> finished）
app.post('/api/order/finish', auth, async (req, res) => {
  try {
    const { orderId, driverId } = req.body
    if (!orderId || !driverId) return res.json({ code: 400, msg: '参数不全' })

    const [rows] = await pool.execute(
      'SELECT * FROM orders WHERE id = ? AND status = ? AND driver_id = ?',
      [orderId, 'picked_up', driverId]
    )
    if (rows.length === 0) {
      return res.json({ code: 400, msg: '订单状态不允许或司机不匹配', data: null })
    }
    const order = rows[0]
    await pool.execute('UPDATE orders SET status = ? WHERE id = ?', ['finished', orderId])

    // 执行支付与收益结算
    await pool.query('START TRANSACTION')
    try {
      // 1. 获取乘客和司机余额
      const [pass] = await pool.execute('SELECT balance FROM users WHERE id = ?', [order.user_id])
      const [driv] = await pool.execute('SELECT balance FROM users WHERE id = ?', [order.driver_id])

      // 1.5 获取订单消费物品总额
      const [items] = await pool.execute('SELECT SUM(price * quantity) as itemsTotal FROM order_items WHERE order_id = ?', [orderId])
      const itemsTotal = Number(items[0].itemsTotal || 0)

      let passBalance = Number(pass[0].balance)
      let drivBalance = Number(driv[0].balance)
      const tripFee = Number(order.fee)
      const totalFee = tripFee + itemsTotal

      // 2. 扣除乘客余额并记录
      passBalance -= totalFee
      await pool.execute('UPDATE users SET balance = ? WHERE id = ?', [passBalance, order.user_id])
      await pool.execute(
        'INSERT INTO transactions (user_id, type, amount, balance_after, description) VALUES (?, ?, ?, ?, ?)',
        [order.user_id, 'payment', -totalFee, passBalance, `支付打车费用（订单号：${orderId}，含物品费用 ¥${itemsTotal.toFixed(2)}）`]
      )

      // 3. 增加司机余额并记录
      drivBalance += totalFee
      await pool.execute('UPDATE users SET balance = ? WHERE id = ?', [drivBalance, order.driver_id])
      await pool.execute(
        'INSERT INTO transactions (user_id, type, amount, balance_after, description) VALUES (?, ?, ?, ?, ?)',
        [order.driver_id, 'income', totalFee, drivBalance, `行程收益（订单号：${orderId}，含物品收益 ¥${itemsTotal.toFixed(2)}）`]
      )

      await pool.query('COMMIT')
    } catch (payErr) {
      await pool.query('ROLLBACK')
      console.error('支付结算失败：', payErr)
    }

    io.to(`order:${orderId}`).emit('order:status', { orderId, status: 'finished', driverId })
    res.json({ code: 200, msg: '订单已完成', data: { orderId } })
  } catch (err) {
    console.error('标记完成报错：', err)
    res.json({ code: 500, msg: '操作失败，请重试', data: null })
  }
})

// 乘客提交评分
app.post('/api/order/rate', auth, async (req, res) => {
  try {
    const { orderId, rating, comment } = req.body
    if (!orderId || rating === undefined) {
      return res.json({ code: 400, msg: '参数不全' })
    }

    // 1. 获取订单并验证状态
    const [orders] = await pool.execute(
      'SELECT driver_id, status FROM orders WHERE id = ?',
      [orderId]
    )
    if (orders.length === 0) {
      return res.json({ code: 404, msg: '订单不存在' })
    }
    const order = orders[0]
    if (order.status !== 'finished') {
      return res.json({ code: 400, msg: '只能对已完成的订单进行评分' })
    }

    // 2. 更新订单评分
    await pool.execute(
      'UPDATE orders SET rating = ?, comment = ? WHERE id = ?',
      [rating, comment || '默认五星好评！', orderId]
    )

    // 3. 重新计算司机平均分
    if (order.driver_id) {
      const [ratings] = await pool.execute(
        'SELECT AVG(rating) as avgRating FROM orders WHERE driver_id = ? AND rating IS NOT NULL',
        [order.driver_id]
      )
      const newAvgRating = ratings[0].avgRating || 5.0
      await pool.execute(
        'UPDATE users SET average_rating = ? WHERE id = ?',
        [newAvgRating, order.driver_id]
      )
    }

    res.json({ code: 200, msg: '评价成功' })
  } catch (err) {
    console.error('评价订单报错：', err)
    res.json({ code: 500, msg: '评价失败，请重试', data: null })
  }
})

// 司机端：获取今日数据
app.get('/api/driver/stats', auth, async (req, res) => {
  try {
    const driverId = req.user.id
    if (req.user.role !== 'driver') return res.json({ code: 403, msg: '无权访问', data: null })

    // 获取今日0点时间戳
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayStr = today.toISOString().slice(0, 19).replace('T', ' ')

    const [rows] = await pool.execute(
      `SELECT COUNT(*) as count, SUM(fee) as income
       FROM orders
       WHERE driver_id = ? AND status = 'finished' AND create_time >= ?`,
      [driverId, todayStr]
    )

    const [driver] = await pool.execute(
      'SELECT average_rating FROM users WHERE id = ?',
      [driverId]
    )

    res.json({
      code: 200,
      msg: '获取数据成功',
      data: {
        todayCount: rows[0].count || 0,
        todayIncome: rows[0].income || 0,
        serviceScore: driver[0]?.average_rating || 5.0
      }
    })
  } catch (err) {
    console.error('获取司机数据报错：', err)
    res.json({ code: 500, msg: '获取数据失败', data: null })
  }
})

// 获取推荐订单（司机端调用）
app.get('/api/driver/recommend', auth, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM orders WHERE status = "pending" ORDER BY create_time DESC LIMIT 1'
    )
    res.json({
      code: 200,
      msg: '获取成功',
      data: rows.length > 0 ? rows[0] : null
    })
  } catch (err) {
    console.error('获取推荐订单报错：', err)
    res.json({ code: 500, msg: '获取推荐失败', data: null })
  }
})

// ====================== 司机物品管理接口 ======================

// 获取司机物品列表
app.get('/api/driver/items', auth, async (req, res) => {
  try {
    const userId = req.user.id
    console.log('[Debug] 获取司机物品, userId:', userId)
    const [rows] = await pool.execute(
      'SELECT *, 0 as is_default FROM driver_items WHERE user_id = ? ORDER BY create_time DESC',
      [userId]
    )

    // 系统默认物品
    const defaultItems = [
      { id: -1, name: '雨伞', price: 3.0, type: 'shared', is_default: 1 },
      { id: -2, name: '充电宝', price: 3.0, type: 'shared', is_default: 1 }
    ]

    res.json({ code: 200, msg: '获取成功', data: [...defaultItems, ...rows] })
  } catch (err) {
    console.error('[Debug] 获取司机物品失败：', err)
    res.json({ code: 500, msg: '获取失败' })
  }
})

// 添加或更新司机物品
app.post('/api/driver/items', auth, async (req, res) => {
  try {
    const userId = req.user.id
    const { id, name, price, type } = req.body
    console.log('[Debug] 操作司机物品, userId:', userId, 'body:', req.body)
    if (!name || !price || !type) {
      return res.json({ code: 400, msg: '参数不完整' })
    }

    if (id) {
      // 更新
      await pool.execute(
        'UPDATE driver_items SET name = ?, price = ?, type = ? WHERE id = ? AND user_id = ?',
        [name, price, type, id, userId]
      )
      res.json({ code: 200, msg: '更新成功' })
    } else {
      // 新增
      await pool.execute(
        'INSERT INTO driver_items (user_id, name, price, type) VALUES (?, ?, ?, ?)',
        [userId, name, price, type]
      )
      res.json({ code: 200, msg: '添加成功' })
    }
  } catch (err) {
    console.error('[Debug] 操作司机物品失败：', err)
    res.json({ code: 500, msg: '操作失败' })
  }
})

// 删除司机物品
app.delete('/api/driver/items/:id', auth, async (req, res) => {
  try {
    const userId = req.user.id
    const { id } = req.params
    await pool.execute('DELETE FROM driver_items WHERE id = ? AND user_id = ?', [
      id,
      userId
    ])
    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    console.error('删除司机物品失败：', err)
    res.json({ code: 500, msg: '删除失败' })
  }
})

// ====================== 订单物品消费接口 ======================

// 乘客获取订单关联司机的物品列表
app.get('/api/order/driver-items/:orderId', auth, async (req, res) => {
  try {
    const { orderId } = req.params
    const [orders] = await pool.execute(
      'SELECT driver_id FROM orders WHERE id = ?',
      [orderId]
    )
    if (orders.length === 0 || !orders[0].driver_id) {
      return res.json({ code: 200, msg: '司机未接单', data: [] })
    }
    const driverId = orders[0].driver_id
    const [rows] = await pool.execute(
      'SELECT * FROM driver_items WHERE user_id = ?',
      [driverId]
    )

    // 系统默认物品
    const defaultItems = [
      { id: -1, name: '雨伞', price: 3.0, type: 'shared' },
      { id: -2, name: '充电宝', price: 3.0, type: 'shared' }
    ]

    res.json({ code: 200, msg: '获取成功', data: [...defaultItems, ...rows] })
  } catch (err) {
    console.error('获取订单司机物品失败：', err)
    res.json({ code: 500, msg: '获取失败' })
  }
})

// 乘客消费物品（添加到订单）
app.post('/api/order/consume-item', auth, async (req, res) => {
  try {
    const { orderId, itemId, name, price, quantity } = req.body
    if (!orderId || !itemId || !name || !price) {
      return res.json({ code: 400, msg: '参数不完整' })
    }

    // 检查是否已添加过，如果已添加则累加数量
    const [exists] = await pool.execute(
      'SELECT id, quantity FROM order_items WHERE order_id = ? AND item_id = ?',
      [orderId, itemId]
    )

    if (exists.length > 0) {
      await pool.execute(
        'UPDATE order_items SET quantity = quantity + ? WHERE id = ?',
        [quantity || 1, exists[0].id]
      )
    } else {
      await pool.execute(
        'INSERT INTO order_items (order_id, item_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)',
        [orderId, itemId, name, price, quantity || 1]
      )
    }
    // 发送 Socket 通知，让订单相关人员刷新物品列表
    io.to(`order:${orderId}`).emit('order:items_updated', { orderId })

    res.json({ code: 200, msg: '添加成功' })
  } catch (err) {
    console.error('消费物品失败：', err)
    res.json({ code: 500, msg: '操作失败' })
  }
})

// 更新已消费物品数量
app.put('/api/order/consume-item/:id', auth, async (req, res) => {
  try {
    const { id } = req.params
    const { quantity } = req.body
    if (quantity <= 0) {
      await pool.execute('DELETE FROM order_items WHERE id = ?', [id])
    } else {
      await pool.execute('UPDATE order_items SET quantity = ? WHERE id = ?', [
        quantity,
        id
      ])
    }
    // 发送 Socket 通知
    const [itemRows] = await pool.execute('SELECT order_id FROM order_items WHERE id = ?', [id])
    if (itemRows.length > 0) {
      io.to(`order:${itemRows[0].order_id}`).emit('order:items_updated', { orderId: itemRows[0].order_id })
    }

    res.json({ code: 200, msg: '更新成功' })
  } catch (err) {
    console.error('更新消费物品失败：', err)
    res.json({ code: 500, msg: '更新失败' })
  }
})

// 删除已消费物品
app.delete('/api/order/consume-item/:id', auth, async (req, res) => {
  try {
    const { id } = req.params
    // 获取订单ID以便发送通知
    const [itemRows] = await pool.execute('SELECT order_id FROM order_items WHERE id = ?', [id])
    const orderId = itemRows.length > 0 ? itemRows[0].order_id : null

    await pool.execute('DELETE FROM order_items WHERE id = ?', [id])

    if (orderId) {
      io.to(`order:${orderId}`).emit('order:items_updated', { orderId })
    }

    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    console.error('删除消费物品失败：', err)
    res.json({ code: 500, msg: '删除失败' })
  }
})

// 获取订单已消费物品
app.get('/api/order/items/:orderId', auth, async (req, res) => {
  try {
    const { orderId } = req.params
    const [rows] = await pool.execute(
      'SELECT * FROM order_items WHERE order_id = ?',
      [orderId]
    )
    res.json({ code: 200, msg: '获取成功', data: rows })
  } catch (err) {
    console.error('获取订单物品失败：', err)
    res.json({ code: 500, msg: '获取失败' })
  }
})

// 获取用户信息接口
app.get('/api/user/info/:id', auth, async (req, res) => {
  try {
    const { id } = req.params
    // 只能查自己的，或者有权限控制
    if (Number(req.user.id) !== Number(id)) {
      return res.json({ code: 403, msg: '无权访问' })
    }

    const [rows] = await pool.execute(
      'SELECT id, username, role, phone, plate, car_model as carModel, avatar, balance, status, gender, average_rating as averageRating FROM users WHERE id = ?',
      [id]
    )

    if (rows.length === 0) {
      return res.json({ code: 404, msg: '用户不存在' })
    }

    res.json({
      code: 200,
      msg: '获取成功',
      data: rows[0]
    })
  } catch (err) {
    console.error('获取用户信息报错：', err)
    res.json({ code: 500, msg: '获取失败', data: null })
  }
})

// ====================== 用户相关接口 ======================
app.post('/api/user/update', auth, async (req, res) => {
  try {
    const userId = req.user.id
    const { username, phone, plate, carModel, avatar, gender } = req.body

    // 基础更新字段
    let updates = []
    let params = []

    if (username) {
      updates.push('username = ?')
      params.push(username)
    }

    if (phone !== undefined) {
      updates.push('phone = ?')
      params.push(phone)
    }

    if (gender !== undefined) {
      updates.push('gender = ?')
      params.push(gender)
    }

    // 兼容前端传来的 carModel 或 car_model
    const finalCarModel = carModel || req.body.car_model
    if (finalCarModel !== undefined) {
      updates.push('car_model = ?')
      params.push(finalCarModel)
    }
    if (plate !== undefined) {
      updates.push('plate = ?')
      params.push(plate)
    }
    if (avatar !== undefined) {
      updates.push('avatar = ?')
      params.push(avatar)
    }

    if (updates.length === 0) {
      return res.json({ code: 400, msg: '没有要更新的字段' })
    }

    params.push(userId)
    const sql = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`

    try {
      await pool.execute(sql, params)
    } catch (e) {
      // 如果字段不存在，尝试添加列（简单的自动迁移逻辑）
      if (e.code === 'ER_BAD_FIELD_ERROR') {
        console.log('⚠️ 检测到缺少字段，尝试自动添加...')
        await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20) DEFAULT NULL")
        await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS plate VARCHAR(20) DEFAULT NULL")
        await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS car_model VARCHAR(50) DEFAULT NULL")
        await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar VARCHAR(255) DEFAULT NULL")
        await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(10) DEFAULT 'unknown'")
        // 重试更新
        await pool.execute(sql, params)
      } else {
        throw e
      }
    }

    res.json({
      code: 200,
      msg: '更新成功'
    })
  } catch (err) {
    console.error('更新用户信息报错：', err)
    res.json({ code: 500, msg: '更新失败', data: null })
  }
})

// ====================== 用户登录接口 ======================
app.post('/api/user/login', async (req, res) => {
  try {
    const { username, password } = req.body

    const md5Password = crypto.createHash('md5').update(password).digest('hex')

    const [rows] = await pool.execute(
      'SELECT * FROM users WHERE username = ? AND password = ?',
      [username, md5Password]
    )

    if (rows.length === 0) {
      return res.json({ code: 401, msg: '用户名或密码错误', data: null })
    }

    if (rows[0].status === 'disabled') {
      return res.json({ code: 403, msg: '您的账号已被禁用，请联系管理员', data: null })
    }

    const payload = {
      id: rows[0].id, username: rows[0].username, role: rows[0].role }
    const token = jwt.sign(payload, process.env.JWT_SECRET || 'dev_secret_change_me', { expiresIn: '7d' })

    res.json({
      code: 200,
      msg: '登录成功',
      data: {
        id: rows[0].id,
        username: rows[0].username,
        role: rows[0].role,
        phone: rows[0].phone,
        plate: rows[0].plate,
        carModel: rows[0].car_model,
        avatar: rows[0].avatar,
        balance: rows[0].balance,
        averageRating: rows[0].average_rating,
        token
      }
    })
  } catch (err) {
    console.error('用户登录报错：', err)
    res.json({ code: 500, msg: '登录失败，请重试', data: null })
  }
})

// ====================== 用户注册接口 ======================
app.post('/api/user/register', async (req, res) => {
  try {
    const { username, password, role } = req.body
    if (!username || !password) {
      return res.json({ code: 400, msg: '用户名与密码不能为空', data: null })
    }
    const userRole = role && ['passenger', 'driver'].includes(role) ? role : 'passenger'
    const [exists] = await pool.execute('SELECT id FROM users WHERE username = ?', [username])
    if (exists.length > 0) {
      return res.json({ code: 409, msg: '用户名已存在', data: null })
    }
    const md5Password = crypto.createHash('md5').update(password).digest('hex')
    const [result] = await pool.execute(
      'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
      [username, md5Password, userRole]
    )
    const payload = { id: result.insertId, username, role: userRole }
    const token = jwt.sign(payload, process.env.JWT_SECRET || 'dev_secret_change_me', { expiresIn: '7d' })
    return res.json({
      code: 200,
      msg: '注册成功',
      data: { id: result.insertId, username, role: userRole, token }
    })
  } catch (err) {
    console.error('用户注册报错：', err)
    res.json({ code: 500, msg: '注册失败，请重试', data: null })
  }
})

// 更新余额接口（充值/提现）
app.post('/api/user/balance', auth, async (req, res) => {
  try {
    const { amount, type } = req.body
    const userId = req.user.id

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.json({ code: 400, msg: '金额非法' })
    }

    const val = Number(amount)
    const [user] = await pool.execute('SELECT balance FROM users WHERE id = ?', [
      userId
    ])
    let newBalance = Number(user[0].balance)

    if (type === 'recharge') {
      newBalance += val
    } else if (type === 'withdraw') {
      if (newBalance < val) {
        return res.json({ code: 400, msg: '余额不足' })
      }
      newBalance -= val
    } else {
      return res.json({ code: 400, msg: '非法操作类型' })
    }

    await pool.query('START TRANSACTION')
    try {
      // 1. 更新余额
      await pool.execute('UPDATE users SET balance = ? WHERE id = ?', [
        newBalance,
        userId
      ])

      // 2. 记录交易明细
      await pool.execute(
        'INSERT INTO transactions (user_id, type, amount, balance_after, description) VALUES (?, ?, ?, ?, ?)',
        [
          userId,
          type,
          type === 'recharge' ? val : -val,
          newBalance,
          type === 'recharge' ? '账户充值' : '余额提现'
        ]
      )

      await pool.query('COMMIT')
      res.json({
        code: 200,
        msg: '更新成功',
        data: { balance: newBalance }
      })
    } catch (err) {
      await pool.query('ROLLBACK')
      throw err
    }
  } catch (err) {
    console.error('更新余额报错：', err)
    res.json({ code: 500, msg: '更新余额失败' })
  }
})

// 获取交易明细接口
app.get('/api/user/transactions', auth, async (req, res) => {
  try {
    const userId = req.user.id
    const [rows] = await pool.execute(
      'SELECT * FROM transactions WHERE user_id = ? ORDER BY create_time DESC',
      [userId]
    )
    res.json({
      code: 200,
      msg: '获取交易明细成功',
      data: rows
    })
  } catch (err) {
    console.error('获取交易明细报错：', err)
    res.json({ code: 500, msg: '获取交易明细失败' })
  }
})

app.get('/api/map/calc-fee', async (req, res) => {
  try {
    const { startLng, startLat, endLng, endLat } = req.query
    if (!startLng || !startLat || !endLng || !endLat) {
      return res.json({ code: 400, msg: '参数不完整' })
    }

    // 使用球面距离公式简单计算直线距离（单位：米）
    // 实际项目中应调用高德地图路径规划接口获取真实行驶距离
    const R = 6371000 // 地球半径
    const dLat = (endLat - startLat) * Math.PI / 180
    const dLng = (endLng - startLng) * Math.PI / 180
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(startLat * Math.PI / 180) * Math.cos(endLat * Math.PI / 180) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    const distance = R * c

    // 转换为公里
    const distanceKm = distance / 1000

    // 按照每公里 2 元计算，并增加一个基础起步价（如 10 元）
    // 或者完全按照用户要求的每公里 2 元
    const fee = Math.max(5, Math.round(distanceKm * 2)) // 最低 5 元

    res.json({
      code: 200,
      msg: '计算成功',
      data: {
        distance: distance.toFixed(0),
        fee: fee.toFixed(2)
      }
    })
  } catch (err) {
    res.json({ code: 500, msg: '计算失败' })
  }
})

app.get('/api/map/location/:userId', async (req, res) => {
  try {
    const { userId } = req.params
    const baseLng = 116.404
    const baseLat = 39.915
    const lng = Number((baseLng + (Math.random() - 0.5) * 0.02).toFixed(6))
    const lat = Number((baseLat + (Math.random() - 0.5) * 0.02).toFixed(6))
    res.json({
      code: 200,
      msg: '定位成功',
      data: {
        userId,
        address: '北京市东城区附近',
        lng,
        lat
      }
    })
  } catch (err) {
    res.json({ code: 500, msg: '定位失败，请重试', data: null })
  }
})

const server = createServer(app)
const io = new Server(server, { cors: { origin: '*' } })

io.use((socket, next) => {
  try {
    const token = socket.handshake?.auth?.token
    if (!token) {
      return next(new Error('unauthorized'))
    }
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret_change_me')
    socket.data.user = payload
    next()
  } catch (e) {
    next(new Error('unauthorized'))
  }
})

io.on('connection', (socket) => {
  socket.on('order:subscribe', async ({ orderId }) => {
    try {
      if (!orderId) return
      const [rows] = await pool.execute('SELECT id, user_id, driver_id FROM orders WHERE id = ?', [orderId])
      if (!rows.length) return
      const order = rows[0]
      const uid = socket.data?.user?.id
      if (uid && (uid === order.user_id || uid === order.driver_id)) {
        socket.join(`order:${orderId}`)
      } else {
        socket.emit('order:subscribe:denied', { orderId })
      }
    } catch {
      // ignore
    }
  })
  socket.on('location:update', async ({ orderId, role, lng, lat }) => {
    try {
      if (!orderId || !role || lng === undefined || lat === undefined) return
      // 仅允许已分配该订单的司机上报位置
      if (role === 'driver') {
        const uid = socket.data?.user?.id
        if (!uid) return
        const [rows] = await pool.execute('SELECT driver_id FROM orders WHERE id = ?', [orderId])
        if (!rows.length || rows[0].driver_id !== uid) return
        io.to(`order:${orderId}`).emit('driver:location', { orderId, userId: uid, lng, lat })
      } else if (role === 'passenger') {
        const uid = socket.data?.user?.id
        io.to(`order:${orderId}`).emit('passenger:location', { orderId, userId: uid, lng, lat })
      }
    } catch {
      // ignore
    }
  })

  // 模拟驾驶路径事件：司机端规划路线后一次性发送完整路径
  socket.on('simulate:path', async ({ orderId, path, speed }) => {
    try {
      if (!orderId || !path || !Array.isArray(path) || path.length === 0) return

      // 权限校验：仅允许订单的司机发送模拟路径
      const uid = socket.data?.user?.id
      if (!uid) return

      const [rows] = await pool.execute('SELECT driver_id FROM orders WHERE id = ?', [orderId])
      if (!rows.length || rows[0].driver_id !== uid) return

      // 原封不动地广播给该订单房间的所有用户（包括乘客）
      io.to(`order:${orderId}`).emit('driver:simulate:path', {
        orderId,
        userId: uid,
        path: path,
        speed: speed || 1000
      })
    } catch (error) {
      console.error('simulate:path 处理失败:', error)
    }
  })

  // 聊天消息处理
  socket.on('chat:send', (data) => {
    const { orderId } = data
    if (!orderId) return

    // 广播给房间内的所有人
    io.to(`order:${orderId}`).emit('chat:message', {
      ...data,
      timestamp: Date.now()
    })
  })
})

// ====================== 后台管理端接口 ======================

// 获取总览统计数据
app.get('/api/admin/stats', adminAuth, async (req, res) => {
  try {
    const [[{ totalUsers }]] = await pool.execute(
      'SELECT COUNT(*) as totalUsers FROM users'
    )
    const [[{ totalOrders }]] = await pool.execute(
      'SELECT COUNT(*) as totalOrders FROM orders'
    )
    const [[{ totalRevenue }]] = await pool.execute(
      "SELECT SUM(fee) as totalRevenue FROM orders WHERE status = 'finished'"
    )
    const [[{ todayOrders }]] = await pool.execute(
      'SELECT COUNT(*) as todayOrders FROM orders WHERE DATE(create_time) = CURDATE()'
    )

    // 获取最近 7 天订单趋势
    const [trend] = await pool.execute(`
      SELECT DATE(create_time) as date, COUNT(*) as count
      FROM orders
      WHERE create_time >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
      GROUP BY DATE(create_time)
      ORDER BY date ASC
    `)

    // 获取用户角色分布
    const [roles] = await pool.execute(`
      SELECT role, COUNT(*) as count FROM users GROUP BY role
    `)

    res.json({
      code: 200,
      msg: '获取统计成功',
      data: {
        totalUsers,
        totalOrders,
        totalRevenue: Number(totalRevenue || 0),
        todayOrders,
        trend,
        roles
      }
    })
  } catch (err) {
    console.error('获取管理端统计失败：', err)
    res.json({ code: 500, msg: '获取统计失败' })
  }
})

// 获取用户列表
app.get('/api/admin/users', adminAuth, async (req, res) => {
  try {
    const { role, username, status } = req.query
    let sql =
      'SELECT id, username, role, phone, plate, car_model, balance, status, create_time FROM users WHERE 1=1'
    const params = []

    if (role) {
      sql += ' AND role = ?'
      params.push(role)
    }
    if (username) {
      sql += ' AND username LIKE ?'
      params.push(`%${username}%`)
    }
    if (status) {
      sql += ' AND status = ?'
      params.push(status)
    }

    sql += ' ORDER BY create_time DESC'
    const [rows] = await pool.execute(sql, params)
    res.json({ code: 200, msg: '获取成功', data: rows })
  } catch (err) {
    console.error('获取用户列表失败：', err)
    res.json({ code: 500, msg: '获取失败' })
  }
})

// 更新用户状态（禁用/启用）
app.put('/api/admin/users/:id/status', adminAuth, async (req, res) => {
  try {
    const { id } = req.params
    const { status } = req.body // 'active' | 'disabled'
    if (!['active', 'disabled'].includes(status)) {
      return res.json({ code: 400, msg: '无效的状态' })
    }
    await pool.execute('UPDATE users SET status = ? WHERE id = ?', [status, id])
    res.json({ code: 200, msg: '更新成功' })
  } catch (err) {
    console.error('更新用户状态失败：', err)
    res.json({ code: 500, msg: '更新失败' })
  }
})

// 后台调整用户余额
app.post('/api/admin/users/:id/balance', adminAuth, async (req, res) => {
  try {
    const { id } = req.params
    const { amount, remark } = req.body // amount 可以是正数或负数
    if (isNaN(Number(amount))) {
      return res.json({ code: 400, msg: '金额格式错误' })
    }
    const val = Number(amount)

    await pool.query('START TRANSACTION')
    try {
      // 1. 更新余额
      await pool.execute('UPDATE users SET balance = balance + ? WHERE id = ?', [
        val,
        id
      ])

      // 2. 记录交易明细
      const [user] = await pool.execute(
        'SELECT balance FROM users WHERE id = ?',
        [id]
      )
      await pool.execute(
        'INSERT INTO transactions (user_id, type, amount, balance_after, description) VALUES (?, ?, ?, ?, ?)',
        [id, 'adjustment', val, user[0].balance, remark || '系统余额调整']
      )

      await pool.query('COMMIT')
      res.json({ code: 200, msg: '余额调整成功' })
    } catch (err) {
      await pool.query('ROLLBACK')
      throw err
    }
  } catch (err) {
    console.error('调整余额失败：', err)
    res.json({ code: 500, msg: '调整失败' })
  }
})

// 后台强制取消订单
app.delete('/api/admin/orders/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params
    const [rows] = await pool.execute(
      'SELECT status FROM orders WHERE id = ?',
      [id]
    )
    if (rows.length === 0) {
      return res.json({ code: 404, msg: '订单不存在' })
    }
    if (['finished', 'cancelled'].includes(rows[0].status)) {
      return res.json({ code: 400, msg: '订单已完成或已取消，无法再次取消' })
    }

    await pool.execute("UPDATE orders SET status = 'cancelled' WHERE id = ?", [
      id
    ])

    // 广播订单取消消息
    io.to(`order:${id}`).emit('order:status', {
      orderId: id,
      status: 'cancelled',
      cancelledBy: 'admin'
    })

    res.json({ code: 200, msg: '订单已强制取消' })
  } catch (err) {
    console.error('取消订单失败：', err)
    res.json({ code: 500, msg: '取消失败' })
  }
})

// 后台退款接口
app.post('/api/admin/orders/:id/refund', adminAuth, async (req, res) => {
  try {
    const { id } = req.params
    const [rows] = await pool.execute(
      'SELECT id, user_id, fee, status, refund_status FROM orders WHERE id = ?',
      [id]
    )

    if (rows.length === 0) {
      return res.json({ code: 404, msg: '订单不存在' })
    }

    const order = rows[0]
    if (order.status !== 'finished') {
      return res.json({ code: 400, msg: '只有已完成的订单可以退款' })
    }
    if (order.refund_status === 'refunded') {
      return res.json({ code: 400, msg: '该订单已退款，请勿重复操作' })
    }

    // 执行退款逻辑
    await pool.query('START TRANSACTION')
    try {
      // 1. 更新订单状态为已退款
      await pool.execute(
        "UPDATE orders SET refund_status = 'refunded' WHERE id = ?",
        [id]
      )

      // 2. 返还金额给乘客
      await pool.execute('UPDATE users SET balance = balance + ? WHERE id = ?', [
        order.fee,
        order.user_id
      ])

      // 3. 记录交易明细
      const [user] = await pool.execute('SELECT balance FROM users WHERE id = ?', [order.user_id])
      await pool.execute(
        'INSERT INTO transactions (user_id, type, amount, balance_after, description) VALUES (?, ?, ?, ?, ?)',
        [order.user_id, 'refund', order.fee, user[0].balance, `订单退款（订单号：${id}）`]
      )

      await pool.query('COMMIT')
      res.json({ code: 200, msg: '退款成功，金额已返还至乘客余额' })
    } catch (err) {
      await pool.query('ROLLBACK')
      throw err
    }
  } catch (err) {
    console.error('退款失败：', err)
    res.json({ code: 500, msg: '退款操作失败' })
  }
})

// 获取全局订单列表
app.get('/api/admin/orders', adminAuth, async (req, res) => {
  try {
    const { status, orderId } = req.query
    let sql = `
      SELECT o.*, u.username as passengerName, d.username as driverName
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN users d ON o.driver_id = d.id
      WHERE 1=1
    `
    const params = []

    if (status) {
      sql += ' AND o.status = ?'
      params.push(status)
    }
    if (orderId) {
      sql += ' AND o.id = ?'
      params.push(orderId)
    }

    sql += ' ORDER BY o.create_time DESC'
    const [rows] = await pool.execute(sql, params)
    res.json({ code: 200, msg: '获取成功', data: rows })
  } catch (err) {
    console.error('获取全局订单列表失败：', err)
    res.json({ code: 500, msg: '获取失败' })
  }
})

testDBConnection().then(async () => {
  await migrateSchema()
  server.listen(PORT, () => {
    console.log(`🚀 后端服务启动成功: http://localhost:${PORT}`)
    console.log(`� 数据库已就绪: ${process.env.DB_NAME}@${process.env.DB_HOST}`)
  })
})
