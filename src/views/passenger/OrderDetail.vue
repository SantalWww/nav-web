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
          <img :src="driverAvatar" alt="司机" />
        </div>
      </div>

      <!-- 司机/车辆信息（仅接单后显示） -->
      <div class="driver-card" v-if="orderDetail?.driver_id">
        <div class="info-row">
          <span class="plate">{{
            orderDetail.driver_plate || '暂无车牌'
          }}</span>
          <span class="car-model"
            >{{ orderDetail.driver_car_model || '车辆信息' }} ·
            {{ orderDetail.driver_name }}</span
          >
          <span class="driver-rating" v-if="orderDetail.driver_average_rating">
            <van-icon name="star" color="#ff976a" />
            {{ Number(orderDetail.driver_average_rating).toFixed(1) }}
          </span>
        </div>
        <div class="info-row actions">
          <div class="action-btn" v-if="orderDetail.driver_phone">
            <a
              :href="'tel:' + orderDetail.driver_phone"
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

        <!-- 费用明细 -->
        <div
          class="fee-detail"
          v-if="orderDetail?.status === 'finished' || consumedItems.length > 0"
        >
          <div class="divider"></div>
          <div class="fee-item">
            <span>行程费用</span>
            <span>¥{{ orderDetail?.fee }}</span>
          </div>
          <div class="fee-item" v-if="itemFee > 0">
            <span>共享物品</span>
            <span>¥{{ itemFee }}</span>
          </div>
        </div>

        <div class="divider"></div>
        <div class="fee-row">
          <span>{{
            orderDetail?.status === 'finished' ? '实付总额' : '预估总额'
          }}</span>
          <span class="price">¥{{ totalFee }}</span>
        </div>
        <div class="payment-tip" v-if="orderDetail?.status === 'finished'">
          已从账户余额扣减完成支付
        </div>

        <!-- 订单评价展示 -->
        <div class="rating-display" v-if="orderDetail?.rating">
          <div class="divider"></div>
          <div class="rating-header">
            <span>您的评价</span>
            <van-rate v-model="orderDetail.rating" readonly color="#ffd21e" />
          </div>
          <div class="rating-comment">{{ orderDetail.comment }}</div>
        </div>
      </div>

      <!-- 底部操作区 -->
      <div class="action-area">
        <!-- 待接单/接单中：取消订单 -->
        <van-button
          v-if="showCancelBtn"
          block
          round
          color="#ff5252"
          plain
          style="pointer-events: auto"
          @click="handleCancel"
        >
          取消订单
        </van-button>

        <!-- 已完成：返回首页 -->
        <div
          class="finished-actions"
          v-if="
            orderDetail?.status === 'finished' ||
            orderDetail?.status === 'cancelled'
          "
        >
          <van-button
            block
            round
            color="#00b578"
            style="margin-bottom: 12px"
            @click="handleReOrder"
          >
            再来一单
          </van-button>
          <van-button block round plain @click="router.push('/passenger/home')">
            返回首页
          </van-button>
        </div>
      </div>
    </div>

    <!-- 评价弹窗 -->
    <van-popup
      v-model:show="showRatingDialog"
      round
      :close-on-click-overlay="false"
      class="rating-popup"
    >
      <div class="rating-dialog-wrapper">
        <div class="rating-header-bar">
          <div class="title">行程评价</div>
          <van-icon name="cross" class="close-icon" @click="handlePermanentlySkipRating" />
        </div>
        <div class="rating-dialog-content">
          <div class="rating-stars">
            <van-rate v-model="ratingValue" :size="30" color="#ffd21e" void-icon="star" void-color="#eee" />
            <div class="rating-text">{{ ratingTips[ratingValue] }}</div>
          </div>
          <van-field
            v-model="ratingComment"
            rows="2"
            autosize
            type="textarea"
            placeholder="评价内容不能为空"
            maxlength="50"
            show-word-limit
            class="rating-input"
          />
        </div>
        <div class="dialog-footer">
          <van-button class="footer-btn" @click="showRatingDialog = false">下次再说</van-button>
          <van-button
            class="footer-btn confirm"
            type="primary"
            :disabled="!isRatingValid"
            @click="handleSubmitRating"
          >提交评价</van-button>
        </div>
      </div>
    </van-popup>
  </div>
</template>

<script setup>
import MapContainer from '@/components/MapContainer.vue'
import { useRoute, useRouter } from 'vue-router'
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { getOrderDetail, cancelOrder, rateOrder, skipRatingOrder } from '@/api/order'
import { getOrderConsumedItems } from '@/api/driver'
import { useUserStore } from '@/stores/modules/user'
import socket from '@/utils/socket'
import { showToast} from 'vant'
import { getUserInfo } from '@/api/user'

