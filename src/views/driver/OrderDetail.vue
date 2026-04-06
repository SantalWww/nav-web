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

      <!-- 视角切换悬浮按钮 -->
      <div class="view-toggle-btn" @click="toggleFPV">
        <van-icon :name="isFPV ? 'aim' : 'expand-o'" />
        <span>{{ isFPV ? '3D视角' : '上帝视角' }}</span>
      </div>
    </div>

    <div class="bottom-panel">
      <!-- 状态与ETA -->
      <div class="status-header">
        <div class="status-info">
          <div class="main-status">{{ statusText[orderDetail?.status] }}</div>
          <div class="sub-status" v-if="etaDurationMin">
            {{ isToStart ? '距起点' : '距终点' }} {{ etaDistanceKm }}km，预计
            {{ etaDurationMin }}分钟
          </div>
        </div>
        <div class="passenger-avatar">
          <img :src="passengerAvatar" alt="乘客" />
        </div>
      </div>

      <!-- 乘客信息 -->
      <div class="passenger-card">
        <div class="info-row">
          <span class="phone"
            >乘客：{{
              orderDetail?.user_name ||
              '手机尾号' +
                (orderDetail?.user_phone
                  ? orderDetail.user_phone.slice(-4)
                  : '暂无手机号')
            }}</span
          >
          <span class="rating"
            ><van-icon name="star" color="#ff976a" /> {{ userStore.userInfo.averageRating || '5.0' }}</span
          >
        </div>
        <div class="info-row actions">
          <div class="action-btn" v-if="orderDetail?.user_phone">
            <a
              :href="'tel:' + orderDetail.user_phone"
              style="
                color: inherit;
                display: flex;
                align-items: center;
                gap: 4px;
              "
            >
              <van-icon name="phone-o" /> 电话
            </a>
          </div>
          <div class="action-btn" v-else><van-icon name="phone-o" /> 电话</div>
          <div class="action-btn" @click="router.push(`/chat/${orderId}`)">
            <van-icon name="chat-o" /> 消息
          </div>
          <div
            class="action-btn"
            v-if="['accepted', 'picked_up'].includes(orderDetail?.status)"
            @click="router.push(`/passenger/driver-items/${orderId}`)"
          >
            <van-icon name="bag-o" /> 共享物品
          </div>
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
          <span>{{
            orderDetail?.status === 'finished' ? '实收总额' : '预计收益'
          }}</span>
          <span class="price">¥{{ totalIncome }}</span>
        </div>

        <!-- 收益明细 -->
        <div class="fee-detail" v-if="consumedItems.length > 0">
          <div class="fee-item">
            <span>行程收益</span>
            <span>¥{{ orderDetail?.fee }}</span>
          </div>
          <div class="fee-item">
            <span>物品收益</span>
            <span>¥{{ itemIncome }}</span>
          </div>
        </div>
      </div>

      <!-- 操作按钮区 -->
      <div class="action-area">
        <!-- 已接单：取消/上车 -->
        <div class="btn-group" v-if="orderDetail?.status === 'accepted'">
          <van-button
            class="sub-btn"
            round
            block
            plain
            @click="handleCancelDriver"
            >取消接单</van-button
          >
          <van-button
            class="main-btn"
            round
            block
            type="primary"
            color="#00b578"
            @click="handlePickup"
            >乘客上车</van-button
          >
        </div>
        <!-- 行程中：到达 -->
        <div class="btn-group" v-else-if="orderDetail?.status === 'picked_up'">
          <van-button
            class="main-btn"
            round
            block
            type="primary"
            color="#00b578"
            @click="handleFinish"
            >到达终点</van-button
          >
        </div>
        <!-- 其他状态：仅返回 -->
        <div class="btn-group" v-else>
          <van-button round block plain @click="router.back()"
            >返回列表</van-button
          >
        </div>

        <!-- 模拟驾驶按钮（仅在已接单或行程中状态显示） -->
        <div
          class="btn-group"
          v-if="['accepted', 'picked_up'].includes(orderDetail?.status)"
          style="margin-top: 10px"
        >
          <van-button
            round
            block
            :type="isSimulating ? 'danger' : 'primary'"
            :color="isSimulating ? '#ff5252' : '#1989fa'"
            @click="toggleSimulation"
            :loading="simulationLoading"
          >
            {{ isSimulating ? '停止模拟' : '开始模拟驾驶' }}
          </van-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import MapContainer from '@/components/MapContainer.vue'
