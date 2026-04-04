<template>
  <div class="user-center-page">
    <van-nav-bar title="个人中心" left-arrow @click-left="router.back()" />

    <div class="user-card" @click="router.push('/profile')">
      <van-image
        round
        width="60"
        height="60"
        :src="getFullUrl(userStore.userInfo.avatar)"
      />
      <div class="info">
        <div class="name">{{ userStore.userInfo.username }}</div>
        <div class="phone">{{ userStore.userInfo.phone || '未设置手机号' }}</div>
      </div>
      <van-icon name="arrow" />
    </div>

    <van-cell-group inset class="mt-12">
      <van-cell title="个人信息" is-link to="/profile" icon="user-o" />
      <van-cell
        title="个人账户"
        is-link
        :to="`/${userStore.userInfo.role}/account`"
        icon="balance-o"
        :value="'¥' + userStore.userInfo.balance"
      />
      <van-cell
        title="历史订单"
        is-link
        to="/passenger/order/list"
        icon="orders-o"
      />
    </van-cell-group>

    <van-cell-group inset title="通用" class="mt-12">
      <van-cell
        title="设置"
        is-link
        :to="`/${userStore.userInfo.role}/settings`"
        icon="setting-o"
      />
      <van-cell title="关于我们" is-link icon="info-o" />
    </van-cell-group>

    <div class="btn-area">
      <van-button block round type="danger" @click="handleLogout"
        >退出登录</van-button
      >
    </div>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import { getUserInfo } from '@/api/user'
import { showDialog } from 'vant'

const router = useRouter()
const userStore = useUserStore()

const fetchLatestUserInfo = async () => {
  try {
    const res = await getUserInfo(userStore.userInfo.id)
    if (res.code === 200) {
      // 更新 store 中的信息，特别是余额
      userStore.login({
        ...userStore.userInfo,
        ...res.data,
        car_model: res.data.carModel // 适配字段名
      })
    }
  } catch (err) {
    console.error('获取最新用户信息失败:', err)
  }
}

onMounted(() => {
  fetchLatestUserInfo()
})

const getFullUrl = (url) => {
  if (!url) return 'https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg'
  if (url.startsWith('http')) return url
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
  return baseUrl.replace(/\/$/, '') + (url.startsWith('/') ? url : '/' + url)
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
.user-center-page {
  min-height: 100vh;
  background-color: #f7f8fa;
  padding-bottom: 30px;
}

.user-card {
  display: flex;
  align-items: center;
  padding: 24px 20px;
  background: #fff;
  margin-bottom: 12px;
  transition: background-color 0.2s;
}

.user-card:active {
  background-color: #f2f3f5;
}

.info {
  flex: 1;
  margin-left: 16px;
}

.name {
  font-size: 20px;
  font-weight: 600;
  color: #323233;
  margin-bottom: 6px;
}

.phone {
  font-size: 14px;
  color: #969799;
}

.mt-12 {
  margin-top: 12px;
}

.btn-area {
  margin: 40px 16px 20px;
}

:deep(.van-cell-group__title) {
  padding: 16px 16px 8px;
}
</style>