const route = useRoute()
const router = useRouter()
const orderId = route.params.id

const orderDetail = ref(null)
const consumedItems = ref([])
const userStore = useUserStore()
const userInfo = userStore.userInfo

let isMounted = true

// 评价相关状态
const showRatingDialog = ref(false)
const ratingValue = ref(5)
const ratingComment = ref('默认五星好评！')
const isSubmittingRating = ref(false)
const ratingTips = {
  1: '极差',
  2: '不满',
  3: '一般',
  4: '满意',
  5: '非常满意'
}

const isRatingValid = computed(() => {
  return ratingComment.value.trim().length > 0
})

const handleSubmitRating = async () => {
  if (isSubmittingRating.value) return
  isSubmittingRating.value = true
  try {
    const res = await rateOrder(orderId, ratingValue.value, ratingComment.value)
    if (res.code === 200) {
      showToast('评价成功')
      showRatingDialog.value = false
      await fetchDetail() // 刷新订单详情
    } else {
      showToast(res.msg || '评价失败')
    }
  } catch {
    showToast('评价提交失败')
  } finally {
    isSubmittingRating.value = false
  }
}

const handlePermanentlySkipRating = async () => {
  // 如果已经提交评分或正在提交评分，则不再触发 skip
  if (isSubmittingRating.value) return

  // 立即关闭弹窗，提供更好的用户体验
  showRatingDialog.value = false

  // 只有当订单状态是已完成，且还没有评价时才触发 skip
  if (
    orderDetail.value?.status === 'finished' &&
    !orderDetail.value?.rating &&
    !orderDetail.value?.rating_skipped
  ) {
    try {
      const res = await skipRatingOrder(orderId)
      if (res.code === 200) {
        orderDetail.value.rating_skipped = 1
        console.log('Successfully permanently skipped rating')
      }
    } catch (err) {
      console.warn('Skip rating request failed:', err)
    }
  }
}

// 监听评分变化，改变默认行为
watch(ratingValue, (newVal) => {
  // 如果当前是默认评价且评分发生了变化，则清空
  if (ratingComment.value === '默认五星好评！' && newVal !== 5) {
    ratingComment.value = ''
  }
})

const itemFee = computed(() => {
  return consumedItems.value.reduce(
    (sum, i) => sum + Number(i.price) * i.quantity,
    0
  )
})

const totalFee = computed(() => {
  const trip = Number(orderDetail.value?.fee || 0)
  return (trip + itemFee.value).toFixed(2)
})

const handleReOrder = () => {
  if (!orderDetail.value) return

  // 将当前订单的起点和终点信息存入 sessionStorage，供创建订单页使用
  const origin = {
    name: orderDetail.value.start,
    location: `${orderDetail.value.start_lng},${orderDetail.value.start_lat}`
  }
  const destination = {
    name: orderDetail.value.end,
    location: `${orderDetail.value.end_lng},${orderDetail.value.end_lat}`
  }

  sessionStorage.setItem('selected_origin', JSON.stringify(origin))
  sessionStorage.setItem('selected_destination', JSON.stringify(destination))

  showToast('已加载行程信息')
  router.push('/passenger/order/create')
}

// 处理头像 URL
const driverAvatar = computed(() => {
  const avatar = orderDetail.value?.driver_avatar
  if (!avatar) return 'https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg'
  if (avatar.startsWith('http')) return avatar
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
  return baseUrl.replace(/\/$/, '') + avatar
})

// 地图相关状态
const driverLng = ref(null)
const driverLat = ref(null)
const centerLng = computed(() => {
  // 如果司机已接单且有司机位置，但这里乘客端不需要以司机为中心
  // 需求：乘客端始终以自己为中心（或行程为中心）
  // 这里逻辑可以简化：如果有行程，以起点为中心，或者保持默认
  return Number(orderDetail.value?.start_lng) || 116.404
})
const centerLat = computed(() => {
  return Number(orderDetail.value?.start_lat) || 39.915
})
let mapInstance = null
let driverMarker = null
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
  // 只有 pending (等待接单) 状态下可以取消
  // accepted (司机已接单) 状态下，虽然技术上可以取消，但根据新需求"司机点击上车后不能取消"
  // 这里其实是"司机接单后"是否能取消？
  // 用户描述："司机点击乘客上车后，乘客不能再点击取消订单了" -> 这意味着 picked_up 不能取消
  // 之前的逻辑是 pending 和 accepted 都可以取消，这符合新需求（picked_up 不在其中）
  // 但为了防止误操作，或者如果业务要求接单后也不能取消，需要改这里
  // 暂时保持 pending 和 accepted 可取消
  return (
    orderDetail.value &&
    ['pending', 'accepted'].includes(orderDetail.value.status)
  )
})