import { useRoute, useRouter } from 'vue-router'
import { ref, onMounted, onUnmounted, computed } from 'vue'
import {
  getOrderDetail,
  pickupOrder,
  finishOrder,
  cancelOrder
} from '@/api/order'
import { getOrderConsumedItems } from '@/api/driver'
import { getUserInfo } from '@/api/user'
import { useUserStore } from '@/stores/modules/user'
import socket from '@/utils/socket'
import { showToast } from 'vant'

const route = useRoute()
const router = useRouter()
const orderId = route.params.id
const userStore = useUserStore()

const orderDetail = ref(null)
const consumedItems = ref([])

const itemIncome = computed(() => {
  return consumedItems.value.reduce(
    (sum, i) => sum + Number(i.price) * i.quantity,
    0
  )
})

const totalIncome = computed(() => {
  const trip = Number(orderDetail.value?.fee || 0)
  return (trip + itemIncome.value).toFixed(2)
})
const centerLng = computed(() => Number(orderDetail.value?.end_lng) || 116.404)
const centerLat = computed(() => Number(orderDetail.value?.end_lat) || 39.915)

// 处理头像 URL
const passengerAvatar = computed(() => {
  const avatar = orderDetail.value?.user_avatar
  if (!avatar) return 'https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg'
  if (avatar.startsWith('http')) return avatar
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
  return baseUrl.replace(/\/$/, '') + avatar
})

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
let drivingCalc = null
let lastEtaTs = 0
const etaDistanceKm = ref(null)
const etaDurationMin = ref(null)

const mapContainerRef = ref(null)

// 视角控制相关
const isFPV = ref(false) // 是否开启第一人称视角（导航视角）
const toggleFPV = () => {
  isFPV.value = !isFPV.value
  if (!mapInstance) return

  if (isFPV.value) {
    // 开启第一人称：倾斜地图 + 锁定缩放
    mapInstance.setPitch(50, false)
    mapInstance.setZoom(18, false)
    showToast('已开启导航视角')
  } else {
    // 恢复上帝视角：归零倾斜和旋转
    mapInstance.setPitch(0, false)
    mapInstance.setRotation(0, false)
    mapInstance.setZoom(15, false)
    showToast('已恢复常规视角')
  }
}

// 模拟驾驶相关变量
const isSimulating = ref(false)
const simulationLoading = ref(false)
let simulationTimer = null
let simulationPath = [] // 存储模拟路径点
let currentPathIndex = 0

// 计算两点之间的角度（用于旋转地图）
const getAngle = (start, end) => {
  const diffLng = end.lng - start.lng
  const diffLat = end.lat - start.lat
  // 计算弧度
  const radian = Math.atan2(diffLng, diffLat)
  // 转换为角度
  return (radian * 180) / Math.PI
}

// 地图绘制逻辑
const drawMarkersAndRoute = () => {
  if (!mapInstance || !window.AMap || !orderDetail.value) return

  // 【新增】确保司机 Marker 存在
  ensureDriverMarkerExists()

  const sLng = Number(orderDetail.value.start_lng)
  const sLat = Number(orderDetail.value.start_lat)
  const eLng = Number(orderDetail.value.end_lng)
  const eLat = Number(orderDetail.value.end_lat)

  if (isNaN(sLng) || isNaN(sLat) || isNaN(eLng) || isNaN(eLat)) return

  if (startMarker) mapInstance.remove(startMarker)
  if (endMarker) mapInstance.remove(endMarker)

  // 起点 Marker
  startMarker = new window.AMap.Marker({
    position: [sLng, sLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png',
      imageSize: new window.AMap.Size(24, 24)
    }),
    offset: new window.AMap.Pixel(-12, -24) // 24x24 底部中心
  })

  endMarker = new window.AMap.Marker({
    position: [eLng, eLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png',
      imageSize: new window.AMap.Size(24, 24)
    }),
    offset: new window.AMap.Pixel(-12, -24) // 24x24 底部中心
  })

  // 如果是"accepted"状态（前往接乘客），不需要画全程路线，而是画"司机->乘客起点"的路线
  // 这里的 drawRoute 调用由 updateDriverToPassengerRoute 负责
  if (orderDetail.value.status === 'accepted') {
    // 初始先不画全程路线，等待获取到司机位置后再画
    // (注：路线清除逻辑在 updateDriverToPassengerRoute 的 mapContainerRef.value.drawRoute 中自动处理)

    // 只显示乘客上车点（作为红标目的地）
    if (startMarker) {
      // 乘客起点 -> 红标（目的地）
      startMarker.setIcon(
        new window.AMap.Icon({
          size: new window.AMap.Size(24, 24),
          image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png'
        })
      )
    }
    // 隐藏乘客终点 Marker（此时还没到送乘客阶段）
    if (endMarker) endMarker.hide()

    return
  }

  // 行程中（picked_up）：乘客已上车，隐藏乘客上车点 Marker（蓝标），只显示乘客终点 Marker（红标）
  // 此时司机图标（蓝标/小车）代表了双方的位置
  if (orderDetail.value.status === 'picked_up') {
    if (startMarker) startMarker.hide()
    if (endMarker) endMarker.show()
  } else {
    // 其他状态（如完成或默认显示）：恢复默认显示
    if (startMarker) {
      startMarker.show()
      startMarker.setIcon(
        new window.AMap.Icon({
          size: new window.AMap.Size(24, 24),
          image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png'
        })
      )
    }
    if (endMarker) endMarker.show()
  }

  // 其他状态（如行程中），画全程路线（起点->终点）
  if (mapContainerRef.value) {
    mapContainerRef.value.drawRoute(sLng, sLat, eLng, eLat)
  }
}

