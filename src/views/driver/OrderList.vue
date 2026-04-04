<template>
  <div class="order-list-page">
    <van-nav-bar
      title="订单列表"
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
        <van-empty description="暂无订单" image="search" />
      </div>

      <!-- 订单列表 -->
      <div v-else class="list-container">
        <div
          class="order-card"
          v-for="item in orderList"
          :key="item.id"
          @click="goToDetail(item.id)"
        >
          <!-- 头部：距离与状态 -->
          <div class="card-header">
            <div class="distance-tag">
              <van-icon name="location-o" />
              <span>距你 {{ (Math.random() * 2).toFixed(1) }}km</span>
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

          <!-- 底部：费用与接单 -->
          <div class="card-footer">
            <div class="fee-info">
              <span class="label">预估收益</span>
              <span class="amount">¥{{ item.fee }}</span>
            </div>
            <!-- 待接单：抢单 -->
            <van-button
              v-if="item.status === 'pending'"
              type="primary"
              size="small"
              round
              color="linear-gradient(to right, #00b578, #00d68f)"
              @click.stop="handleAccept(item.id)"
            >
              立即抢单
            </van-button>
            <!-- 已接单/进行中：查看 -->
            <van-button
              v-else-if="['accepted', 'picked_up'].includes(item.status)"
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
import { getOrderList, acceptOrder } from '@/api/order'
import socket from '@/utils/socket'
import { showToast } from 'vant'

const router = useRouter()
const userStore = useUserStore()

const orderList = ref([])
const loading = ref(true)
const userInfo = userStore.userInfo
const userRole = userStore.userInfo.role

const statusText = {
  pending: '待接单',
  accepted: '已接单',
  picked_up: '行程中',
  finished: '已完成',
  cancelled: '已取消'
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
    const res = await getOrderList(userRole, userInfo.id)
    // 司机端"订单列表"只显示待接单(pending)的订单
    // 其他状态(accepted, picked_up, finished, cancelled)在"我的行程"中查看
    if (res?.data) {
      orderList.value = res.data.filter((item) => item.status === 'pending')
    } else {
      orderList.value = []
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

const handleAccept = async (orderId) => {
  const res = await acceptOrder(orderId, userInfo.id)
  if (res?.code === 200) {
    showToast('抢单成功！')
    // 抢单成功后直接进入该行程页面
    router.push(`/driver/order/detail/${orderId}`)
  }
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

.distance-tag {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #666;
  background: #f5f5f5;
  padding: 4px 8px;
  border-radius: 4px;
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
  color: #ff5252;
}

.loading,
.empty {
  padding: 50px 0;
  text-align: center;
}
</style>