// 地图绘制逻辑（保留原有核心逻辑，仅调整UI绑定）
const drawMarkersAndRoute = () => {
  if (!mapInstance || !window.AMap || !orderDetail.value) return
  const sLng = Number(orderDetail.value.start_lng)
  const sLat = Number(orderDetail.value.start_lat)
  const eLng = Number(orderDetail.value.end_lng)
  const eLat = Number(orderDetail.value.end_lat)

  if (isNaN(sLng) || isNaN(sLat) || isNaN(eLng) || isNaN(eLat)) return

  if (startMarker) mapInstance.remove(startMarker)
  if (endMarker) mapInstance.remove(endMarker)

  startMarker = new window.AMap.Marker({
    position: [sLng, sLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png',
      imageSize: new window.AMap.Size(24, 24)
    }),
    offset: new window.AMap.Pixel(-12, -24)
  })

  // 行程中（picked_up）：乘客已上车，隐藏乘客起点 Marker，只显示终点和司机图标
  if (orderDetail.value.status === 'picked_up') {
    if (startMarker) startMarker.hide()
  }

  endMarker = new window.AMap.Marker({
    position: [eLng, eLat],
    map: mapInstance,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(24, 24),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png',
      imageSize: new window.AMap.Size(24, 24)
    }),
    offset: new window.AMap.Pixel(-12, -24)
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

// 补充一个更新司机图标的方法，确保在地图加载后也能被调用
const updateDriverMarker = () => {
  if (
    !mapInstance ||
    !window.AMap ||
    driverLng.value === null ||
    driverLat.value === null
  )
    return
  const pos = [driverLng.value, driverLat.value]

  if (!driverMarker) {
    // 使用本地图片作为司机小车图标
    driverMarker = new window.AMap.Marker({
      position: pos,
      map: mapInstance,
      icon: new window.AMap.Icon({
        size: new window.AMap.Size(40, 40),
        image: '/carIcon/taxi-1.png',
        imageSize: new window.AMap.Size(40, 40)
      }),
      offset: new window.AMap.Pixel(-20, -20), // 居中对齐
      zIndex: 200
    })
  } else {
    driverMarker.setPosition(pos)
    driverMarker.show()
  }
}

// 保持原有的ETA计算与Socket逻辑
const calcEtaFromDriver = (lng, lat) => {
  // ...保持原有逻辑不变...
  if (!orderDetail.value || !window.AMap) return
  const isToStart = orderDetail.value.status === 'accepted'
  const tLng = Number(
    isToStart ? orderDetail.value.start_lng : orderDetail.value.end_lng
  )
  const tLat = Number(
    isToStart ? orderDetail.value.start_lat : orderDetail.value.end_lat
  )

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
  const [res, itemsRes] = await Promise.all([
    getOrderDetail(orderId),
    getOrderConsumedItems(orderId)
  ])

  if (!isMounted) return

  if (res?.code === 200) {
    orderDetail.value = res.data
    drawMarkersAndRoute()

    // 检查是否需要弹出评价框：已完成、未评价、未永久跳过
    if (
      orderDetail.value.status === 'finished' &&
      !orderDetail.value.rating &&
      !orderDetail.value.rating_skipped
    ) {
      showRatingDialog.value = true
    }
  } else {
    showToast('订单不存在')
    router.back()
  }

  if (itemsRes?.code === 200) {
    consumedItems.value = itemsRes.data
  }
}

// 刷新用户余额
const refreshUserBalance = async () => {
  try {
    const res = await getUserInfo(userInfo.id)
    if (res.code === 200) {
      userStore.userInfo.balance = res.data.balance
    }
  } catch (err) {
    console.error('刷新余额失败', err)
  }
}

const handleCancel = async () => {
  const res = await cancelOrder(orderId, userInfo.id, 'passenger')
  if (res?.code === 200) {
    showToast('取消成功')
    router.back()
  }
}

