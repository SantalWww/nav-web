// src/api/user.js
import request from '@/utils/request'

// 用户登录
export const login = (username, password) => {
  return request.post('/user/login', { username, password })
}

// 获取用户信息（可选，基于token）
export const getUserInfo = (userId) => {
  return request.get(`/user/info/${userId}`)
}