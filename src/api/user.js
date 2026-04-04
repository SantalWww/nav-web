// src/api/user.js
import request from '@/utils/request'

// 用户登录
export const login = (username, password) => {
  return request.post('/user/login', { username, password })
}

// 用户注册
export const register = (username, password, role = 'passenger') => {
  return request.post('/user/register', { username, password, role })
}

// 获取用户信息（可选，基于token）
export const getUserInfo = (userId) => {
  return request.get(`/user/info/${userId}`)
}

// 更新用户信息
export const updateUserInfo = (data) => {
  return request.post('/user/update', data)
}

// 更新用户余额 (充值/提现)
export const updateUserBalance = (amount, type) => {
  return request.post('/user/balance', { amount, type })
}
