<template>
  <div class="login-container">
    <el-card class="login-card">
      <template #header>
        <div class="card-header">
          <span>打车后台管理系统 - 登录</span>
        </div>
      </template>
      <el-form :model="loginForm" :rules="rules" ref="loginFormRef">
        <el-form-item prop="username">
          <el-input v-model="loginForm.username" placeholder="用户名" prefix-icon="User" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input
            v-model="loginForm.password"
            type="password"
            placeholder="密码"
            prefix-icon="Lock"
            @keyup.enter="handleLogin"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" style="width: 100%" @click="handleLogin">
            登录
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import request from '../../api/request'

const router = useRouter()
const loginFormRef = ref()
const loading = ref(false)

const loginForm = reactive({
  username: 'admin',
  password: ''
})

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const handleLogin = async () => {
  console.log('[Login Debug] 开始登录流程...')
  if (!loginFormRef.value) {
    console.warn('[Login Debug] 表单引用不存在')
    return
  }
  
  try {
    console.log('[Login Debug] 正在进行表单验证...', loginForm)
    await loginFormRef.value.validate()
    console.log('[Login Debug] 表单验证通过')
    
    loading.value = true
    console.log('[Login Debug] 发起网络请求: POST /api/user/login')
    const res = await request.post('/user/login', loginForm)
    console.log('[Login Debug] 网络请求响应:', res)

    if (res.data.role !== 'admin') {
      console.warn('[Login Debug] 权限校验失败: 用户角色为', res.data.role)
      ElMessage.error('非管理员账号，无法登录管理系统')
      return
    }

    console.log('[Login Debug] 权限校验通过，保存 Token 和用户信息')
    localStorage.setItem('admin_token', res.data.token)
    localStorage.setItem('admin_username', res.data.username)
    
    ElMessage.success('登录成功')
    console.log('[Login Debug] 准备跳转到首页')
    router.push('/')
  } catch (error) {
    console.error('[Login Debug] 捕获到错误:', error)
    // 如果是表单验证失败，Element Plus 会抛出错误对象
    if (error && (error.username || error.password)) {
      console.warn('[Login Debug] 表单验证未通过，请检查输入')
      return
    }
  } finally {
    loading.value = false
    console.log('[Login Debug] 登录流程结束')
  }
}
</script>

<style scoped>
.login-container {
  height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  background-color: #f0f2f5;
}
.login-card {
  width: 400px;
}
.card-header {
  text-align: center;
  font-weight: bold;
  font-size: 18px;
}
</style>