// 司机接单后，规划从司机当前位置到乘客起点的路线
let hasPlannedRoute = false // 标记是否已经规划过路线

const updateDriverToPassengerRoute = (driverLng, driverLat) => {
  if (
    !mapInstance ||
    !orderDetail.value ||
    orderDetail.value.status !== 'accepted'
  )
    return

  const dLng = Number(driverLng)
  const dLat = Number(driverLat)
  if (isNaN(dLng) || isNaN(dLat)) return

  const passengerStartLng = Number(orderDetail.value.start_lng)
  const passengerStartLat = Number(orderDetail.value.start_lat)

  if (isNaN(passengerStartLng) || isNaN(passengerStartLat)) return

  // 1. 确保司机 Marker 存在并更新位置
  ensureDriverMarkerExists()

  // 确保 marker 存在且地图实例也存在
  if (window.driverPosMarker) {
    window.driverPosMarker.setPosition([dLng, dLat])
    window.driverPosMarker.show()
    // 强制地图中心跟随司机移动（保持司机视角）
    if (mapInstance) mapInstance.setCenter([dLng, dLat])
  }

  // 2. 仅在首次获取位置时规划路线
  if (!hasPlannedRoute) {
    if (mapContainerRef.value) {
      mapContainerRef.value.drawRoute(
        dLng,
        dLat,
        passengerStartLng,
        passengerStartLat
      )
      hasPlannedRoute = true
    }
  }
}

const handleMapLoaded = (m) => {
  mapInstance = m
  ensureDriverMarkerExists()
  drawMarkersAndRoute()
}

// 使用高德地图规划真实路线并获取路径点
const generateRealRoutePath = async (startLng, startLat, endLng, endLat) => {
  return new Promise((resolve, reject) => {
    if (!window.AMap) {
      reject(new Error('高德地图SDK未加载'))
      return
    }

    window.AMap.plugin('AMap.Driving', () => {
      const driving = new window.AMap.Driving({
        map: null, // 不自动显示在地图上
        hideMarkers: true,
        showTraffic: false
      })

      driving.search(
        new window.AMap.LngLat(startLng, startLat),
        new window.AMap.LngLat(endLng, endLat),
        (status, result) => {
          if (status === 'complete' && result?.routes?.[0]) {
            const route = result.routes[0]
            const path = []

            // 提取所有路径点
            if (route.steps && route.steps.length > 0) {
              route.steps.forEach((step) => {
                if (step.path && step.path.length > 0) {
                  step.path.forEach((point) => {
                    path.push({
                      lng: point.getLng(),
                      lat: point.getLat()
                    })
                  })
                }
              })
            }

            // 如果路径点太少，添加中间点
            if (path.length < 20) {
              const enhancedPath = []
              for (let i = 0; i < path.length - 1; i++) {
                const current = path[i]
                const next = path[i + 1]
                enhancedPath.push(current)

                // 在两点之间添加中间点
                const steps = 5
                for (let j = 1; j < steps; j++) {
                  const progress = j / steps
                  enhancedPath.push({
                    lng: current.lng + (next.lng - current.lng) * progress,
                    lat: current.lat + (next.lat - current.lat) * progress
                  })
                }
              }
              if (path.length > 0) {
                enhancedPath.push(path[path.length - 1])
              }
              resolve(enhancedPath)
            } else {
              resolve(path)
            }
          } else {
            reject(new Error('路线规划失败'))
          }
        }
      )
    })
  })
}

