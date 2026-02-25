// src/stores/modules/user.js
import { defineStore } from 'pinia'
import { ref } from 'vue'

// 定义用户Store，id为"user"（唯一标识）
export const useUserStore = defineStore(
  'user',
  () => {
    // 1. 定义状态（用户信息、是否登录、角色）
    const userInfo = ref({
      id: '', // 用户ID（后端返回，初期可临时用用户名代替）
      username: '', // 用户名
      role: '' // 角色：passenger（乘客）/driver（司机）
    })
    const isLogin = ref(false) // 是否登录

    // 2. 登录方法（毕设简化版，无需密码）
    const login = (userData) => {
      // userData格式：{ username: 'xxx', role: 'passenger/driver', id: 'xxx' }
      userInfo.value = {
        id: userData.id || Date.now().toString(), // 临时用时间戳当ID（后端对接后替换）
        username: userData.username,
        role: userData.role
      }
      isLogin.value = true
    }

    // 3. 退出登录方法
    const logout = () => {
      userInfo.value = { id: '', username: '', role: '' }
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