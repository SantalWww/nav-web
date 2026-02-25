<template>
  <div class="detail-page">
    <!-- 全屏地图背景 -->
    <div class="map-bg">
      <MapContainer
        :centerLng="centerLng"
        :centerLat="centerLat"
        :showLocation="false"
        @mapLoaded="handleMapLoaded"
      />
      <div class="top-bar">
        <div class="back-btn" @click="router.back()">
          <van-icon name="arrow-left" />
        </div>
        <div class="page-title">行程详情</div>
      </div>
    </div>

    <!-- 底部抽屉面板 -->
    <div class="bottom-panel">
      <!-- 状态栏 -->
      <div class="status-header">
        <div class="status-info">
          <div class="main-status">{{ statusText[orderDetail?.status] }}</div>
          <div class="sub-status" v-if="etaDurationMin">
            预计 {{ etaDurationMin }} 分钟后到达
          </div>
        </div>
        <div class="driver-avatar" v-if="orderDetail?.driver_id">
          <img src="https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg" alt="司机" />
        </div>
      </div>

      <!-- 司机/车辆信息（仅接单后显示） -->
      <div class="driver-card" v-if="orderDetail?.driver_id">
        <div class="info-row">
          <span class="plate">京A·88888</span>
          <span class="car-model">白色 · 大众帕萨特</span>
        </div>
        <div class="info-row actions">
          <div class="action-btn"><van-icon name="phone-o" /> 电话</div>
          <div class="action-btn"><van-icon name="chat-o" /> 消息</div>
        </div>
      </div>

      <!-- 路线与费用 -->
      <div class="route-card">
        <div class="route-item">
          <div class="dot green"></div>
          <div class="address">{{ orderDetail?.start }}</div>
        </div>
        <div class="route-item">
          <div class="dot red"></div>
          <div class="address">{{ orderDetail?.end }}</div>
        </div>
        <div class="divider"></div>
        <div class="fee-row">
          <span>预估费用</span>
          <span class="price">¥{{ orderDetail?.fee }}</span>
        </div>
      </div>

      <!-- 底部操作区 -->
      <div class="action-area" v-if="showCancelBtn">
        <van-button
          block
          round
          color="#ff5252"
          plain
          style="pointer-events: auto;"
          @click="handleCancel"
        >
          取消订单
        </van-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import MapContainer from '@/components/MapContainer.vue'
import { useRoute, useRouter } from 'vue-router'
import { ref, onMounted, computed } from 'vue'
import { getOrderDetail, cancelOrder } from '@/api/order'
import { useUserStore } from '@/stores/modules/user'
import socket from '@/utils/socket'
import { showToast } from 'vant'

const route = useRoute()
const router = useRouter()
const orderId = route.params.id

const orderDetail = ref(null)
const userStore = useUserStore()
const userInfo = userStore.userInfo

// 地图相关状态
const driverLng = ref(null)
const driverLat = ref(null)
const centerLng = computed(() => Number(driverLng.value ?? orderDetail.value?.end_lng) || 116.404)
const centerLat = computed(() => Number(driverLat.value ?? orderDetail.value?.end_lat) || 39.915)
let mapInstance = null
let driverMarker = null
let pathLine = null
const pathCoords = []
let startMarker = null
let endMarker = null
let driving = null
let drivingCalc = null
let lastEtaTs = 0
const etaDistanceKm = ref(null)
const etaDurationMin = ref(null)

const statusText = {
  pending: '正在为您呼叫车辆...',
  accepted: '司机正在赶来',
  picked_up: '行程进行中',
  finished: '到达目的地',
  cancelled: '订单已取消'
}

const showCancelBtn = computed(() => {
  return orderDetail.value && ['pending', 'accepted'].includes(orderDetail.value.status)
})

// 地图绘制逻辑（保留原有核心逻辑，仅调整UI绑定）
const drawMarkersAndRoute = () => {
  if (!mapInstance || !window.AMap || !orderDetail.value) return
  const sLng = Number(orderDetail.value.start_lng)
  const sLat = Number(orderDetail.value.start_lat)
  const eLng = Number(orderDetail.value.end_lng)
  const eLat = Number(orderDetail.value.end_lat)

  if (startMarker) mapInstance.remove(startMarker)
  if (endMarker) mapInstance.remove(endMarker)

  startMarker = new window.AMap.Marker({
    position: [sLng, sLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png'
    })
  })

  endMarker = new window.AMap.Marker({
    position: [eLng, eLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png'
    })
  })

  if (!driving) {
    window.AMap.plugin('AMap.Driving', () => {
      driving = new window.AMap.Driving({ map: mapInstance, hideMarkers: true })
      driving.search([sLng, sLat], [eLng, eLat])
    })
  } else {
    driving.search([sLng, sLat], [eLng, eLat])
  }
}

const handleMapLoaded = (m) => {
  mapInstance = m
  drawMarkersAndRoute()
}

