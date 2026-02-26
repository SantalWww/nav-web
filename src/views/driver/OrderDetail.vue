<template>
  <div class="detail-page">
    <div class="map-bg">
      <MapContainer
        ref="mapContainerRef"
        :centerLng="centerLng"
        :centerLat="centerLat"
        :showLocation="false"
        @mapLoaded="handleMapLoaded"
      />
      <div class="top-bar">
        <div class="back-btn" @click="router.back()">
          <van-icon name="arrow-left" />
        </div>
        <div class="page-title">订单详情</div>
      </div>
    </div>

    <div class="bottom-panel">
      <!-- 状态与ETA -->
      <div class="status-header">
        <div class="status-info">
          <div class="main-status">{{ statusText[orderDetail?.status] }}</div>
          <div class="sub-status" v-if="etaDurationMin">
            {{ isToStart ? '距起点' : '距终点' }} {{ etaDistanceKm }}km，预计 {{ etaDurationMin }}分钟
          </div>
        </div>
        <div class="passenger-avatar">
          <img src="https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg" alt="乘客" />
        </div>
      </div>

      <!-- 乘客信息 -->
      <div class="passenger-card">
        <div class="info-row">
          <span class="phone">尾号8888</span>
          <span class="rating"><van-icon name="star" color="#ff976a" /> 4.9</span>
        </div>
        <div class="info-row actions">
          <div class="action-btn"><van-icon name="phone-o" /> 电话</div>
          <div class="action-btn"><van-icon name="chat-o" /> 消息</div>
        </div>
      </div>

      <!-- 路线信息 -->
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
          <span>预估收益</span>
          <span class="price">¥{{ orderDetail?.fee }}</span>
        </div>
      </div>

      <!-- 操作按钮区 -->
      <div class="action-area">
        <!-- 已接单：取消/上车 -->
        <div class="btn-group" v-if="orderDetail?.status === 'accepted'">
          <van-button class="sub-btn" round block plain @click="handleCancelDriver">取消接单</van-button>
          <van-button class="main-btn" round block type="primary" color="#00b578" @click="handlePickup">乘客上车</van-button>
        </div>
        <!-- 行程中：到达 -->
        <div class="btn-group" v-else-if="orderDetail?.status === 'picked_up'">
          <van-button class="main-btn" round block type="primary" color="#00b578" @click="handleFinish">到达终点</van-button>
        </div>
        <!-- 其他状态：仅返回 -->
        <div class="btn-group" v-else>
          <van-button round block plain @click="router.back()">返回列表</van-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import MapContainer from '@/components/MapContainer.vue'
import { useRoute, useRouter } from 'vue-router'
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { getOrderDetail, pickupOrder, finishOrder, cancelOrder } from '@/api/order'
import socket from '@/utils/socket'
import { showToast } from 'vant'

const route = useRoute()
const router = useRouter()
const orderId = route.params.id

const orderDetail = ref(null)
const centerLng = computed(() => Number(orderDetail.value?.end_lng) || 116.404)
const centerLat = computed(() => Number(orderDetail.value?.end_lat) || 39.915)

const isToStart = computed(() => orderDetail.value?.status === 'accepted')
const statusText = {
  pending: '等待接单',
  accepted: '前往起点接乘客',
  picked_up: '送乘客前往终点',
  finished: '订单已完成',
  cancelled: '订单已取消'
}

let timer = null
let mapInstance = null
let startMarker = null
let endMarker = null
let driving = null
let drivingCalc = null
let lastEtaTs = 0
const etaDistanceKm = ref(null)
const etaDurationMin = ref(null)

const mapContainerRef = ref(null)

// 地图绘制逻辑
const drawMarkersAndRoute = () => {
  if (!mapInstance || !window.AMap || !orderDetail.value) return
  const sLng = Number(orderDetail.value.start_lng)
  const sLat = Number(orderDetail.value.start_lat)
  const eLng = Number(orderDetail.value.end_lng)
  const eLat = Number(orderDetail.value.end_lat)

  if (startMarker) mapInstance.remove(startMarker)
  if (endMarker) mapInstance.remove(endMarker)

  // 起点 Marker
  startMarker = new window.AMap.Marker({
    position: [sLng, sLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png'
    })
  })

  // 终点 Marker
  endMarker = new window.AMap.Marker({
    position: [eLng, eLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png'
    })
  })

  // 如果是"accepted"状态（前往接乘客），不需要画全程路线，而是画"司机->乘客起点"的路线
  // 这里的 drawRoute 调用由 updateDriverToPassengerRoute 负责
  if (orderDetail.value.status === 'accepted') {
    // 初始先不画全程路线，等待获取到司机位置后再画
    if (driving) driving.clear()

    // 只显示乘客上车点（作为红标目的地）
    if (startMarker) {
      // 乘客起点 -> 红标（目的地）
      startMarker.setIcon(new window.AMap.Icon({
        size: new window.AMap.Size(24, 24),
        image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png'
      }))
    }
    // 隐藏乘客终点 Marker（此时还没到送乘客阶段）
    if (endMarker) endMarker.hide()

    return
  }

  // 行程中（picked_up）：蓝标=乘客上车点（已过），红标=乘客终点
  // 此时实际上起点应该是司机当前位置（蓝色），终点是乘客终点（红色）
  // 但为了保留原始路线信息，我们这里恢复默认显示
  if (startMarker) {
    startMarker.setIcon(new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png'
    }))
  }
  if (endMarker) endMarker.show()

  // 其他状态（如行程中），画全程路线（起点->终点）
  if (mapContainerRef.value) {
    mapContainerRef.value.drawRoute(sLng, sLat, eLng, eLat)
  }
}