// 开始/停止模拟驾驶
const toggleSimulation = async () => {
  if (isSimulating.value) {
    // 停止模拟
    stopSimulation()
  } else {
    // 开始模拟
    await startSimulation()
  }
}

// 开始模拟驾驶 - 使用真实路线规划
const startSimulation = async () => {
  // 【新增】确保司机标记在模拟开始前已存在
  ensureDriverMarkerExists()

  if (!orderDetail.value || !mapInstance) {
    return
  }

  simulationLoading.value = true

  try {
    // 获取起点和终点坐标
    let startLng, startLat, endLng, endLat

    if (orderDetail.value.status === 'accepted') {
      // 已接单状态：从司机当前位置到乘客起点
      if (window.driverPosMarker) {
        const position = window.driverPosMarker.getPosition()
        startLng = position.getLng()
        startLat = position.getLat()
      } else {
        // 如果没有司机位置，使用订单起点附近作为起点
        startLng =
          Number(orderDetail.value.start_lng) + (Math.random() - 0.5) * 0.01
        startLat =
          Number(orderDetail.value.start_lat) + (Math.random() - 0.5) * 0.01
      }
      endLng = Number(orderDetail.value.start_lng)
      endLat = Number(orderDetail.value.start_lat)
    } else if (orderDetail.value.status === 'picked_up') {
      // 行程中状态：从乘客起点到终点
      startLng = Number(orderDetail.value.start_lng)
      startLat = Number(orderDetail.value.start_lat)
      endLng = Number(orderDetail.value.end_lng)
      endLat = Number(orderDetail.value.end_lat)
    }

    // 使用高德地图规划真实路线
    simulationPath = await generateRealRoutePath(
      startLng,
      startLat,
      endLng,
      endLat
    )

    if (simulationPath.length === 0) {
      throw new Error('未能生成有效路径')
    }

    currentPathIndex = 0

    // 停止真实位置上报
    if (timer) {
      clearInterval(timer)
      timer = null
    }

    showToast(`路线规划成功，共${simulationPath.length}个路径点`)

    // 发送完整路径给后端，让乘客端同步
    socket.emit('simulate:path', {
      orderId,
      path: simulationPath,
      speed: 1000 // 1000km/h 的模拟速度
    })

    // 使用高德地图的moveAlong实现平滑移动
    if (window.driverPosMarker && simulationPath.length > 0) {
      // 将路径转换为高德地图需要的格式
      const pathForMoveAlong = simulationPath.map(
        (point) => new window.AMap.LngLat(point.lng, point.lat)
      )

      // 检查moveAlong方法是否存在
      if (typeof window.driverPosMarker.moveAlong === 'function') {
        // 使用moveAlong实现平滑移动
        window.driverPosMarker.moveAlong(pathForMoveAlong, {
          speed: 1000, // 速度 1000km/h
          circlable: false,
          autoRotation: true // 自动旋转角度
        })

        // 监听移动完成事件
        window.driverPosMarker.on('movealong', () => {
          stopSimulation(true)
        })
      } else {
        // 降级处理：使用定时器模拟移动
        simulateMovementWithTimer(pathForMoveAlong)
      }
    }

    // 开始模拟位置上报（降低频率，避免过多请求）
    isSimulating.value = true
    simulationTimer = setInterval(() => {
      if (currentPathIndex < simulationPath.length) {
        const currentPoint = simulationPath[currentPathIndex]

        // 模拟位置上报
        socket.emit('location:update', {
          orderId,
          role: 'driver',
          lng: currentPoint.lng,
          lat: currentPoint.lat
        })

        // 【新增】更新司机端本地 Marker 位置（如果 moveAlong 没有起作用，这里作为双重保险）
        if (window.driverPosMarker) {
          window.driverPosMarker.setPosition([
            currentPoint.lng,
            currentPoint.lat
          ])
          // 地图跟随
          if (mapInstance) {
            mapInstance.setCenter([currentPoint.lng, currentPoint.lat])

            // 如果开启了第一人称视角，实时更新地图旋转角度
            if (isFPV.value && currentPathIndex < simulationPath.length - 1) {
              const nextPoint = simulationPath[currentPathIndex + 1]
              const angle = getAngle(currentPoint, nextPoint)
              mapInstance.setRotation(-angle, false) // 负号是因为高德旋转方向定义
            }
          }
        }

        // 更新ETA信息
        updateSimulationETA(currentPoint.lng, currentPoint.lat)

        // 修改：允许索引超过 length - 1 以触发 else 分支
        const step = Math.max(1, Math.floor(simulationPath.length / 60))
        currentPathIndex += step
      } else {
        // 到达终点，自动停止
        stopSimulation(true)
      }
    }, 1000) // 每1秒上报并同步一次本地 UI
  } catch (error) {
    showToast('模拟驾驶启动失败：' + error.message)
  } finally {
    simulationLoading.value = false
  }
}