// Socket 事件处理函数
const onOrderStatus = async (p) => {
  if (!isMounted) return
  if (String(p.orderId) === String(orderId)) {
    const oldStatus = orderDetail.value?.status
    orderDetail.value.status = p.status

    if (p.status === 'cancelled' && oldStatus !== 'cancelled') {
      showToast('订单已取消')
      // 如果已取消，不再继续执行后续复杂的详情获取和重绘逻辑
      return
    }

    await fetchDetail() // 状态变更时刷新详情，获取最新费用、司机信息等
    if (!isMounted) return

    // 如果订单完成，刷新余额
    if (p.status === 'finished') {
      showToast('行程已完成，费用已自动扣除')
      await refreshUserBalance()
    }
  }
}

// 处理页面可见性变化（移动端后台恢复或锁屏唤醒）
const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible' && isMounted) {
    console.log('[App] 页面恢复可见，主动拉取最新订单状态')
    fetchDetail()
    // 确保 Socket 连接正常
    if (socket.disconnected) {
      socket.connect()
    }
  }
}

// 处理 Socket 重连
const onSocketConnect = () => {
  console.log('[Socket] 重连成功，重新订阅并拉取最新状态')
  socket.emit('order:subscribe', { orderId })
  if (isMounted) {
    fetchDetail()
  }
}

// 物品更新监听
const onItemsUpdated = (p) => {
  if (!isMounted) return
  if (String(p.orderId) === String(orderId)) {
    console.log('[Socket] 物品更新，刷新明细')
    fetchItems() // 专门刷新物品列表
  }
}

// 专门刷新物品的函数（复用 DriverItems 的逻辑）
const fetchItems = async () => {
  const resItems = await getOrderConsumedItems(orderId)
  if (!isMounted) return
  if (resItems?.code === 200) {
    consumedItems.value = resItems.data
  }
}

const onDriverLocation = (p) => {
  if (!isMounted) return
  if (String(p.orderId) === String(orderId)) {
    const lng = Number(p.lng)
    const lat = Number(p.lat)

    if (isNaN(lng) || isNaN(lat)) return

    driverLng.value = lng
    driverLat.value = lat

    // 更新司机小车图标
    if (mapInstance && window.AMap) {
      updateDriverMarker()
    }

    calcEtaFromDriver(lng, lat)
  }
}

const onSimulatePath = (data) => {
  if (!isMounted) return
  if (
    String(data.orderId) === String(orderId) &&
    data.path &&
    Array.isArray(data.path)
  ) {
    if (!mapInstance || !window.AMap || data.path.length === 0) return

    // 创建或更新司机标记（使用出租车图标）
    if (!driverMarker) {
      driverMarker = new window.AMap.Marker({
        map: mapInstance,
        icon: new window.AMap.Icon({
          size: new window.AMap.Size(40, 40),
          image: '/carIcon/taxi-1.png',
          imageSize: new window.AMap.Size(40, 40)
        }),
        offset: new window.AMap.Pixel(-20, -20),
        zIndex: 200
      })
    }

    // 将路径点转换为高德地图坐标对象
    const pathForMoveAlong = data.path
      .map((point) => {
        const lng = Number(point.lng)
        const lat = Number(point.lat)
        if (!isNaN(lng) && !isNaN(lat)) {
          return new window.AMap.LngLat(lng, lat)
        }
        return null
      })
      .filter((point) => point !== null)

    if (pathForMoveAlong.length === 0) return

    // 瞬间定位到路径起点
    const startPoint = pathForMoveAlong[0]
    driverMarker.setPosition(startPoint)
    mapInstance.setCenter(startPoint)

    // 使用moveAlong实现平滑移动
    const speed = data.speed || 1000 // 默认1000km/h

    try {
      // 检查moveAlong方法是否存在
      if (typeof driverMarker.moveAlong === 'function') {
        driverMarker.moveAlong(pathForMoveAlong, {
          speed: speed,
          circlable: false,
          autoRotation: true // 自动旋转角度
        })

        // 监听移动过程中的位置更新
        driverMarker.on('moving', (event) => {
          if (event && event.passedPath && event.passedPath.length > 0) {
            const currentPos = event.passedPath[event.passedPath.length - 1]
            if (currentPos) {
              driverLng.value = currentPos.getLng()
              driverLat.value = currentPos.getLat()
              calcEtaFromDriver(currentPos.getLng(), currentPos.getLat())
            }
          }
        })

        // 监听移动完成事件
        driverMarker.on('movealong', () => {
          showToast('司机已到达目的地附近')
        })
      } else {
        // 降级处理：使用定时器模拟移动
        simulateMovementWithTimerForPassenger(pathForMoveAlong)
      }
    } catch {
      // 降级处理
      simulateMovementWithTimerForPassenger(pathForMoveAlong)
    }
  }
}

