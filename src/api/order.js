// src/api/order.js
import request from '@/utils/request'

// 创建订单
export const createOrder = (orderData) => {
  return request.post('/order/create', orderData)
}

// 获取订单列表
export const getOrderList = (role, userId, favorites = false) => {
  return request.get('/order/list', {
    params: {
      role,
      userId,
      favorites: favorites ? '1' : '0'
    }
  })
}

// 收藏/取消收藏订单
export const toggleFavorite = (orderId, isFavorite) => {
  return request.post('/order/favorite', {
    orderId,
    isFavorite
  })
}

// 获取订单详情
export const getOrderDetail = (orderId) => {
  return request.get(`/order/detail/${orderId}`)
}

// 司机接单
export const acceptOrder = (orderId, driverId) => {
  return request.post('/order/accept', {
    orderId,
    driverId
  })
}

// 司机标记上车
export const pickupOrder = (orderId, driverId) => {
  return request.post('/order/pickup', {
    orderId,
    driverId
  })
}

// 司机标记完成
export const finishOrder = (orderId, driverId) => {
  return request.post('/order/finish', {
    orderId,
    driverId
  })
}

// 乘客评价订单
export const rateOrder = (orderId, rating, comment) => {
  return request.post('/order/rate', {
    orderId,
    rating,
    comment
  })
}

// 乘客跳过评价
export const skipRatingOrder = (orderId) => {
  return request.post('/order/skip-rating', {
    orderId
  })
}

// 取消订单（乘客/司机）
export const cancelOrder = (orderId, userId, role) => {
  return request.post('/order/cancel', {
    orderId,
    userId,
    role
  })
}

// 获取司机今日数据
export const getDriverStats = () => {
  return request.get('/driver/stats')
}

// 获取司机推荐订单
export const getDriverRecommend = () => {
  return request.get('/driver/recommend')
}