// 停止模拟驾驶
const stopSimulation = (isAuto = false) => {
  if (!isSimulating.value) return

  if (simulationTimer) {
    clearInterval(simulationTimer)
    simulationTimer = null
  }

  // 【新增】如果正在进行 AMap 动画，停止它
  if (
    window.driverPosMarker &&
    typeof window.driverPosMarker.stopMove === 'function'
  ) {
    window.driverPosMarker.stopMove()
  }

  isSimulating.value = false
  simulationPath = []
  currentPathIndex = 0

  // 恢复真实位置上报
  if (!timer && navigator.geolocation) {
    const reportLocation = () => {
      // 如果正在模拟，不执行真实定位逻辑，由模拟逻辑接管
      if (isSimulating.value) return

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { longitude, latitude } = position.coords
          if (['accepted', 'picked_up'].includes(orderDetail.value?.status)) {
            socket.emit('location:update', {
              orderId,
              role: 'driver',
              lng: longitude,
              lat: latitude
            })
          }
        },
        (err) => {
          console.warn('定位获取失败', err)
        },
        { enableHighAccuracy: true }
      )
    }

    timer = setInterval(reportLocation, 2000)
  }

  showToast(isAuto ? '模拟驾驶完成' : '已停止模拟驾驶')
}

// 确保司机标记存在
const ensureDriverMarkerExists = () => {
  if (!mapInstance || !window.AMap || !orderDetail.value) return

  // 如果已经存在 Marker，但它没有在当前地图实例上，先移除它（防止跨页面残留）
  if (window.driverPosMarker) {
    try {
      // 检查 marker 是否在地图上，如果不在或者需要更新位置，这里可以处理
      if (window.driverPosMarker.getMap() !== mapInstance) {
        window.driverPosMarker.setMap(mapInstance)
      }
      // 【关键修复】确保 Marker 是显示状态
      window.driverPosMarker.show()
      return // 已经存在且已关联地图，直接返回
    } catch {
      window.driverPosMarker = null
    }
  }

  let initialLng, initialLat

  if (orderDetail.value?.status === 'accepted') {
    // 已接单状态：在乘客起点附近创建标记（作为初始位置）
    // 优先尝试从 orderDetail 中获取（如果后端存了司机位置的话，目前看起来没存，所以用随机偏移模拟）
    const sLng = Number(orderDetail.value.start_lng)
    const sLat = Number(orderDetail.value.start_lat)
    if (isNaN(sLng) || isNaN(sLat)) return

    initialLng = sLng + (Math.random() - 0.5) * 0.01
    initialLat = sLat + (Math.random() - 0.5) * 0.01
  } else if (orderDetail.value?.status === 'picked_up') {
    // 行程中状态：在乘客起点创建标记
    const sLng = Number(orderDetail.value.start_lng)
    const sLat = Number(orderDetail.value.start_lat)
    if (isNaN(sLng) || isNaN(sLat)) return

    initialLng = sLng
    initialLat = sLat
  } else {
    // 其他状态：使用订单终点
    const eLng = Number(orderDetail.value?.end_lng)
    const eLat = Number(orderDetail.value?.end_lat)
    if (isNaN(eLng) || isNaN(eLat)) {
      initialLng = 116.404
      initialLat = 39.915
    } else {
      initialLng = eLng
      initialLat = eLat
    }
  }

  try {
    window.driverPosMarker = new window.AMap.Marker({
      map: mapInstance,
      position: [initialLng, initialLat],
      icon: new window.AMap.Icon({
        size: new window.AMap.Size(24, 24),
        image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png',
        imageSize: new window.AMap.Size(24, 24)
      }),
      zIndex: 200,
      offset: new window.AMap.Pixel(-12, -24) // 底部中心对齐
    })
    console.log('Driver marker created at:', initialLng, initialLat)
  } catch (error) {
    console.error('Failed to create driver marker:', error)
  }
}

