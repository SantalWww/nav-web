<template>
  <div class="history-page">
    <van-nav-bar
      title="我的行程"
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
      <div class="empty" v-else-if="historyList.length === 0">
        <van-empty description="暂无行程记录" image="search" />
      </div>

      <!-- 订单列表 -->
      <div v-else class="list-container">
        <div
          class="order-card"
          v-for="item in historyList"
          :key="item.id"
          @click="goToDetail(item.id)"
        >
          <!-- 头部：时间与状态 -->
          <div class="card-header">
            <div class="time-tag">
              <van-icon name="clock-o" />
              <span>{{ formatDate(item.created_at) }}</span>
            </div>
            <span class="status-tag" :class="item.status">
              {{ statusText[item.status] }}
            </span>
          </div>

          <!-- 路线信息 -->
          <div class="route-info">
            <div class="point start">
              <span class="label">从</span>
              <span class="text">{{ item.start }}</span>
            </div>
            <div class="point end">
              <span class="label">到</span>
              <span class="text">{{ item.end }}</span>
            </div>
          </div>

          <!-- 底部：费用与操作 -->
          <div class="card-footer">
            <div class="fee-info">
              <span class="label">收益</span>
              <span class="amount">¥{{ item.fee }}</span>
            </div>
            <!-- 进行中的订单显示"继续行程" -->
            <van-button
              v-if="['accepted', 'picked_up'].includes(item.status)"
              type="primary"
              size="small"
              round
              plain
              color="#00b578"
            >
              继续行程
            </van-button>
            <van-icon name="arrow" color="#ccc" v-else />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import { getOrderList } from '@/api/order'
import socket from '@/utils/socket'

const router = useRouter()
const userStore = useUserStore()

const historyList = ref([])
const loading = ref(true)
const userInfo = userStore.userInfo
const userRole = userStore.userInfo.role

const statusText = {
  pending: '待接单',
  accepted: '前往接乘客',
  picked_up: '行程中',
  finished: '已完成',
  cancelled: '已取消'
}

const formatDate = (dateStr) => {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

const onStatus = (p) => {
  if (!p) return
  // 如果有相关订单状态更新，刷新列表
  const has = historyList.value.some((o) => String(o.id) === String(p.orderId))
  if (has) fetchList()
}

const subscribeRooms = () => {
  historyList.value.forEach((o) => {
    socket.emit('order:subscribe', { orderId: o.id })
  })
}

const fetchList = async () => {
  try {
    loading.value = true
    const res = await getOrderList(userRole, userInfo.id)
    // "我的行程"只显示司机已接单的(包括进行中、完成、取消)，排除pending
    if (res?.data) {
      historyList.value = res.data.filter((item) => item.status !== 'pending')
      // 按时间倒序排列
      historyList.value.sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      )
    } else {
      historyList.value = []
    }
    subscribeRooms()
    socket.off('order:status', onStatus)
    socket.on('order:status', onStatus)
  } finally {
    loading.value = false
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
  router.push(`/driver/order/detail/${orderId}`)
}
</script>

<style scoped>
.history-page {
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

.time-tag {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #999;
}

.status-tag {
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 4px;
  font-weight: 500;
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
  color: #666;
}
.status-tag.cancelled {
  background: #f2f3f5;
  color: #c8c9cc;
  text-decoration: line-through;
}

.route-info {
  margin-bottom: 15px;
}

.point {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.point:last-child {
  margin-bottom: 0;
}

.point .label {
  font-size: 12px;
  width: 18px;
  height: 18px;
  line-height: 18px;
  text-align: center;
  border-radius: 4px;
  color: #fff;
  flex-shrink: 0;
}

.point.start .label {
  background: #333;
}
.point.end .label {
  background: #00b578;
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
  font-size: 20px;
  font-weight: bold;
  color: #333;
}

.loading,
.empty {
  padding: 50px 0;
  text-align: center;
}
</style>
