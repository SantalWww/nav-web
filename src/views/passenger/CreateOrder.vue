<!-- src/views/passenger/CreateOrder.vue -->
<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { showToast, showLoadingToast, closeToast } from 'vant'
import BaseHeader from '@/components/BaseHeader.vue'
import MapContainer from '@/components/MapContainer.vue'
import { useUserStore } from '@/stores/modules/user'
// 导入真实API请求函数
import { createOrder } from '@/api/order'
import { geocode, getUserLocation } from '@/api/map'

// 1. 基础实例初始化
const router = useRouter()
const userStore = useUserStore()
const loading = ref(false) // 全局加载状态

// 2. 订单表单数据（从真实定位/用户信息初始化）
const orderForm = ref({
  userId: userStore.userInfo.id, // 从Pinia获取真实用户ID
  role: userStore.userInfo.role, // 乘客角色
  start: '', // 真实定位地址
  startLng: '', // 真实定位经度
  startLat: '', // 真实定位纬度
  end: '', // 用户输入的终点地址
  endLng: '', // 终点经度（接口返回）
  endLat: '', // 终点纬度（接口返回）
  fee: 0 // 真实接口计算的费用
})

// 3. 地图相关实例
const markers = ref({
  start: null,
  end: null
})
let mapInstance = null
const mapContainerRef = ref(null) // 地图组件引用

const syncSelectedOrigin = () => {
  const selectedOrigin = sessionStorage.getItem('selected_origin')
  if (!selectedOrigin) return false
  try {
    const data = JSON.parse(selectedOrigin)
    if (!data?.location) return false
    const [lng, lat] = data.location.split(',').map(Number)
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false
    orderForm.value.start = data.name || data.address || '我的位置'
    orderForm.value.startLng = lng
    orderForm.value.startLat = lat
    return true
  } catch {
    return false
  }
}

// 4. 初始化：获取用户真实定位（对接高德定位/后端接口）
const initUserLocation = async () => {
  try {
    showLoadingToast({ message: '获取定位中...', duration: 0 })
    // 方式1：优先使用前端高德定位（GPS/IP）
    if (mapInstance) {
      showLoadingToast({ message: 'GPS定位中...', duration: 0 })
      mapInstance.plugin('AMap.Geolocation', () => {
        const geolocation = new window.AMap.Geolocation({
          enableHighAccuracy: true,
          timeout: 10000
        })
        geolocation.getCurrentPosition((status, result) => {
          closeToast()
          if (status === 'complete') {
            orderForm.value.start = result.formattedAddress
            orderForm.value.startLng = result.position.lng
            orderForm.value.startLat = result.position.lat
            createStartMarker()
            // 如果已有终点，重新计算费用和规划路线
            if (orderForm.value.end) {
              handleCalcFee()
            }
          } else {
            showToast('GPS定位失败，尝试获取城市定位')
            // 降级：获取城市级别定位
            mapInstance.getCity((status, result) => {
              if (status === 'complete') {
                orderForm.value.start =
                  result.city || result.province || '北京市'
                // 城市定位没有精确坐标，只能给个大概或不给
                // 这里暂时保持空或默认北京
                if (!orderForm.value.startLng) {
                  orderForm.value.startLng = 116.404
                  orderForm.value.startLat = 39.915
                  orderForm.value.start = '北京市(默认定位)'
                  createStartMarker()
                }
              }
            })
          }
        })
      })
      return
    }

    // 方式2：备用后端接口（如果地图未加载）
    // ...
    const res = await getUserLocation(userStore.userInfo.id)
    if (res.code === 200) {
      orderForm.value.start = res.data.address
      orderForm.value.startLng = res.data.lng
      orderForm.value.startLat = res.data.lat
      createStartMarker()
      // 如果已有终点，重新计算费用和规划路线
      if (orderForm.value.end) {
        handleCalcFee()
      }
      closeToast()
      return
    }

    if (mapInstance) {
      mapInstance.getCity((status, result) => {
        if (status === 'complete') {
          orderForm.value.start = result.city + result.district + result.address
          orderForm.value.startLng = result.lng
          orderForm.value.startLat = result.lat
          createStartMarker()
          // 如果已有终点，重新计算费用和规划路线
          if (orderForm.value.end) {
            handleCalcFee()
          }
        } else {
          throw new Error('定位失败，请检查网络')
        }
      })
    }
    closeToast()
  } catch (err) {
    closeToast()
    showToast(err.message || '定位初始化失败')
    // 定位失败时使用默认值兜底
    orderForm.value.start = '我的位置'
    orderForm.value.startLng = 116.404
    orderForm.value.startLat = 39.915
    createStartMarker()
    // 如果已有终点，重新计算费用和规划路线
    if (orderForm.value.end) {
      handleCalcFee()
    }
  }
}

