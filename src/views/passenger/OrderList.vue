<template>
  <div class="order-list-page">
    <van-nav-bar
      :title="isFavoritesOnly ? '我的收藏' : '我的行程'"
      fixed
      left-arrow
      @click-left="handleBack"
      :border="false"
      class="nav-bar"
    />
    <div class="order-list">
      <!-- 加载中 -->
      <van-loading v-if="loading" class="loading" color="#00b578" vertical
        >加载中...</van-loading
      >

      <!-- 空数据 -->
      <div class="empty" v-else-if="orderList.length === 0">
        <van-empty
          :description="isFavoritesOnly ? '暂无收藏订单' : '暂无行程记录'"
          image="search"
        />
      </div>

      <!-- 订单列表 -->
      <div v-else class="list-container">
        <div
          class="order-card"
          v-for="item in orderList"
          :key="item.id"
          @click="goToDetail(item.id)"
        >
          <!-- 头部：状态与时间 -->
          <div class="card-header">
            <div class="header-left">
              <span class="time">{{ formatTime(item.create_time) }}</span>
              <span class="status-tag" :class="item.status">
                {{ statusText[item.status] }}
              </span>
            </div>
            <van-icon
              :name="item.is_favorite ? 'star' : 'star-o'"
              :color="item.is_favorite ? '#ffb400' : '#ccc'"
              size="20"
              @click.stop="handleToggleFavorite(item)"
            />
          </div>

          <!-- 路线信息 -->
          <div class="route-info">
            <div class="point start">
              <div class="dot green"></div>
              <span class="text">{{ item.start }}</span>
            </div>
            <div class="line"></div>
            <div class="point end">
              <div class="dot red"></div>
              <span class="text">{{ item.end }}</span>
            </div>
          </div>

          <!-- 底部：费用与操作 -->
          <div class="card-footer">
            <div class="fee-info">
              <span class="label">预估</span>
              <span class="amount">¥{{ item.fee }}</span>
            </div>
            <van-button
              v-if="item.status === 'pending'"
              size="small"
              round
              color="#ff5252"
              plain
              @click.stop
            >
              取消订单
            </van-button>
            <van-icon name="arrow" color="#ccc" v-else />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import { getOrderList, toggleFavorite } from '@/api/order'
import { showToast } from 'vant'
import socket from '@/utils/socket'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const orderList = ref([])
const loading = ref(true)
const userInfo = userStore.userInfo
const userRole = userStore.userInfo.role

const isFavoritesOnly = computed(() => route.query.favorites === '1')

const statusText = {
  pending: '等待接单',
  accepted: '司机赶来',
  picked_up: '行程中',
  finished: '已完成',
  cancelled: '已取消'
}

const formatTime = (timeStr) => {
  if (!timeStr) return ''
  const d = new Date(timeStr)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const onStatus = (p) => {
  if (!p) return
  const has = orderList.value.some((o) => String(o.id) === String(p.orderId))
  if (has) fetchList()
}

const subscribeRooms = () => {
  orderList.value.forEach((o) => {
    socket.emit('order:subscribe', { orderId: o.id })
  })
}

const fetchList = async () => {
  try {
    loading.value = true
    const res = await getOrderList(userRole, userInfo.id, isFavoritesOnly.value)
    orderList.value = res?.data || []
    subscribeRooms()
    socket.off('order:status', onStatus)
    socket.on('order:status', onStatus)
  } finally {
    loading.value = false
  }
}

const handleToggleFavorite = async (item) => {
  try {
    const newStatus = !item.is_favorite
    const res = await toggleFavorite(item.id, newStatus)
    if (res.code === 200) {
      item.is_favorite = newStatus ? 1 : 0
      showToast(newStatus ? '已收藏' : '已取消收藏')
      // 如果是在收藏页面取消收藏，则移除该项
      if (isFavoritesOnly.value && !newStatus) {
        orderList.value = orderList.value.filter((o) => o.id !== item.id)
      }
    }
  } catch {
    showToast('操作失败')
  }
}

onMounted(() => {
  if (userStore.isLogin) {
    fetchList()
  } else {
    router.push('/login')
  }
})

const handleBack = () => {
  router.go(-1)
}

const goToDetail = (orderId) => {
  router.push(`/passenger/order/detail/${orderId}`)
}
</script>

<style scoped>
.order-list-page {
  padding-top: 46px;
  min-height: 100vh;
  background-color: #f7f8fa;
}

.nav-bar {
  background: #fff;
}

.order-list {
  padding: 15px;
}

.list-container {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.order-card {
  background: #fff;
  border-radius: 12px;
  padding: 15px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
  transition: transform 0.1s;
}

.order-card:active {
  transform: scale(0.99);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
  padding-bottom: 10px;
  border-bottom: 1px solid #f9f9f9;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.time {
  font-size: 14px;
  color: #999;
}

.status-tag {
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 4px;
  font-weight: 500;
}

.status-tag.pending {
  background: #fff7e6;
  color: #ff976a;
}
.status-tag.accepted {
  background: #e8f3ff;
  color: #1989fa;
}
.status-tag.picked_up {
  background: #e6fffa;
  color: #00b578;
}
.status-tag.finished {
  background: #f2f3f5;
  color: #999;
}
.status-tag.cancelled {
  background: #f2f3f5;
  color: #c8c9cc;
  text-decoration: line-through;
}

.route-info {
  position: relative;
  margin-bottom: 15px;
}

.point {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.point:last-child {
  margin-bottom: 0;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.dot.green {
  background: #00b578;
}
.dot.red {
  background: #ff5252;
}

.line {
  position: absolute;
  top: 12px;
  left: 3.5px;
  width: 1px;
  height: 20px;
  background: #eee;
}

.text {
  font-size: 16px;
  color: #333;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.fee-info {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.fee-info .label {
  font-size: 12px;
  color: #999;
}

.fee-info .amount {
  font-size: 18px;
  font-weight: bold;
  color: #333;
}

.loading,
.empty {
  padding: 50px 0;
  text-align: center;
}
</style>