onMounted(async () => {
  isMounted = true
  await fetchDetail()
  socket.emit('order:subscribe', { orderId })

  // 监听订单状态变化
  socket.on('order:status', onOrderStatus)
  // 监听物品更新
  socket.on('order:items_updated', onItemsUpdated)
  socket.on('driver:location', onDriverLocation)
  socket.on('driver:simulate:path', onSimulatePath)

  // 处理移动端锁屏、切后台等重连或可见性恢复
  socket.on('connect', onSocketConnect)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  isMounted = false
  // 移除所有 Socket 监听器，防止组件卸载后仍然执行逻辑
  socket.off('order:status', onOrderStatus)
  socket.off('order:items_updated', onItemsUpdated)
  socket.off('driver:location', onDriverLocation)
  socket.off('driver:simulate:path', onSimulatePath)
  socket.off('connect', onSocketConnect)

  document.removeEventListener('visibilitychange', handleVisibilityChange)

  // 清理地图资源
  if (mapInstance) {
    mapInstance.destroy()
  }
})

// 乘客端降级方案：使用定时器模拟移动
const simulateMovementWithTimerForPassenger = (pathPoints) => {
  if (!pathPoints || pathPoints.length === 0) return

  let currentIndex = 0
  const totalSteps = pathPoints.length
  const stepInterval = 100 // 每100ms移动一步，实现平滑效果

  const moveStep = () => {
    if (currentIndex >= totalSteps) {
      // 移动完成
      showToast('司机已到达目的地附近')
      return
    }

    const currentPoint = pathPoints[currentIndex]

    // 更新司机位置
    if (driverMarker && currentPoint) {
      driverMarker.setPosition(currentPoint)
      if (mapInstance) {
        mapInstance.setCenter(currentPoint)
      }

      // 更新位置信息
      if (currentPoint.getLng && currentPoint.getLat) {
        driverLng.value = currentPoint.getLng()
        driverLat.value = currentPoint.getLat()
        calcEtaFromDriver(currentPoint.getLng(), currentPoint.getLat())
      }
    }

    currentIndex++

    // 继续移动
    setTimeout(moveStep, stepInterval)
  }

  // 开始移动
  moveStep()
}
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
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  font-size: 20px;
}

.page-title {
  flex: 1;
  text-align: center;
  font-weight: 600;
  font-size: 16px;
  margin-right: 36px; /* 平衡左侧按钮 */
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

.driver-avatar img {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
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
  color: #333;
}

.fee-detail {
  margin-bottom: 10px;
}

.fee-item {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: #666;
  margin-top: 8px;
}

.payment-tip {
  margin-top: 12px;
  padding: 8px;
  background: #f0f9eb;
  color: #67c23a;
  font-size: 12px;
  border-radius: 4px;
  text-align: center;
}

.driver-rating {
  font-size: 12px;
  color: #666;
  display: flex;
  align-items: center;
  gap: 2px;
  background: #fff;
  padding: 1px 4px;
  border-radius: 4px;
  margin-left: 10px;
}

.rating-display {
  margin-top: 10px;
}

.rating-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-size: 14px;
  color: #333;
}

.rating-comment {
  font-size: 13px;
  color: #666;
  background: #f9fafc;
  padding: 10px;
  border-radius: 8px;
  line-height: 1.5;
}

.rating-popup {
  width: 90%;
}

.rating-dialog-wrapper {
  background: #fff;
}

.rating-header-bar {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 15px;
  position: relative;
  border-bottom: 1px solid #f5f5f5;
}

.rating-header-bar .title {
  font-size: 16px;
  font-weight: bold;
}

.rating-header-bar .close-icon {
  position: absolute;
  right: 15px;
  font-size: 20px;
  color: #999;
  cursor: pointer;
}

.rating-dialog-content {
  padding: 20px 15px;
}

.rating-stars {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  margin-bottom: 20px;
}

.rating-text {
  font-size: 14px;
  color: #ff976a;
  font-weight: 500;
}

.rating-input {
  background: #f7f8fa;
  border-radius: 8px;
  padding: 10px;
}

.dialog-footer {
  display: flex;
  gap: 15px;
  padding: 15px 20px 20px;
}

.footer-btn {
  flex: 1;
  border-radius: 25px;
  height: 44px;
}

.footer-btn.confirm {
  box-shadow: 0 4px 12px rgba(0, 181, 120, 0.2);
}

.action-area {
  margin-top: auto;
}
</style>
