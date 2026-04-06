<template>
  <div class="page-container">
    <div class="map-bg">
      <MapContainer
        @mapLoaded="handleMapLoaded"
        @locationChange="handleLocationChange"
      />
    </div>

    <div class="home-card driver-card">
      <div class="status-header">
        <div class="status-text">
          <div class="dot" :class="{ active: isOnline }"></div>
          <span>{{ isOnline ? '听单中' : '休息中' }}</span>
        </div>
        <van-switch v-model="isOnline" active-color="#00b578" />
      </div>

      <div class="stats-grid">
        <div class="stat-item">
          <div class="value">{{ stats.todayCount || 0 }}</div>
          <div class="label">今日接单</div>
        </div>
        <div class="stat-item">
          <div class="value">¥{{ stats.todayIncome || 0 }}</div>
          <div class="label">今日流水</div>
        </div>
        <div class="stat-item">
          <div class="value">{{ userInfo.username || '司机' }}</div>
          <div class="label">当前账号</div>
        </div>
      </div>

      <div
        class="order-preview"
        v-if="isOnline"
        @click="router.push('/driver/order/list')"
      >
        <div class="preview-header">
          <span>{{ recommendOrder ? '附近有新订单' : '暂无新订单' }}</span>
          <van-icon name="arrow" />
        </div>
        <div class="preview-content" v-if="recommendOrder">
          <div class="route-line">
            <span class="loc start">{{ recommendOrder.start }}</span>
            <span class="arrow">→</span>
            <span class="loc end">{{ recommendOrder.end }}</span>
          </div>
          <div class="tags">
            <span class="tag">实时单</span>
            <span class="tag price">约¥{{ recommendOrder.fee }}</span>
          </div>
        </div>
        <div class="empty-preview" v-else>
          <span>正在为您寻找附近乘客...</span>
        </div>
      </div>

      <div class="offline-mask" v-else>
        <van-icon name="coffee-o" size="48" color="#ccc" />
        <p>开启听单，开始接单赚钱</p>
      </div>

      <!-- 底部功能栏 (自定义样式，与乘客端一致) -->
      <div class="bottom-tabs">
        <div class="tab-item" @click="router.push('/driver/history')">
          <div class="icon-box blue">
            <van-icon name="todo-list-o" />
          </div>
          <span>行程</span>
        </div>
        <div class="tab-item" @click="router.push('/driver/shared-items')">
          <div class="icon-box orange">
            <van-icon name="bag-o" />
          </div>
          <span>共享物品</span>
        </div>
        <div class="tab-item">
          <div class="icon-box purple">
            <van-icon name="service-o" />
          </div>
          <span>客服</span>
        </div>
        <div class="tab-item" @click="router.push('/driver/user-center')">
          <div class="icon-box green">
            <van-icon name="user-o" />
          </div>
          <span>个人中心</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import MapContainer from '@/components/MapContainer.vue'
import { useRouter } from 'vue-router'
import { ref, onMounted, onUnmounted } from 'vue'
import { getDriverStats, getDriverRecommend } from '@/api/order'
import { useUserStore } from '@/stores/modules/user'
import socket from '@/utils/socket'

const router = useRouter()
const userStore = useUserStore()
const userInfo = userStore.userInfo
const isOnline = ref(true)
const stats = ref({
  todayCount: 0,
  todayIncome: 0,
  serviceScore: 4.9
})
const recommendOrder = ref(null)

// 监听新订单
const handleNewOrder = (order) => {
  console.log('收到实时新订单:', order)
  // 如果司机在线，则显示新订单
  if (isOnline.value) {
    recommendOrder.value = order
  }
}

// 处理页面可见性变化
const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    fetchData()
    if (socket.disconnected) {
      socket.connect()
    }
  }
}

// 处理 Socket 重连
const onSocketConnect = () => {
  fetchData()
}

const handleMapLoaded = (mapInstance) => {
  console.log('地图加载完成', mapInstance)
}

const handleLocationChange = (position) => {
  console.log('当前定位', position)
}

const fetchData = async () => {
  try {
    const [statsRes, recRes] = await Promise.all([
      getDriverStats(),
      getDriverRecommend()
    ])

    if (statsRes.code === 200) {
      stats.value = statsRes.data
    }

    if (recRes.code === 200) {
      recommendOrder.value = recRes.data
    }
  } catch (err) {
    console.error('获取司机首页数据失败', err)
  }
}

onMounted(() => {
  fetchData()
  // 开启 Socket 监听新订单
  socket.on('order:new', handleNewOrder)
  socket.on('connect', onSocketConnect)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  // 销毁监听
  socket.off('order:new', handleNewOrder)
  socket.off('connect', onSocketConnect)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style scoped>
.page-container {
  width: 100vw;
  height: 100vh;
  position: relative;
  overflow: hidden;
}

.map-bg {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 60%;
}

.home-card {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: auto;
  min-height: 45%;
  max-height: 60%;
  background: #fff;
  border-radius: 20px 20px 0 0;
  padding: 25px 20px;
  box-shadow: 0 -5px 20px rgba(0, 0, 0, 0.05);
  display: flex;
  flex-direction: column;
  gap: 20px;
  overflow-y: auto;
}

.status-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 15px;
  border-bottom: 1px solid #f5f5f5;
}

.status-text {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 600;
  color: #333;
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ccc;
}
.dot.active {
  background: #00b578;
  box-shadow: 0 0 0 4px rgba(0, 181, 120, 0.2);
}

.stats-grid {
  display: flex;
  justify-content: space-around;
  padding: 10px 0;
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.stat-item .value {
  font-size: 24px;
  font-weight: bold;
  color: #333;
}

.stat-item .label {
  font-size: 12px;
  color: #999;
}

.order-preview {
  background: #f7f8fa;
  border-radius: 12px;
  padding: 15px;
  cursor: pointer;
}

.preview-header {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  color: #666;
  margin-bottom: 10px;
}

.route-line {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 500;
  color: #333;
  margin-bottom: 8px;
}
.route-line .loc {
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arrow {
  color: #ccc;
}

.tags {
  display: flex;
  gap: 8px;
}

.tag {
  font-size: 12px;
  padding: 2px 6px;
  background: #fff;
  border-radius: 4px;
  color: #666;
  border: 1px solid #eee;
}

.tag.price {
  color: #ff976a;
  border-color: #ff976a;
  background: #fff7e6;
}

.empty-preview {
  font-size: 14px;
  color: #999;
  text-align: center;
  padding: 10px 0;
}

.offline-mask {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #999;
  font-size: 14px;
}

.bottom-tabs {
  display: flex;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 10px;
}

.tab-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #666;
}

.icon-box {
  width: 48px;
  height: 48px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  transition: transform 0.2s;
}
.icon-box:active {
  transform: scale(0.95);
}

.icon-box.blue {
  background: #e8f3ff;
  color: #1989fa;
}
.icon-box.orange {
  background: #fff7e6;
  color: #ff976a;
}
.icon-box.purple {
  background: #f2f3ff;
  color: #7232dd;
}
.icon-box.green {
  background: #e8ffea;
  color: #00b578;
}
</style>
