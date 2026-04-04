<!-- src/components/MapContainer.vue -->
<script setup>
import { ref, onMounted, watch } from 'vue'

// 接收父组件传参：中心点经纬度、是否显示定位按钮
const props = defineProps({
  centerLng: { type: Number, default: 116.404 }, // 默认北京经度
  centerLat: { type: Number, default: 39.915 }, // 默认北京纬度
  showLocation: { type: Boolean, default: true } // 是否显示定位按钮
})

// 向父组件传递事件：地图加载完成、定位结果、地图点击
const emit = defineEmits(['mapLoaded', 'locationChange', 'mapClick'])

const mapRef = ref(null) // 地图容器DOM引用
let map = null // 高德地图实例
let geocoder = null // 地理编码实例

// 初始化地图核心方法
const initMap = () => {
  // 校验SDK是否加载成功
  if (!window.AMap) {
    alert('高德地图SDK加载失败，请检查Key是否正确！')
    return
  }

  // 初始化高德地图
  map = new window.AMap.Map(mapRef.value, {
    viewMode: '3D', // 开启 3D 模式，支持 pitch 和 rotation
    pitch: 0, // 初始视角倾斜度
    zoom: 15, // 地图缩放级别（1-20，数字越大越清晰）
    center: [props.centerLng, props.centerLat], // 地图中心点
    resizeEnable: true, // 窗口大小变化时自动调整地图
    mapStyle: 'amap://styles/normal' // 普通地图样式（也可换卫星图等）
  })

  // 绑定地图点击事件
  map.on('click', (e) => {
    const { lng, lat } = e.lnglat
    // 逆地理编码：经纬度 -> 地址
    if (!geocoder) {
      window.AMap.plugin('AMap.Geocoder', () => {
        geocoder = new window.AMap.Geocoder()
        getAddress(lng, lat)
      })
    } else {
      getAddress(lng, lat)
    }
  })

  // 通知父组件：地图加载完成，传递地图实例
  emit('mapLoaded', map)

  // 如果开启定位，添加定位控件并获取当前位置
  if (props.showLocation) {
    window.AMap.plugin('AMap.Geolocation', () => {
      const geolocation = new window.AMap.Geolocation({
        enableHighAccuracy: true, // 高精度定位
        timeout: 10000, // 定位超时时间
        buttonPosition: 'RB' // 定位按钮位置（右下角）
      })
      map.addControl(geolocation) // 将定位按钮添加到地图上

      // 定位成功/失败回调
      geolocation.getCurrentPosition((status, result) => {
        if (status === 'complete') {
          // 定位成功：将地图中心移到当前位置
          const { lng, lat } = result.position
          map.setCenter([lng, lat])
          // 通知父组件定位结果
          emit('locationChange', result.position)
        } else {
          // 定位失败不强制弹窗，仅做记录
          console.warn(`定位失败：${result.info}`)
        }
      })
    })
  }
}

// 逆地理编码辅助方法
const getAddress = (lng, lat) => {
  geocoder.getAddress([lng, lat], (status, result) => {
    if (status === 'complete' && result.regeocode) {
      const address = result.regeocode.formattedAddress
      // 传递点击的经纬度和解析出的地址
      emit('mapClick', { lng, lat, address })
    } else {
      console.error('逆地理编码失败')
      emit('mapClick', { lng, lat, address: '未知地点' })
    }
  })
}

// 监听父组件传递的中心点变化，更新地图中心
watch([() => props.centerLng, () => props.centerLat], ([lng, lat]) => {
  if (map) map.setCenter([lng, lat])
})

// 驾车路线规划实例
let driving = null

// 绘制路线方法（暴露给父组件）
const drawRoute = (startLng, startLat, endLng, endLat, callback) => {
  if (!map) return

  window.AMap.plugin('AMap.Driving', () => {
    // 如果已经存在实例，先清除之前的路线
    if (driving) {
      driving.clear()
    } else {
      // 初始化驾车路线规划插件
      driving = new window.AMap.Driving({
        map: map,
        hideMarkers: true,
        showTraffic: false, // 不显示路况
        autoFitView: true // 规划结束后自动调整地图视野
      })
    }

    // 根据起终点经纬度规划路线
    driving.search(
      new window.AMap.LngLat(startLng, startLat),
      new window.AMap.LngLat(endLng, endLat),
      (status, result) => {
        if (
          status === 'complete' &&
          result.routes &&
          result.routes.length > 0
        ) {
          // 规划成功
          if (callback) callback(result.routes[0])
        } else {
          console.error('路线规划失败：', result)
        }
      }
    )
  })
}

// 暴露方法给父组件
defineExpose({
  drawRoute
})

// DOM渲染完成后初始化地图（关键：确保容器已存在）
onMounted(() => {
  setTimeout(initMap, 100) // 延迟100ms，避免DOM未加载完成
})
</script>

<template>
  <!-- 地图容器：必须设置宽高，否则地图空白 -->
  <div ref="mapRef" class="map-container"></div>
</template>

<style scoped>
.map-container {
  width: 100%;
  height: 100%;
}

/* 隐藏高德地图logo和版权信息 */
:deep(.amap-logo),
:deep(.amap-m-logo) {
  display: none !important;
}
:deep(.amap-copyright),
:deep(.amap-m-copyright) {
  display: none !important;
  visibility: hidden !important;
}
</style>
