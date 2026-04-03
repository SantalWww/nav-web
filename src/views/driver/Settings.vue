<template>
  <div class="settings-page">
    <van-nav-bar
      title="司机设置"
      left-arrow
      @click-left="router.back()"
    />

    <div class="user-card" @click="router.push('/profile')">
      <van-image
        round
        width="60"
        height="60"
        :src="getFullUrl(userStore.userInfo.avatar)"
      />
      <div class="info">
        <div class="name">{{ userStore.userInfo.username }}</div>
        <div class="phone">{{ userStore.userInfo.phone || '138****8888' }}</div>
      </div>
      <van-icon name="arrow" color="#969799" />
    </div>

    <van-cell-group class="mt-20">
      <van-cell title="车牌号" :value="userStore.userInfo.plate || '未填写'" is-link />
      <van-cell title="车型" :value="userStore.userInfo.car_model || '未填写'" is-link />
      <van-cell title="接单设置" is-link />
      <van-cell title="常用路线" is-link />
    </van-cell-group>

    <div class="btn-area">
      <van-button block color="#ff5252" @click="handleLogout">退出登录</van-button>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import { showDialog } from 'vant'

const router = useRouter()
const userStore = useUserStore()

const getFullUrl = (url) => {
  if (!url) return 'https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg'
  if (url.startsWith('http')) return url
  // 拼接后端基础地址
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
  return baseUrl.replace(/\/$/, '') + url
}

const handleLogout = () => {
  showDialog({
    title: '提示',
    message: '确定要退出登录吗？',
    showCancelButton: true
  }).then((action) => {
    if (action === 'confirm') {
      userStore.logout()
      router.push('/login')
    }
  })
}
</script>

<style scoped>
.settings-page {
  min-height: 100vh;
  background-color: #f7f8fa;
}
.user-card {
  display: flex;
  align-items: center;
  padding: 20px;
  background: #fff;
  margin-bottom: 12px;
}
.info {
  flex: 1;
  margin-left: 12px;
}
.name {
  font-size: 18px;
  font-weight: bold;
  margin-bottom: 4px;
}
.phone {
  font-size: 14px;
  color: #969799;
}
.mt-20 {
  margin-top: 20px;
}
.btn-area {
  margin: 30px 16px;
}
</style>