// 5. 创建起点标记（真实定位版）
const createStartMarker = () => {
  if (!mapInstance || !orderForm.value.startLng) return
  // 移除旧起点标记
  if (markers.value.start) {
    mapInstance.remove(markers.value.start)
  }
  // 创建新起点标记
  markers.value.start = new window.AMap.Marker({
    position: [orderForm.value.startLng, orderForm.value.startLat],
    map: mapInstance,
    title: orderForm.value.start,
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(30, 30),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png',
      imageSize: new window.AMap.Size(30, 30)
    }),
    offset: new window.AMap.Pixel(-15, -30) // 底部中心对齐
  })
  // 绑定点击事件
  markers.value.start.on('click', () => {
    showToast(`当前位置：${orderForm.value.start}`)
  })
  // 地图居中到起点
  mapInstance.setCenter([orderForm.value.startLng, orderForm.value.startLat])
}

// 7. 输入终点后计算费用
const handleCalcFee = async () => {
  if (!orderForm.value.end.trim() || !orderForm.value.startLng) return

  // 1. 地址转经纬度 (如果已经有经纬度了，说明是选中的建议，直接跳过解析)
  if (!orderForm.value.endLng) {
    const res = await geocode(orderForm.value.end)
    if (res.code !== 200) return

    const lngLat = res.data
    orderForm.value.endLng = lngLat.lng
    orderForm.value.endLat = lngLat.lat
  }

  // 2. 规划路线并计算费用（统一调用 drawRoute，减少重复 search）
  if (mapContainerRef.value) {
    mapContainerRef.value.drawRoute(
      orderForm.value.startLng,
      orderForm.value.startLat,
      orderForm.value.endLng,
      orderForm.value.endLat,
      (route) => {
        // 直接从路线结果获取距离并计算费用
        const distanceInKm = route.distance / 1000
        orderForm.value.fee = Number((distanceInKm * 2).toFixed(2))
      }
    )
  }

  // 3. 更新终点标记
  if (mapInstance) {
    if (markers.value.end) mapInstance.remove(markers.value.end)
    markers.value.end = new window.AMap.Marker({
      position: [orderForm.value.endLng, orderForm.value.endLat],
      map: mapInstance,
      icon: new window.AMap.Icon({
        size: new window.AMap.Size(30, 30),
        image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png',
        imageSize: new window.AMap.Size(30, 30)
      }),
      offset: new window.AMap.Pixel(-15, -30) // 底部中心对齐
    })
    mapInstance.setCenter([orderForm.value.endLng, orderForm.value.endLat])
  }
}

// 7.1 跳转到搜索目的地页面
const goToSearch = () => {
  if (orderForm.value.startLng && orderForm.value.startLat) {
    const locStr = `${orderForm.value.startLng},${orderForm.value.startLat}`
    sessionStorage.setItem('current_origin', locStr)
  }
  router.push('/passenger/search-destination')
}

const goToSearchOrigin = () => {
  if (orderForm.value.startLng && orderForm.value.startLat) {
    const locStr = `${orderForm.value.startLng},${orderForm.value.startLat}`
    sessionStorage.setItem('current_origin', locStr)
  }
  router.push('/passenger/search-origin')
}

// 8. 提交订单（调用真实创建订单接口）
const handleSubmitOrder = async () => {
  // 前置校验
  if (!orderForm.value.end) {
    showToast('请输入目的地')
    return
  }
  if (!orderForm.value.endLng || !orderForm.value.endLat) {
    showToast('请先计算预估费用')
    return
  }
  if (orderForm.value.fee <= 0) {
    showToast('费用计算异常，请重新输入目的地')
    return
  }
  if (!userStore.isLogin) {
    showToast('请先登录')
    router.push('/login')
    return
  }

  try {
    loading.value = true
    showLoadingToast({ message: '创建订单中...', duration: 0 })
    // 构造真实订单参数
    const orderData = {
      userId: userStore.userInfo.id, // 重新获取，防止初始化为空
      role: orderForm.value.role || 'passenger',
      start: orderForm.value.start || '我的位置', // 防止为空
      startLng: orderForm.value.startLng,
      startLat: orderForm.value.startLat,
      end: orderForm.value.end,
      endLng: orderForm.value.endLng,
      endLat: orderForm.value.endLat,
      fee: orderForm.value.fee
    }

    // 开发调试日志
    console.log('[Submit Order] Data:', orderData)

    if (!orderData.userId) {
      showToast('用户信息获取失败，请重新登录')
      router.push('/login')
      return
    }

    // 调用真实创建订单接口
    const res = await createOrder(orderData)
    if (res.code !== 200) {
      throw new Error(res.msg || '订单创建失败')
    }
    closeToast()
    showToast('订单创建成功！')
    // 跳转到订单详情页（携带真实订单ID）
    router.push(`/passenger/order/detail/${res.data.id}`)
  } catch (err) {
    closeToast()
    showToast(err.message || '订单创建失败，请重试')
  } finally {
    loading.value = false
  }
}

