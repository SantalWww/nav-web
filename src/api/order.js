// src/api/order.js
import request from '@/utils/request'

// 创建订单
export const createOrder = (orderData) => {
  return request.post('/order/create', orderData)
}

// 获取订单列表
export const getOrderList = (role, userId) => {
  return request.get('/order/list', {
    params: {
      role,
      userId
    }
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