// 降级方案：使用定时器模拟移动
const simulateMovementWithTimer = (pathPoints) => {
  if (!pathPoints || pathPoints.length === 0) {
    return
  }

  let currentIndex = 0
  const totalSteps = pathPoints.length
  const stepInterval = 100 // 每100ms移动一步，实现平滑效果

  const moveStep = () => {
    if (!isSimulating.value) {
      return
    }

    if (currentIndex >= totalSteps) {
      // 移动完成
      stopSimulation(true)
      return
    }

    const currentPoint = pathPoints[currentIndex]

    // 更新司机位置
    if (window.driverPosMarker && currentPoint) {
      window.driverPosMarker.setPosition(currentPoint)
      if (mapInstance) {
        mapInstance.setCenter(currentPoint)
      }

      // 模拟位置上报（降低频率）
      if (currentIndex % 10 === 0) {
        // 每10步上报一次
        socket.emit('location:update', {
          orderId,
          role: 'driver',
          lng: currentPoint.getLng ? currentPoint.getLng() : currentPoint.lng,
          lat: currentPoint.getLat ? currentPoint.getLat() : currentPoint.lat
        })
      }
    }

    currentIndex++

    if (isSimulating.value) {
      setTimeout(moveStep, stepInterval)
    }
  }

  // 开始移动
  moveStep()
}

// 更新模拟驾驶的ETA信息
const updateSimulationETA = (currentLng, currentLat) => {
  if (!window.AMap || !orderDetail.value) return

  const now = Date.now()
  if (now - lastEtaTs > 8000) {
    lastEtaTs = now
    const targetLng = Number(
      isToStart.value ? orderDetail.value.start_lng : orderDetail.value.end_lng
    )
    const targetLat = Number(
      isToStart.value ? orderDetail.value.start_lat : orderDetail.value.end_lat
    )

    const ensureCalc = () => {
      if (!drivingCalc) drivingCalc = new window.AMap.Driving({ map: null })
      drivingCalc.search(
        [currentLng, currentLat],
        [targetLng, targetLat],
        (status, result) => {
          if (status === 'complete' && result?.routes?.[0]) {
            etaDistanceKm.value = (result.routes[0].distance / 1000).toFixed(2)
            etaDurationMin.value = Math.ceil(result.routes[0].time / 60)
          }
        }
      )
    }

    if (!window.AMap.Driving) window.AMap.plugin('AMap.Driving', ensureCalc)
    else ensureCalc()
  }
}

const fetchDetail = async () => {
  const [res, itemsRes] = await Promise.all([
    getOrderDetail(orderId),
    getOrderConsumedItems(orderId)
  ])

  if (res?.code === 200) {
    orderDetail.value = res.data
    ensureDriverMarkerExists()
    drawMarkersAndRoute()
  } else {
    showToast('订单不存在')
    router.back()
  }

  if (itemsRes?.code === 200) {
    consumedItems.value = itemsRes.data
  }
}

// 刷新司机余额
const refreshDriverBalance = async () => {
  try {
    const res = await getUserInfo(userStore.userInfo.id)
    if (res.code === 200) {
      userStore.userInfo.balance = res.data.balance
    }
  } catch (err) {
    console.error('刷新余额失败', err)
  }
}

const handlePickup = async () => {
  const res = await pickupOrder(orderId, orderDetail.value.driver_id)
  if (res?.code === 200) {
    // 【新增】如果正在模拟，先停止当前模拟（前往接人的模拟）
    if (isSimulating.value) stopSimulation(false)

    orderDetail.value.status = 'picked_up'
    // 保持司机 Marker 显示，它将代表接下来的行程位置
    drawMarkersAndRoute()

    // 重置路径规划标记，以便下次开始模拟（送人阶段）时重新规划
    hasPlannedRoute = false
  }
}

const handleFinish = async () => {
  try {
    const res = await finishOrder(orderId, orderDetail.value.driver_id)
    if (res?.code === 200) {
      orderDetail.value.status = 'finished'
      showToast(`订单已完成，总收益 ¥${totalIncome.value}`)
      await refreshDriverBalance()
    } else {
      showToast(res.msg || '操作失败')
    }
  } catch {
    showToast('操作失败')
  }
}