// 保持原有的ETA计算与Socket逻辑
const calcEtaFromDriver = (lng, lat) => {
  // ...保持原有逻辑不变...
  if (!orderDetail.value || !window.AMap) return
  const isToStart = orderDetail.value.status === 'accepted'
  const tLng = Number(isToStart ? orderDetail.value.start_lng : orderDetail.value.end_lng)
  const tLat = Number(isToStart ? orderDetail.value.start_lat : orderDetail.value.end_lat)

  const now = Date.now()
  if (now - lastEtaTs < 8000) return
  lastEtaTs = now

  const ensureCalc = () => {
    if (!drivingCalc) drivingCalc = new window.AMap.Driving({ map: null })
    drivingCalc.search([lng, lat], [tLng, tLat], (status, result) => {
      if (status === 'complete' && result.routes?.[0]) {
        etaDistanceKm.value = (result.routes[0].distance / 1000).toFixed(2)
        etaDurationMin.value = Math.ceil(result.routes[0].time / 60)
      }
    })
  }

  if (!window.AMap.Driving) window.AMap.plugin('AMap.Driving', ensureCalc)
  else ensureCalc()
}

const fetchDetail = async () => {
  const res = await getOrderDetail(orderId)
  if (res?.code === 200) {
    orderDetail.value = res.data
    drawMarkersAndRoute()
  } else {
    showToast('订单不存在')
    router.back()
  }
}

const handleCancel = async () => {
  const res = await cancelOrder(orderId, userInfo.id, 'passenger')
  if (res?.code === 200) {
    showToast('取消成功')
    router.back()
  }
}

onMounted(async () => {
  await fetchDetail()
  socket.emit('order:subscribe', { orderId })

  socket.on('order:status', (p) => {
    if (String(p.orderId) === String(orderId)) {
      orderDetail.value.status = p.status
    }
  })

  socket.on('driver:location', (p) => {
    if (String(p.orderId) === String(orderId)) {
      driverLng.value = p.lng
      driverLat.value = p.lat
      // 更新司机Marker与路径绘制...（保持原有逻辑）
      if (mapInstance && window.AMap) {
        const pos = [p.lng, p.lat]
        if (!driverMarker) {
          driverMarker = new window.AMap.Marker({
            position: pos,
            map: mapInstance,
            icon: new window.AMap.Icon({
              size: new window.AMap.Size(30, 30),
              image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_bs.png'
            })
          })
        } else {
          driverMarker.setPosition(pos)
        }
        pathCoords.push(pos)
        if (!pathLine) {
          pathLine = new window.AMap.Polyline({
            map: mapInstance,
            path: pathCoords,
            strokeColor: '#409eff',
            strokeWeight: 4
          })
        } else {
          pathLine.setPath(pathCoords)
        }
        mapInstance.setCenter(pos)
      }
      calcEtaFromDriver(p.lng, p.lat)
    }
  })
})
</script>

<style scoped>
.detail-page {
  width: 100vw;
  height: 100vh;
  position: relative;
  overflow: hidden;
  background: #f7f8fa;
}

.map-bg {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 65%;
}

.top-bar {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  padding: 15px;
  display: flex;
  align-items: center;
  z-index: 10;
}

.back-btn {
  width: 36px;
  height: 36px;
  background: #fff;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  font-size: 20px;
}

.page-title {
  flex: 1;
  text-align: center;
  font-weight: 600;
  font-size: 16px;
  margin-right: 36px; /* 平衡左侧按钮 */
  text-shadow: 0 1px 2px rgba(255,255,255,0.8);
}

.bottom-panel {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 40%;
  background: #fff;
  border-radius: 20px 20px 0 0;
  box-shadow: 0 -5px 20px rgba(0,0,0,0.05);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  overflow-y: auto;
}

.status-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.main-status {
  font-size: 20px;
  font-weight: bold;
  color: #333;
}

.sub-status {
  font-size: 12px;
  color: #666;
  margin-top: 4px;
}

.driver-avatar img {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.driver-card {
  background: #f9fafc;
  border-radius: 12px;
  padding: 12px;
}

.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.plate {
  font-weight: bold;
  background: #e8f3ff;
  color: #1989fa;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 12px;
}

.car-model {
  font-size: 12px;
  color: #666;
}

.actions {
  margin-top: 10px;
  margin-bottom: 0;
  justify-content: flex-start;
  gap: 20px;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  color: #333;
}

.route-card {
  border-top: 1px solid #eee;
  padding-top: 15px;
}

.route-item {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.dot.green { background: #00b578; }
.dot.red { background: #ff5252; }

.address {
  font-size: 14px;
  color: #333;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fee-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
  font-size: 14px;
  color: #666;
}

.price {
  font-size: 18px;
  font-weight: bold;
  color: #333;
}

.action-area {
  margin-top: auto;
}
</style>
