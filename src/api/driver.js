import request from '@/utils/request'

// 获取司机物品列表
export const getDriverItems = () => {
  return request.get('/driver/items')
}

// 添加或更新司机物品
export const updateDriverItem = (data) => {
  return request.post('/driver/items', data)
}

// 删除司机物品
export const deleteDriverItem = (id) => {
  return request.delete(`/driver/items/${id}`)
}

// 乘客获取订单关联司机的物品列表
export const getOrderDriverItems = (orderId) => {
  return request.get(`/order/driver-items/${orderId}`)
}

// 乘客消费物品（添加到订单）
export const consumeItem = (data) => {
  return request.post('/order/consume-item', data)
}

// 更新已消费物品数量
export const updateConsumedItem = (id, quantity) => {
  return request.put(`/order/consume-item/${id}`, { quantity })
}

// 删除已消费物品
export const deleteConsumedItem = (id) => {
  return request.delete(`/order/consume-item/${id}`)
}

// 获取订单已消费物品
export const getOrderConsumedItems = (orderId) => {
  return request.get(`/order/items/${orderId}`)
}