// 9. 地图加载完成回调
const handleMapLoaded = (map) => {
  mapInstance = map
  if (orderForm.value.startLng && orderForm.value.startLat) {
    createStartMarker()
    if (orderForm.value.end) {
      handleCalcFee()
    }
    return
  }
  initUserLocation()
}

// 10. 处理地图点击事件（选终点）
const handleMapClick = (e) => {
  if (!orderForm.value.startLng) {
    showToast('请先等待定位完成')
    return
  }
  orderForm.value.end = e.address || '地图选点'
  orderForm.value.endLng = e.lng
  orderForm.value.endLat = e.lat

  // 统一调用 drawRoute，一次请求完成“画线+算费”
  if (mapContainerRef.value) {
    mapContainerRef.value.drawRoute(
      orderForm.value.startLng,
      orderForm.value.startLat,
      e.lng,
      e.lat,
      (route) => {
        const distanceInKm = route.distance / 1000
        orderForm.value.fee = Number((distanceInKm * 2).toFixed(2))
      }
    )
  }

  // 更新终点标记
  if (mapInstance) {
    if (markers.value.end) mapInstance.remove(markers.value.end)
    markers.value.end = new window.AMap.Marker({
      position: [e.lng, e.lat],
      map: mapInstance,
      icon: new window.AMap.Icon({
        size: new window.AMap.Size(30, 30),
        image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png',
        imageSize: new window.AMap.Size(30, 30)
      }),
      offset: new window.AMap.Pixel(-15, -30) // 底部中心对齐
    })
  }
}

// 11. 页面挂载时校验登录状态
onMounted(() => {
  if (!userStore.isLogin) {
    showToast('请先登录')
    router.push('/login')
    return
  }

  syncSelectedOrigin()

  // 检查是否有从搜索页返回的数据
  const selectedDestination = sessionStorage.getItem('selected_destination')
  if (selectedDestination) {
    const data = JSON.parse(selectedDestination)
    orderForm.value.end = data.name
    if (data.location) {
      const [lng, lat] = data.location.split(',').map(Number)
      orderForm.value.endLng = lng
      orderForm.value.endLat = lat
    }
    // 使用完立即清除，防止页面刷新再次触发
    sessionStorage.removeItem('selected_destination')

    // 延迟一会执行，确保地图组件已就绪
    setTimeout(() => {
      handleCalcFee()
    }, 500)
  }
})
</script>

<template>
  <div class="page-container">
    <!-- 通用头部 -->
    <BaseHeader title="创建订单" />

    <!-- 地图区域 -->
    <div class="map-wrapper">
      <MapContainer
        ref="mapContainerRef"
        :centerLng="orderForm.startLng || 116.404"
        :centerLat="orderForm.startLat || 39.915"
        @mapLoaded="handleMapLoaded"
        @mapClick="handleMapClick"
      />
    </div>

    <!-- 表单区域 -->
    <div class="form-area">
      <van-cell-group inset>
        <!-- 起点（真实定位） -->
        <van-cell
          title="起点"
          :value="orderForm.start || '我的位置'"
          is-link
          @click="goToSearchOrigin"
        />
        <!-- 终点输入（点击跳转） -->
        <van-cell
          title="终点"
          :value="orderForm.end || '设置目的地'"
          is-link
          @click="goToSearch"
          :value-class="orderForm.end ? 'address-value' : 'placeholder-value'"
        />
        <!-- 预估费用 -->
        <van-cell
          title="预估费用"
          :value="orderForm.fee > 0 ? `${orderForm.fee}元` : ''"
        />
      </van-cell-group>
    </div>

    <!-- 提交按钮 -->
    <div class="btn-area">
      <van-button
        type="primary"
        size="large"
        block
        @click="handleSubmitOrder"
        :disabled="loading || !orderForm.end || orderForm.fee <= 0"
        :loading="loading"
      >
        确认下单
      </van-button>
    </div>
  </div>
</template>

<style scoped>
/* 基础布局样式 */
.page-container {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #f5f5f5;
}

/* 地图区域占满剩余高度 */
.map-wrapper {
  flex: 1;
  width: 100%;
  height: 0; /* 配合flex:1强制占满 */
}

/* 表单区域样式 */
.form-area {
  padding: 16px 0;
  background-color: transparent;
  position: relative;
  z-index: 100;
}

.address-value {
  color: #323233 !important;
  font-weight: 500;
}

.placeholder-value {
  color: #969799 !important;
}

/* 按钮区域样式 */
.btn-area {
  padding: 10px 16px 20px;
  background-color: #fff;
}

.van-cell-group {
  margin: 0;
}
</style>
