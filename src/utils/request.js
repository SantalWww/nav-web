import { useUserStore } from '@/stores/modules/user'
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
    try {
      // 从Pinia获取token（如果有）
      const userStore = useUserStore()
      if (userStore.userInfo?.token) {
        config.headers.Authorization = `Bearer ${userStore.userInfo.token}`
      }
    } catch (e) {
      // 忽略 Pinia 未初始化时的错误
    }
    return config
  },
  (error) => Promise.reject(error)
)

// 响应拦截器
request.interceptors.response.use(
  (response) => {
    // 增加对后端 code 非 200 的统一拦截
    if (response.data?.code && response.data.code !== 200) {
      showToast(response.data.msg || '请求失败')
      // 可选：抛出错误中断后续逻辑
      // return Promise.reject(new Error(response.data.msg))
    }
    return response.data
  },
  (error) => {
    // 忽略 401/403 的自动提示，避免登录页重复弹窗
    if (error.response?.status !== 401) {
      showToast(error.response?.data?.msg || '请求失败')
    }
    return Promise.reject(error)
  }
)

export default request
