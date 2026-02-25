import { useUserStore } from '@/stores/index'
// src/utils/request.js
import axios from 'axios'
import { showToast } from 'vant'

const request = axios.create({
  baseURL: '/api', // 改为/api，配合vite代理转发
  timeout: 10000
})

// 请求拦截器
request.interceptors.request.use(
  (config) => {
    // 从Pinia获取token（如果有）
    const userStore = useUserStore()
    if (userStore.userInfo?.token) {
      config.headers.Authorization = `Bearer ${userStore.userInfo.token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// 响应拦截器
request.interceptors.response.use(
  (response) => response.data,
  (error) => {
    showToast(error.response?.data?.msg || '请求失败')
    return Promise.reject(error)
  }
)

export default request