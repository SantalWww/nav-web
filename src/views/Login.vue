<script setup>
import { ref } from 'vue'
import { useUserStore } from '@/stores/modules/user'
import { useRouter } from 'vue-router'
import { login as apiLogin, register as apiRegister } from '@/api/user'
import { showToast } from 'vant'
import { connectSocket } from '@/utils/socket'

const userStore = useUserStore()
const router = useRouter()

// 登录表单数据
const form = ref({
  username: '',
  password: '',
  role: 'passenger'
})

const handleLogin = async () => {
  if (!form.value.username || !form.value.password) {
    showToast('请输入用户名和密码')
    return
  }
  try {
    const res = await apiLogin(form.value.username, form.value.password)
    if (res.code !== 200 || !res.data?.token) {
      showToast(res.msg || '登录失败')
      return
    }
    userStore.login(res.data)
    connectSocket(res.data.token)
    const redirectPath =
      res.data.role === 'passenger' ? '/passenger/home' : '/driver/home'
    router.push(redirectPath)
  } catch {
    showToast('登录失败，请重试')
  }
}

const handleRegister = async () => {
  if (!form.value.username || !form.value.password) {
    showToast('请输入用户名和密码')
    return
  }
  try {
    const res = await apiRegister(
      form.value.username,
      form.value.password,
      form.value.role
    )
    if (res.code !== 200 || !res.data?.token) {
      showToast(res.msg || '注册失败')
      return
    }
    userStore.login(res.data)
    connectSocket(res.data.token)
    const redirectPath =
      res.data.role === 'passenger' ? '/passenger/home' : '/driver/home'
    router.push(redirectPath)
  } catch {
    showToast('注册失败，请重试')
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-card">
      <div class="header">
        <div class="logo">🚖</div>
        <h2>安心出行</h2>
        <p class="subtitle">实时定位，安全即达</p>
      </div>

      <div class="form-item">
        <div class="input-wrapper">
          <van-icon name="user-o" class="icon" />
          <input
            v-model="form.username"
            type="text"
            placeholder="请输入用户名"
          />
        </div>
      </div>

      <div class="form-item">
        <div class="input-wrapper">
          <van-icon name="lock" class="icon" />
          <input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
          />
        </div>
      </div>

      <div class="role-selector">
        <div
          class="role-item"
          :class="{ active: form.role === 'passenger' }"
          @click="form.role = 'passenger'"
        >
          <span class="emoji">🙋‍♂️</span>
          <span>我是乘客</span>
        </div>
        <div
          class="role-item"
          :class="{ active: form.role === 'driver' }"
          @click="form.role = 'driver'"
        >
          <span class="emoji">👨‍✈️</span>
          <span>我是司机</span>
        </div>
      </div>

      <div class="actions">
        <button class="btn login-btn" @click="handleLogin">登录</button>
        <button class="btn register-btn" @click="handleRegister">
          注册新账号
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  width: 100vw;
  height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px;
}

.login-card {
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  border-radius: 20px;
  padding: 40px 30px;
  width: 100%;
  max-width: 400px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
  animation: slideUp 0.5s ease-out;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.header {
  text-align: center;
  margin-bottom: 30px;
}

.logo {
  font-size: 48px;
  margin-bottom: 10px;
}

.header h2 {
  margin: 0;
  color: #333;
  font-size: 24px;
}

.subtitle {
  color: #666;
  margin-top: 5px;
  font-size: 14px;
}

.form-item {
  margin-bottom: 20px;
}

.input-wrapper {
  background: #f5f7fa;
  border-radius: 12px;
  padding: 12px 15px;
  display: flex;
  align-items: center;
  transition: all 0.3s;
}

.input-wrapper:focus-within {
  background: #fff;
  box-shadow: 0 0 0 2px #667eea;
}

.icon {
  font-size: 18px;
  color: #999;
  margin-right: 10px;
}

input {
  border: none;
  background: transparent;
  flex: 1;
  font-size: 16px;
  outline: none;
  color: #333;
}

.role-selector {
  display: flex;
  gap: 15px;
  margin-bottom: 30px;
}

.role-item {
  flex: 1;
  background: #f5f7fa;
  border-radius: 12px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  border: 2px solid transparent;
  transition: all 0.3s;
}

.role-item.active {
  background: #fff;
  border-color: #667eea;
  color: #667eea;
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.15);
}

.emoji {
  font-size: 24px;
  margin-bottom: 5px;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.btn {
  border: none;
  border-radius: 12px;
  padding: 12px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.1s;
}

.btn:active {
  transform: scale(0.98);
}

.login-btn {
  background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  box-shadow: 0 4px 12px rgba(118, 75, 162, 0.3);
}

.register-btn {
  background: #fff;
  color: #667eea;
  border: 1px solid #667eea;
}
</style>
