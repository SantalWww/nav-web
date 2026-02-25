<script setup>
import { ref } from 'vue'
import { useUserStore } from '@/stores/modules/user'
import { useRouter } from 'vue-router'

const userStore = useUserStore()
const router = useRouter()

// 登录表单数据
const form = ref({
  username: '',
  role: 'passenger' // 默认选择乘客
})

// 登录/注册按钮点击事件
const handleLogin = () => {
  if (!form.value.username) {
    alert('请输入用户名！')
    return
  }
  // 调用userStore的登录方法
  userStore.login(form.value)
  // 跳转到对应角色的首页
  const redirectPath = form.value.role === 'passenger' ? '/passenger/home' : '/driver/home'
  router.push(redirectPath)
}
</script>

<template>
  <div class="login-container" style="width: 100vw; height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 20px;">
    <h2>打车项目 - 登录/注册</h2>
    <!-- 用户名输入 -->
    <input
      v-model="form.username"
      type="text"
      placeholder="请输入用户名"
      style="width: 300px; height: 40px; padding: 0 10px; font-size: 16px;"
    />
    <!-- 角色选择 -->
    <van-radio-group v-model="form.role">
      <van-radio name="passenger">乘客</van-radio>
      <van-radio name="driver">司机</van-radio>
    </van-radio-group>
    <!-- 登录按钮 -->
    <van-button type="primary" @click="handleLogin" block>
  登录/注册
</van-button>
  </div>
</template>

<style scoped></style>