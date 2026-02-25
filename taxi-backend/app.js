// taxi-backend/app.js
import 'dotenv/config' // 加载环境变量
import express from 'express'
import cors from 'cors'
import bodyParser from 'body-parser'
import mysql from 'mysql2/promise'
import crypto from 'crypto' // 用于MD5加密和生成token
import process from 'node:process' 

// 创建express实例
const app = express()
const PORT = process.env.PORT || 3000

// ====================== 中间件配置 ======================
app.use(cors())
app.use(bodyParser.json())
app.use(bodyParser.urlencoded({ extended: true }))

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
    const [rows] = await pool.execute('SELECT 1')
    console.log('✅ MySQL数据库连接成功！')
  } catch (err) {
    console.error('❌ 数据库连接失败：', err.message)
    process.exit(1)
  }
}

// ====================== 地图相关接口 ======================
app.get('/api/map/geocode', async (req, res) => {
  try {
    const { address } = req.query
    if (!address) return res.json({ code: 400, msg: '请输入有效的目的地地址' })

    const baseLng = 116.404
    const baseLat = 39.915
    const lng = (baseLng + (Math.random() - 0.5) * 0.2).toFixed(6)
    const lat = (baseLat + (Math.random() - 0.5) * 0.2).toFixed(6)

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

// ====================== 订单相关接口 ======================
app.post('/api/order/create', async (req, res) => {
  try {
    const { userId, role, start, startLng, startLat, end, endLng, endLat, fee } = req.body

    if (!userId || !end || !fee) {
      return res.json({ code: 400, msg: '参数不全：用户ID、目的地、费用不能为空' })
    }

    const [result] = await pool.execute(
      `INSERT INTO orders (user_id, role, start, start_lng, start_lat, end, end_lng, end_lat, fee)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, role, start, startLng, startLat, end, endLng, endLat, fee]
    )

    res.json({
      code: 200,
      msg: '订单创建成功',
      data: { id: result.insertId }
    })
  } catch (err) {
    console.error('创建订单报错：', err)
    res.json({ code: 500, msg: '订单创建失败，请重试', data: null })
  }
})

app.get('/api/order/list', async (req, res) => {
  try {
    const { role, userId } = req.query
    let sql = 'SELECT * FROM orders WHERE 1=1'
    const params = []

    if (userId) {
      sql += ' AND user_id = ?'
      params.push(userId)
    }
    if (role) {
      sql += ' AND role = ?'
      params.push(role)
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

app.get('/api/order/detail/:id', async (req, res) => {
  try {
    const { id } = req.params
    const [rows] = await pool.execute(
      'SELECT * FROM orders WHERE id = ?',
      [id]
    )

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

app.post('/api/order/accept', async (req, res) => {
  try {
    const { orderId, driverId } = req.body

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

    const token = crypto.randomBytes(16).toString('hex')
    await pool.execute('UPDATE users SET token = ? WHERE id = ?', [token, rows[0].id])

    res.json({
      code: 200,
      msg: '登录成功',
      data: {
        id: rows[0].id,
        username: rows[0].username,
        role: rows[0].role,
        token: token
      }
    })
  } catch (err) {
    console.error('用户登录报错：', err)
    res.json({ code: 500, msg: '登录失败，请重试', data: null })
  }
})

// ====================== 启动服务 ======================
testDBConnection().then(() => {
  app.listen(PORT, () => {
    console.log(`✅ 后端服务已启动，运行在：http://localhost:${PORT}`)
    console.log(`📌 已连接MySQL数据库：${process.env.DB_NAME}@${process.env.DB_HOST}:${process.env.DB_PORT}`)
  })
})