const handleCancelDriver = async () => {
  const res = await cancelOrder(orderId, orderDetail.value.driver_id, 'driver')
  if (res?.code === 200) {
    orderDetail.value.status = 'cancelled'
    showToast('已取消接单')
    router.back()
  }
}

// Socket 事件处理函数
const onOrderStatus = (p) => {
  if (String(p.orderId) === String(orderId)) {
    orderDetail.value.status = p.status
    // 状态变化后重新绘制/更新 Marker 状态（例如隐藏已上车的起点标记）
    drawMarkersAndRoute()
    // 状态变化时也刷新一下明细（防止状态同步时数据未更新）
    fetchDetail()
  }
}

// 处理页面可见性变化（移动端后台恢复或锁屏唤醒）
const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    console.log('[App] 页面恢复可见，主动拉取最新订单状态')
    fetchDetail()
    if (socket.disconnected) {
      socket.connect()
    }
  }
}

// 处理 Socket 重连
const onSocketConnect = () => {
  console.log('[Socket] 重连成功，重新订阅并拉取最新状态')
  socket.emit('order:subscribe', { orderId })
  fetchDetail()
}

// 物品更新监听
const onItemsUpdated = (p) => {
  if (String(p.orderId) === String(orderId)) {
    console.log('[Socket] 物品更新，刷新明细')
    fetchDetail()
  }
}

onMounted(async () => {
  await fetchDetail()
  socket.emit('order:subscribe', { orderId })

  // 监听订单状态变化
  socket.on('order:status', onOrderStatus)
  // 监听物品更新
  socket.on('order:items_updated', onItemsUpdated)

  socket.on('connect', onSocketConnect)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  // 实时上报位置（使用浏览器真实定位）
  // 注意：在PC端调试时位置可能不会变化
  if (navigator.geolocation) {
    const reportLocation = () => {
      // 如果正在模拟，不执行真实定位逻辑，由模拟逻辑接管
      if (isSimulating.value) return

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
              const targetLng = Number(
                isToStart.value
                  ? orderDetail.value.start_lng
                  : orderDetail.value.end_lng
              )
              const targetLat = Number(
                isToStart.value
                  ? orderDetail.value.start_lat
                  : orderDetail.value.end_lat
              )

              const ensureCalc = () => {
                if (!drivingCalc)
                  drivingCalc = new window.AMap.Driving({ map: null })
                drivingCalc.search(
                  [longitude, latitude],
                  [targetLng, targetLat],
                  (status, result) => {
                    if (status === 'complete' && result?.routes?.[0]) {
                      etaDistanceKm.value = (
                        result.routes[0].distance / 1000
                      ).toFixed(2)
                      etaDurationMin.value = Math.ceil(
                        result.routes[0].time / 60
                      )
                    }
                  }
                )
              }

              if (!window.AMap.Driving)
                window.AMap.plugin('AMap.Driving', ensureCalc)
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
  if (simulationTimer) clearInterval(simulationTimer)

  // 移除 Socket 监听器
  socket.off('order:status', onOrderStatus)
  socket.off('order:items_updated', onItemsUpdated)
  socket.off('connect', onSocketConnect)

  document.removeEventListener('visibilitychange', handleVisibilityChange)

  // 销毁地图实例
  if (mapInstance) {
    mapInstance.destroy()
  }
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

.view-toggle-btn {
  position: absolute;
  right: 15px;
  bottom: 20px;
  background: rgba(255, 255, 255, 0.9);
  padding: 8px 12px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  gap: 6px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  font-size: 13px;
  color: #333;
  z-index: 10;
  transition: all 0.3s;
}

.view-toggle-btn:active {
  transform: scale(0.95);
  background: #f0f0f0;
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
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  font-size: 20px;
}

.page-title {
  flex: 1;
  text-align: center;
  font-weight: 600;
  font-size: 16px;
  margin-right: 36px;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.8);
}

.bottom-panel {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 40%;
  background: #fff;
  border-radius: 20px 20px 0 0;
  box-shadow: 0 -5px 20px rgba(0, 0, 0, 0.05);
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
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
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
.dot.green {
  background: #00b578;
}
.dot.red {
  background: #ff5252;
}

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

.fee-detail {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #eee;
}

.fee-item {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #999;
  margin-bottom: 4px;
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