// 司机接单后，规划从司机当前位置到乘客起点的路线
let hasPlannedRoute = false // 标记是否已经规划过路线

const updateDriverToPassengerRoute = (driverLng, driverLat) => {
  if (!mapInstance || !orderDetail.value || orderDetail.value.status !== 'accepted') return

  const passengerStartLng = Number(orderDetail.value.start_lng)
  const passengerStartLat = Number(orderDetail.value.start_lat)

  // 1. 更新司机当前位置 Marker（蓝标）
  // 为了简单，我们这里动态创建一个专门的司机 Marker
  // 注意：需要将 marker 实例挂载到组件外或作为全局变量，防止每次函数调用都重新创建
  if (!window.driverPosMarker) {
    if (mapInstance) {
      window.driverPosMarker = new window.AMap.Marker({
        map: mapInstance,
        icon: new window.AMap.Icon({
          size: new window.AMap.Size(24, 24),
          image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png'
        }),
        zIndex: 200 // 确保显示在路线上方
      })
    }
  }
  
  // 确保 marker 存在且地图实例也存在
  if (window.driverPosMarker) {
    window.driverPosMarker.setPosition([driverLng, driverLat])
    window.driverPosMarker.show()
    // 强制地图中心跟随司机移动（保持司机视角）
    if (mapInstance) mapInstance.setCenter([driverLng, driverLat])
  }

  // 2. 仅在首次获取位置时规划路线
  if (!hasPlannedRoute) {
    if (mapContainerRef.value) {
      mapContainerRef.value.drawRoute(driverLng, driverLat, passengerStartLng, passengerStartLat)
      hasPlannedRoute = true
    }
  }
}

const handleMapLoaded = (m) => {
  mapInstance = m
  drawMarkersAndRoute()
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

const handlePickup = async () => {
  // 校验距离
  const dist = Number(etaDistanceKm.value) * 1000 // 转换为米
  if (isNaN(dist) || dist > 100) {
    showToast('距离乘客太远，请到达上车点附近再操作')
    return
  }

  const res = await pickupOrder(orderId, orderDetail.value.driver_id)
  if (res?.code === 200) {
    orderDetail.value.status = 'picked_up'
    // 隐藏司机实时定位 Marker（如果有），恢复常规路线显示
    if (window.driverPosMarker) window.driverPosMarker.hide()
    drawMarkersAndRoute()
  }
}

const handleFinish = async () => {
  const res = await finishOrder(orderId, orderDetail.value.driver_id)
  if (res?.code === 200) orderDetail.value.status = 'finished'
}

const handleCancelDriver = async () => {
  const res = await cancelOrder(orderId, orderDetail.value.driver_id, 'driver')
  if (res?.code === 200) {
    orderDetail.value.status = 'cancelled'
    showToast('已取消接单')
    router.back()
  }
}

onMounted(async () => {
  await fetchDetail()
  socket.emit('order:subscribe', { orderId })

  // 实时上报位置（使用浏览器真实定位）
  // 注意：在PC端调试时位置可能不会变化
  if (navigator.geolocation) {
    const reportLocation = () => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { longitude, latitude } = position.coords

          // 【新增】如果是接单状态，实时更新司机->乘客的路线
          if (orderDetail.value?.status === 'accepted') {
            updateDriverToPassengerRoute(longitude, latitude)
          }

          // 仅在未完成且未取消时上报
          if (['accepted', 'picked_up'].includes(orderDetail.value?.status)) {
            socket.emit('location:update', {
              orderId,
              role: 'driver',
              lng: longitude,
              lat: latitude
            })

            // 计算ETA（基于真实位置）
            const now = Date.now()
            if (now - lastEtaTs > 8000 && window.AMap) {
              lastEtaTs = now
              const targetLng = Number(isToStart.value ? orderDetail.value.start_lng : orderDetail.value.end_lng)
              const targetLat = Number(isToStart.value ? orderDetail.value.start_lat : orderDetail.value.end_lat)

              const ensureCalc = () => {
                if (!drivingCalc) drivingCalc = new window.AMap.Driving({ map: null })
                drivingCalc.search([longitude, latitude], [targetLng, targetLat], (status, result) => {
                  if (status === 'complete' && result?.routes?.[0]) {
                    etaDistanceKm.value = (result.routes[0].distance / 1000).toFixed(2)
                    etaDurationMin.value = Math.ceil(result.routes[0].time / 60)
                  }
                })
              }

              if (!window.AMap.Driving) window.AMap.plugin('AMap.Driving', ensureCalc)
              else ensureCalc()
            }
          }
        },
        (err) => {
          console.warn('定位获取失败', err)
        },
        { enableHighAccuracy: true }
      )
    }

    // 每2秒上报一次真实位置（方便调试）
    timer = setInterval(reportLocation, 2000)
    // 立即上报一次
    reportLocation()
  }
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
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
  margin-right: 36px;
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

.passenger-avatar img {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.passenger-card {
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

.phone {
  font-weight: bold;
  font-size: 16px;
  color: #333;
}

.rating {
  font-size: 12px;
  color: #666;
  display: flex;
  align-items: center;
  gap: 4px;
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
  color: #ff5252;
}

.action-area {
  margin-top: auto;
}

.btn-group {
  display: flex;
  gap: 12px;
}

.sub-btn {
  flex: 1;
}

.main-btn {
  flex: 2;
}
</style>
