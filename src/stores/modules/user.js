// src/stores/modules/user.js
import { defineStore } from 'pinia'
import { ref } from 'vue'

// 定义用户Store，id为"user"（唯一标识）
export const useUserStore = defineStore(
  'user',
  () => {
    // 1. 定义状态（用户信息、是否登录、角色）
    const userInfo = ref({
      id: '',
      username: '',
      role: '',
      token: '',
      gender: 'unknown',
      balance: 0
    })
    const isLogin = ref(false) // 是否登录

    // 2. 登录方法（对接后端）
    const login = (userData) => {
      userInfo.value = {
        id: userData.id,
        username: userData.username,
        role: userData.role,
        token: userData.token,
        gender: userData.gender || 'unknown',
        balance: userData.balance || 0
      }
      isLogin.value = true
    }

    // 3. 退出登录方法
    const logout = () => {
      userInfo.value = {
        id: '',
        username: '',
        role: '',
        token: '',
        gender: 'unknown',
        balance: 0
      }
      isLogin.value = false
    }

    // 4. 注册方法（和登录逻辑一致，毕设简化）
    const register = (userData) => {
      login(userData) // 注册即登录
    }

    // 返回状态和方法
    return {
      userInfo,
      isLogin,
      login,
      logout,
      register
    }
  },
  {
    persist: true // 开启持久化，默认存储到localStorage
  }
)
