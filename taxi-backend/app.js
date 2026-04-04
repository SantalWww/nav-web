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
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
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
    console.log('✅ MySQL数据库连接成功！')
  } catch (err) {
    console.error('❌ 数据库连接失败：', err.message)
    process.exit(1)
  }
}

// 简易迁移：确保orders.status包含 picked_up
const migrateSchema = async () => {
  try {
    // 1. 迁移 orders 表
    const [rows] = await pool.query("SHOW COLUMNS FROM orders LIKE 'status'")
    const type = rows?.[0]?.Type || ''
    if (type && !type.includes('picked_up')) {
      await pool.query(
        "ALTER TABLE orders MODIFY COLUMN status ENUM('pending','accepted','picked_up','finished','cancelled') NOT NULL DEFAULT 'pending'"
      )
      console.log('🛠️ 已为 orders.status 增加 picked_up 枚举值')
    }

    // 增加 orders 表字段逻辑
    const [orderCols] = await pool.query('SHOW COLUMNS FROM orders')
    const orderFields = orderCols.map((c) => c.Field)
    if (!orderFields.includes('is_favorite')) {
      await pool.query(
        'ALTER TABLE orders ADD COLUMN is_favorite TINYINT(1) DEFAULT 0'
      )
      console.log('🛠️ 已为 orders 表增加 is_favorite 字段')
    }

    // 2. 迁移 users 表（确保 phone, plate, car_model 字段存在）
    // 注意：mysql2的query可以直接执行ALTER TABLE ADD COLUMN IF NOT EXISTS（MySQL 8.0+支持）
    // 如果是旧版本MySQL，可能需要先查是否存在再添加，这里为了兼容性，我们分开处理
    const [userCols] = await pool.query('SHOW COLUMNS FROM users')
    const userFields = userCols.map((c) => c.Field)

    if (!userFields.includes('phone')) {
      await pool.query(
        'ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT NULL'
      )
      console.log('🛠️ 已为 users 表增加 phone 字段')
    }
    if (!userFields.includes('plate')) {
      await pool.query(
        'ALTER TABLE users ADD COLUMN plate VARCHAR(20) DEFAULT NULL'
      )
      console.log('🛠️ 已为 users 表增加 plate 字段')
    }
    if (!userFields.includes('car_model')) {
      await pool.query(
        'ALTER TABLE users ADD COLUMN car_model VARCHAR(50) DEFAULT NULL'
      )
      console.log('🛠️ 已为 users 表增加 car_model 字段')
    }
    if (!userFields.includes('avatar')) {
      await pool.query(
        'ALTER TABLE users ADD COLUMN avatar VARCHAR(255) DEFAULT NULL'
      )
      console.log('🛠️ 已为 users 表增加 avatar 字段')
    }
    if (!userFields.includes('gender')) {
      await pool.query(
        "ALTER TABLE users ADD COLUMN gender ENUM('unknown', 'male', 'female') NOT NULL DEFAULT 'unknown'"
      )
      console.log('🛠️ 已为 users 表增加 gender 字段')
    }
    if (!userFields.includes('balance')) {
      await pool.query(
        'ALTER TABLE users ADD COLUMN balance DECIMAL(10,2) NOT NULL DEFAULT 10000.00'
      )
      console.log('🛠️ 已为 users 表增加 balance 字段')
    }

    // 3. 创建 driver_items 表
    await pool.query(`
      CREATE TABLE IF NOT EXISTS driver_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        driver_id INT NOT NULL,
        name VARCHAR(50) NOT NULL,
        type ENUM('shared', 'disposable') NOT NULL DEFAULT 'shared',
        price DECIMAL(10, 2) NOT NULL DEFAULT 3.00,
        is_default TINYINT(1) DEFAULT 0
      )
    `)
    console.log('🛠️ driver_items 表检查/创建成功')

    // 4. 创建 order_items 表 (记录订单消费的物品)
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
    console.log('🛠️ order_items 表检查/创建成功')
  } catch (e) {
    console.warn('⚠️ 迁移检查失败（可忽略）：', e.message)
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
    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET || 'dev_secret_change_me'
    )
    req.user = payload
    next()
  } catch {
    return res
      .status(401)
      .json({ code: 401, msg: '登录已失效，请重新登录', data: null })
  }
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
    const {
      userId,
      role,
      start,
      startLng,
      startLat,
      end,
      endLng,
      endLat,
      fee
    } = req.body

    console.log('[Create Order Debug] Body:', req.body)

    if (!userId || !start || !end || !fee) {
      return res.json({
        code: 400,
        msg: '参数不全：用户ID、起点、终点、费用不能为空'
      })
    }

    // 确保数值类型正确
    const sLng = Number(startLng) || 0
    const sLat = Number(startLat) || 0
    const eLng = Number(endLng) || 0
    const eLat = Number(endLat) || 0
    const orderFee = Number(fee) || 0
    // 确保role有默认值
    const orderRole = role || 'passenger'

    const query = `INSERT INTO orders (user_id, role, start, start_lng, start_lat, end, end_lng, end_lat, fee) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    const params = [
      userId,
      orderRole,
      start,
      sLng,
      sLat,
      end,
      eLng,
      eLat,
      orderFee
    ]

    console.log('[Create Order Debug] SQL:', query)
    console.log('[Create Order Debug] Params:', params)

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
    let sql = 'SELECT * FROM orders WHERE 1=1'
    const params = []

    if (role === 'passenger') {
      if (userId) {
        sql += ' AND user_id = ?'
        params.push(userId)
      }
      if (favorites === '1') {
        sql += ' AND is_favorite = 1'
      }
    } else if (role === 'driver') {
      sql += ' AND (status = "pending" OR driver_id = ?)'
      params.push(userId)
    }

    sql += ' ORDER BY create_time DESC'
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
    if (!orderId) return res.json({ code: 400, msg: '缺少订单ID' })

    await pool.execute('UPDATE orders SET is_favorite = ? WHERE id = ?', [
      isFavorite ? 1 : 0,
      orderId
    ])

    res.json({
      code: 200,
      msg: isFavorite ? '收藏成功' : '取消收藏成功',
      data: { orderId, isFavorite }
    })
  } catch (err) {
    console.error('收藏订单报错：', err)
    res.json({ code: 500, msg: '操作失败', data: null })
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
        o.end, o.end_lng, o.end_lat, o.fee, o.status, o.create_time, o.is_favorite,
        u_driver.username AS driver_name,
        u_driver.phone AS driver_phone,
        u_driver.plate AS driver_plate,
        u_driver.car_model AS driver_car_model,
        u_driver.avatar AS driver_avatar,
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

    io.to(`order:${orderId}`).emit('order:status', {
      orderId,
      status: 'accepted',
      driverId
    })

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
    const { orderId } = req.body

    console.log(
      `[Cancel Debug] uid=${uid}, urole=${urole}, body=${JSON.stringify(req.body)}`
    )

    if (!orderId) return res.json({ code: 400, msg: '缺少订单ID', data: null })

    // 移除前端参数的一致性强校验，改用 Token 直接鉴权
    // if (userId && Number(userId) !== Number(uid)) ...
    // if (role && role !== urole) ...

    const [rows] = await pool.execute(
      'SELECT id, user_id, driver_id, status FROM orders WHERE id = ?',
      [orderId]
    )
    if (!rows.length)
      return res.json({ code: 404, msg: '订单不存在', data: null })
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
          return res.json({
            code: 400,
            msg: '当前订单状态不可取消',
            data: null
          })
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
          return res.json({
            code: 400,
            msg: '当前订单状态不可取消',
            data: null
          })
        }
      } else {
        return res.json({ code: 403, msg: '无权操作他人订单', data: null })
      }
    }

    if (!allowed)
      return res.json({ code: 400, msg: '操作不被允许', data: null })

    await pool.execute('UPDATE orders SET status = ? WHERE id = ?', [
      'cancelled',
      orderId
    ])
    io.to(`order:${orderId}`).emit('order:status', {
      orderId,
      status: 'cancelled',
      cancelledBy: urole,
      userId: uid
    })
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
      return res.json({
        code: 400,
        msg: '订单状态不允许或司机不匹配',
        data: null
      })
    }
    await pool.execute('UPDATE orders SET status = ? WHERE id = ?', [
      'picked_up',
      orderId
    ])
    io.to(`order:${orderId}`).emit('order:status', {
      orderId,
      status: 'picked_up',
      driverId
    })
    res.json({ code: 200, msg: '已标记上车', data: { orderId } })
  } catch (err) {
    console.error('标记上车报错：', err)
    res.json({ code: 500, msg: '操作失败，请重试', data: null })
  }
})

// 司机确认完成（picked_up -> finished）
app.post('/api/order/finish', auth, async (req, res) => {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()

    const { orderId, driverId } = req.body
    if (!orderId || !driverId) {
      await connection.rollback()
      return res.json({ code: 400, msg: '参数不全' })
    }

    // 1. 查询订单基础信息
    const [orderRows] = await connection.execute(
      'SELECT * FROM orders WHERE id = ? AND status = ? AND driver_id = ?',
      [orderId, 'picked_up', driverId]
    )
    if (orderRows.length === 0) {
      await connection.rollback()
      return res.json({ code: 400, msg: '订单状态不允许或司机不匹配' })
    }
    const order = orderRows[0]

    // 2. 查询该订单消费的物品费用
    const [itemRows] = await connection.execute(
      'SELECT SUM(price * quantity) as total_item_fee FROM order_items WHERE order_id = ?',
      [orderId]
    )
    const itemFee = Number(itemRows[0].total_item_fee || 0)
    const tripFee = Number(order.fee)
    const totalFee = Number((tripFee + itemFee).toFixed(2))

    // 3. 扣减乘客余额
    const [passengerRows] = await connection.execute(
      'SELECT balance FROM users WHERE id = ?',
      [order.user_id]
    )
    if (passengerRows.length === 0) {
      await connection.rollback()
      return res.json({ code: 404, msg: '乘客账号不存在' })
    }
    const passengerBalance = Number(passengerRows[0].balance)
    if (passengerBalance < totalFee) {
      await connection.rollback()
      return res.json({ code: 400, msg: '乘客余额不足，支付失败' })
    }
    await connection.execute(
      'UPDATE users SET balance = balance - ? WHERE id = ?',
      [totalFee, order.user_id]
    )

    // 4. 增加司机余额
    await connection.execute(
      'UPDATE users SET balance = balance + ? WHERE id = ?',
      [totalFee, driverId]
    )

    // 5. 更新订单状态
    await connection.execute('UPDATE orders SET status = ? WHERE id = ?', [
      'finished',
      orderId
    ])

    await connection.commit()

    io.to(`order:${orderId}`).emit('order:status', {
      orderId,
      status: 'finished',
      driverId,
      totalFee,
      tripFee,
      itemFee
    })

    res.json({
      code: 200,
      msg: '订单已完成并结算',
      data: { orderId, totalFee, tripFee, itemFee }
    })
  } catch (err) {
    await connection.rollback()
    console.error('标记完成结算报错：', err)
    res.json({ code: 500, msg: '结算失败，请重试', data: null })
  } finally {
    connection.release()
  }
})

// 乘客消费物品（添加到订单）
app.post('/api/order/consume-item', auth, async (req, res) => {
  try {
    const { orderId, itemId, name, price, quantity } = req.body
    if (!orderId || !name || price === undefined) {
      return res.json({ code: 400, msg: '参数不完整' })
    }

    // 校验订单状态
    const [orderRows] = await pool.execute(
      'SELECT status FROM orders WHERE id = ?',
      [orderId]
    )
    if (
      orderRows.length === 0 ||
      !['accepted', 'picked_up'].includes(orderRows[0].status)
    ) {
      return res.json({ code: 400, msg: '当前订单状态不可消费物品' })
    }

    // 检查是否已添加过该物品（同名同ID）
    const [existing] = await pool.execute(
      'SELECT id, quantity FROM order_items WHERE order_id = ? AND item_id = ? AND name = ?',
      [orderId, itemId || 0, name]
    )

    if (existing.length > 0) {
      // 已存在，增加数量
      const newQty = existing[0].quantity + (quantity || 1)
      await pool.execute('UPDATE order_items SET quantity = ? WHERE id = ?', [
        newQty,
        existing[0].id
      ])
    } else {
      // 不存在，新增记录
      await pool.execute(
        'INSERT INTO order_items (order_id, item_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)',
        [orderId, itemId || 0, name, price, quantity || 1]
      )
    }

    res.json({ code: 200, msg: '操作成功' })
  } catch (err) {
    console.error('消费物品报错：', err)
    res.json({ code: 500, msg: '操作失败' })
  }
})

// 更新已消费物品数量
app.put('/api/order/consume-item/:id', auth, async (req, res) => {
  try {
    const { id } = req.params
    const { quantity } = req.body

    if (!quantity || isNaN(Number(quantity)) || Number(quantity) <= 0) {
      return res.json({ code: 400, msg: '数量不正确' })
    }

    await pool.execute('UPDATE order_items SET quantity = ? WHERE id = ?', [
      quantity,
      id
    ])
    res.json({ code: 200, msg: '更新成功' })
  } catch (err) {
    console.error('更新消费物品报错：', err)
    res.json({ code: 500, msg: '操作失败' })
  }
})

// 删除已消费物品
app.delete('/api/order/consume-item/:id', auth, async (req, res) => {
  try {
    const { id } = req.params
    await pool.execute('DELETE FROM order_items WHERE id = ?', [id])
    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    console.error('删除消费物品报错：', err)
    res.json({ code: 500, msg: '操作失败' })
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
    console.error('获取订单物品报错：', err)
    res.json({ code: 500, msg: '获取失败' })
  }
})

// 司机端：获取今日数据
app.get('/api/driver/stats', auth, async (req, res) => {
  try {
    const driverId = req.user.id
    if (req.user.role !== 'driver')
      return res.json({ code: 403, msg: '无权访问', data: null })

    // 获取今日0点时间戳
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayStr = today.toISOString().slice(0, 19).replace('T', ' ')

    const [rows] = await pool.execute(
      `SELECT
        COUNT(DISTINCT o.id) as count,
        SUM(o.fee) as trip_income,
        (SELECT SUM(price * quantity) FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE driver_id = ? AND status = 'finished' AND create_time >= ?)) as item_income
       FROM orders o
       WHERE o.driver_id = ? AND o.status = 'finished' AND o.create_time >= ?`,
      [driverId, todayStr, driverId, todayStr]
    )

    const tripIncome = Number(rows[0].trip_income || 0)
    const itemIncome = Number(rows[0].item_income || 0)
    const totalIncome = Number((tripIncome + itemIncome).toFixed(2))

    res.json({
      code: 200,
      msg: '获取数据成功',
      data: {
        todayCount: rows[0].count || 0,
        todayIncome: totalIncome,
        serviceScore: 4.9
      }
    })
  } catch (err) {
    console.error('获取司机数据报错：', err)
    res.json({ code: 500, msg: '获取数据失败', data: null })
  }
})

// 司机端：获取推荐订单（简化为获取最新的 pending 订单）
app.get('/api/driver/recommend', auth, async (req, res) => {
  try {
    if (req.user.role !== 'driver')
      return res.json({ code: 403, msg: '无权访问', data: null })

    // 获取最新的一个待接单
    const [rows] = await pool.execute(
      'SELECT * FROM orders WHERE status = "pending" ORDER BY create_time DESC LIMIT 1'
    )

    res.json({
      code: 200,
      msg: '获取推荐成功',
      data: rows[0] || null
    })
  } catch (err) {
    console.error('获取推荐订单报错：', err)
    res.json({ code: 500, msg: '获取推荐失败', data: null })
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
      'SELECT id, username, role, phone, plate, car_model as carModel, avatar, gender, balance FROM users WHERE id = ?',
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

    // 扩展字段更新（需确保数据库有这些字段）
    if (phone !== undefined) {
      updates.push('phone = ?')
      params.push(phone)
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
    if (gender !== undefined) {
      updates.push('gender = ?')
      params.push(gender)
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
        await pool.query(
          'ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20) DEFAULT NULL'
        )
        await pool.query(
          'ALTER TABLE users ADD COLUMN IF NOT EXISTS plate VARCHAR(20) DEFAULT NULL'
        )
        await pool.query(
          'ALTER TABLE users ADD COLUMN IF NOT EXISTS car_model VARCHAR(50) DEFAULT NULL'
        )
        await pool.query(
          'ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar VARCHAR(255) DEFAULT NULL'
        )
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

// 更新用户余额 (充值/提现)
app.post('/api/user/balance', auth, async (req, res) => {
  try {
    const userId = req.user.id
    const { amount, type } = req.body // amount: 变化金额 (正数), type: 'recharge' | 'withdraw'

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.json({ code: 400, msg: '请输入正确的金额' })
    }

    const numAmount = Number(amount)

    // 先查当前余额
    const [userRows] = await pool.execute(
      'SELECT balance FROM users WHERE id = ?',
      [userId]
    )
    if (userRows.length === 0) {
      return res.json({ code: 404, msg: '用户不存在' })
    }

    const currentBalance = Number(userRows[0].balance)
    let newBalance

    if (type === 'recharge') {
      newBalance = currentBalance + numAmount
    } else if (type === 'withdraw') {
      if (currentBalance < numAmount) {
        return res.json({ code: 400, msg: '余额不足' })
      }
      newBalance = currentBalance - numAmount
    } else {
      return res.json({ code: 400, msg: '操作类型错误' })
    }

    await pool.execute('UPDATE users SET balance = ? WHERE id = ?', [
      newBalance.toFixed(2),
      userId
    ])

    res.json({
      code: 200,
      msg: '操作成功',
      data: { balance: Number(newBalance.toFixed(2)) }
    })
  } catch (err) {
    console.error('更新余额报错：', err)
    res.json({ code: 500, msg: '操作失败', data: null })
  }
})

// ====================== 共享物品接口 ======================

// 获取司机物品列表
app.get('/api/driver/items', auth, async (req, res) => {
  try {
    const driverId = req.user.id
    const [rows] = await pool.execute(
      'SELECT * FROM driver_items WHERE driver_id = ?',
      [driverId]
    )

    const defaults = [
      { name: '雨伞', type: 'shared', price: 3.0, is_default: 1 },
      { name: '充电宝', type: 'shared', price: 3.0, is_default: 1 }
    ]

    // 如果没有数据，返回默认值
    if (rows.length === 0) {
      return res.json({ code: 200, msg: '获取成功', data: defaults })
    }

    // 确保默认物品始终存在于列表中（如果数据库里没存默认物品的话）
    const hasUmbrella = rows.some((i) => i.name === '雨伞' && i.is_default)
    const hasPowerBank = rows.some((i) => i.name === '充电宝' && i.is_default)

    let finalData = [...rows]
    if (!hasUmbrella) finalData.unshift(defaults[0])
    if (!hasPowerBank) finalData.unshift(defaults[1])

    res.json({ code: 200, msg: '获取成功', data: finalData })
  } catch (err) {
    console.error('获取司机物品报错：', err)
    res.json({ code: 500, msg: '获取失败' })
  }
})

// 添加或更新司机物品
app.post('/api/driver/items', auth, async (req, res) => {
  try {
    const driverId = req.user.id
    const { id, name, type, price } = req.body

    if (!name || price === undefined || isNaN(Number(price))) {
      return res.json({ code: 400, msg: '参数不完整或格式错误' })
    }

    if (id) {
      // 更新
      await pool.execute(
        'UPDATE driver_items SET name = ?, type = ?, price = ? WHERE id = ? AND driver_id = ?',
        [name, type || 'disposable', price, id, driverId]
      )
    } else {
      // 新增
      await pool.execute(
        'INSERT INTO driver_items (driver_id, name, type, price, is_default) VALUES (?, ?, ?, ?, 0)',
        [driverId, name, type || 'disposable', price]
      )
    }

    res.json({ code: 200, msg: '操作成功' })
  } catch (err) {
    console.error('操作司机物品报错：', err)
    res.json({ code: 500, msg: '操作失败' })
  }
})

// 删除司机物品
app.delete('/api/driver/items/:id', auth, async (req, res) => {
  try {
    const driverId = req.user.id
    const { id } = req.params

    // 不允许删除默认物品
    const [item] = await pool.execute(
      'SELECT is_default FROM driver_items WHERE id = ? AND driver_id = ?',
      [id, driverId]
    )
    if (item.length > 0 && item[0].is_default) {
      return res.json({ code: 400, msg: '默认物品不可删除' })
    }

    await pool.execute(
      'DELETE FROM driver_items WHERE id = ? AND driver_id = ?',
      [id, driverId]
    )
    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    console.error('删除司机物品报错：', err)
    res.json({ code: 500, msg: '删除失败' })
  }
})

// 乘客获取订单关联司机的物品列表
app.get('/api/order/driver-items/:orderId', auth, async (req, res) => {
  try {
    const { orderId } = req.params
    const [orderRows] = await pool.execute(
      'SELECT driver_id FROM orders WHERE id = ?',
      [orderId]
    )

    if (orderRows.length === 0 || !orderRows[0].driver_id) {
      return res.json({ code: 400, msg: '订单暂无司机接单' })
    }

    const driverId = orderRows[0].driver_id
    const [rows] = await pool.execute(
      'SELECT * FROM driver_items WHERE driver_id = ?',
      [driverId]
    )

    const defaults = [
      { name: '雨伞', type: 'shared', price: 3.0, is_default: 1 },
      { name: '充电宝', type: 'shared', price: 3.0, is_default: 1 }
    ]

    if (rows.length === 0) {
      return res.json({ code: 200, msg: '获取成功', data: defaults })
    }

    const hasUmbrella = rows.some((i) => i.name === '雨伞' && i.is_default)
    const hasPowerBank = rows.some((i) => i.name === '充电宝' && i.is_default)

    let finalData = [...rows]
    if (!hasUmbrella) finalData.unshift(defaults[0])
    if (!hasPowerBank) finalData.unshift(defaults[1])

    res.json({ code: 200, msg: '获取成功', data: finalData })
  } catch (err) {
    console.error('乘客获取司机物品报错：', err)
    res.json({ code: 500, msg: '获取失败' })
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

    const payload = {
      id: rows[0].id,
      username: rows[0].username,
      role: rows[0].role
    }
    const token = jwt.sign(
      payload,
      process.env.JWT_SECRET || 'dev_secret_change_me',
      { expiresIn: '7d' }
    )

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
        gender: rows[0].gender,
        balance: rows[0].balance,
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
    const userRole =
      role && ['passenger', 'driver'].includes(role) ? role : 'passenger'
    const [exists] = await pool.execute(
      'SELECT id FROM users WHERE username = ?',
      [username]
    )
    if (exists.length > 0) {
      return res.json({ code: 409, msg: '用户名已存在', data: null })
    }
    const md5Password = crypto.createHash('md5').update(password).digest('hex')
    const [result] = await pool.execute(
      'INSERT INTO users (username, password, role, balance) VALUES (?, ?, ?, ?)',
      [username, md5Password, userRole, 10000.0]
    )
    const payload = { id: result.insertId, username, role: userRole }
    const token = jwt.sign(
      payload,
      process.env.JWT_SECRET || 'dev_secret_change_me',
      { expiresIn: '7d' }
    )
    return res.json({
      code: 200,
      msg: '注册成功',
      data: {
        id: result.insertId,
        username,
        role: userRole,
        balance: 10000.0,
        token
      }
    })
  } catch (err) {
    console.error('用户注册报错：', err)
    res.json({ code: 500, msg: '注册失败，请重试', data: null })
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
    const dLat = ((endLat - startLat) * Math.PI) / 180
    const dLng = ((endLng - startLng) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((startLat * Math.PI) / 180) *
        Math.cos((endLat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2)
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
  } catch {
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
  } catch {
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
    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET || 'dev_secret_change_me'
    )
    socket.data.user = payload
    next()
  } catch {
    next(new Error('unauthorized'))
  }
})

io.on('connection', (socket) => {
  socket.on('order:subscribe', async ({ orderId }) => {
    try {
      if (!orderId) return
      const [rows] = await pool.execute(
        'SELECT id, user_id, driver_id FROM orders WHERE id = ?',
        [orderId]
      )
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
        const [rows] = await pool.execute(
          'SELECT driver_id FROM orders WHERE id = ?',
          [orderId]
        )
        if (!rows.length || rows[0].driver_id !== uid) return
        io.to(`order:${orderId}`).emit('driver:location', {
          orderId,
          userId: uid,
          lng,
          lat
        })
      } else if (role === 'passenger') {
        const uid = socket.data?.user?.id
        io.to(`order:${orderId}`).emit('passenger:location', {
          orderId,
          userId: uid,
          lng,
          lat
        })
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

      const [rows] = await pool.execute(
        'SELECT driver_id FROM orders WHERE id = ?',
        [orderId]
      )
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

testDBConnection().then(async () => {
  await migrateSchema()
  server.listen(PORT, () => {
    console.log(`✅ 后端服务已启动，运行在：http://localhost:${PORT}`)
    console.log(
      `📌 已连接MySQL数据库：${process.env.DB_NAME}@${process.env.DB_HOST}:${process.env.DB_PORT}`
    )
  })
})
