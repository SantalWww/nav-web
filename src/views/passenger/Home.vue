<!-- src/views/passenger/Home.vue -->
<script setup>
// 1. 引入通用组件
import MapContainer from '@/components/MapContainer.vue'
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const originText = ref('我的位置')
const weatherInfo = ref(null)
const isWeatherLoading = ref(true) // 是否正在加载天气

const weatherTips = {
  晴: [
    '阳光明媚，别忘了防晒哦☀️',
    '天气晴朗，适合外出走走',
    '今日阳光灿烂，心情也要美美的',
    '紫外线较强，记得遮阳防护',
    '天气不错，开启活力满满的一天'
  ],
  雨: [
    '下雨啦，出门记得带把伞☔',
    '路面湿滑，打车记得注意安全',
    '细雨蒙蒙，记得多加一件外套',
    '雨天出行，请预留充足的时间',
    '今日有雨，愿这份清凉带给你好心情'
  ],
  阴: [
    '今日多云转阴，光线较柔和',
    '阴天体感较凉，注意保暖哦',
    '天气阴沉，适合静静听首歌',
    '虽然没有阳光，也要保持微笑',
    '阴天出行，注意查看实时路况'
  ],
  雪: [
    '漫天飞雪，世界银装素裹❄️',
    '雪天路滑，打车是最好的选择',
    '气温骤降，一定要穿得厚厚实实',
    '雪景虽美，行走时请格外小心',
    '冬日寒冷，喝杯热茶暖暖身子吧'
  ],
  冷: [
    '气温较低，注意添衣保暖防感冒',
    '寒潮来袭，记得穿上羽绒服哦',
    '冷空气活动频繁，注意手脚防冻',
    '冬日严寒，愿这份关怀带给你温暖',
    '天冷路远，早点打车回家休息'
  ]
}

const currentTip = computed(() => {
  if (!weatherInfo.value) return '祝你今天行程愉快！'

  let key = '阴' // 默认提示
  const weather = weatherInfo.value.weather || ''
  const temp = parseInt(weatherInfo.value.temperature) || 20

  if (weather.includes('雨')) key = '雨'
  else if (weather.includes('晴')) key = '晴'
  else if (weather.includes('雪')) key = '雪'
  else if (temp < 10) key = '冷'
  else if (weather.includes('阴') || weather.includes('云')) key = '阴'

  const tips = weatherTips[key] || weatherTips['阴']
  // 根据小时数随机选一句，保证一段时间内相对固定
  const index = new Date().getHours() % tips.length
  return tips[index]
})

// 获取天气信息
const fetchWeather = (cityIdentifier) => {
  if (!window.AMap || !cityIdentifier) return

  isWeatherLoading.value = true

  // 5秒超时逻辑
  const weatherTimeout = setTimeout(() => {
    if (!weatherInfo.value) {
      console.log('获取天气超时，隐藏模块')
      isWeatherLoading.value = false
    }
  }, 5000)

  window.AMap.plugin('AMap.Weather', () => {
    const weather = new window.AMap.Weather()
    weather.getLive(cityIdentifier, (err, data) => {
      clearTimeout(weatherTimeout)
      if (!err && data && data.info === 'OK' && data.weather) {
        weatherInfo.value = data
        isWeatherLoading.value = false
      } else {
        console.warn(`位置 [${cityIdentifier}] 天气数据不全:`, data)
        // 如果 adcode 失败，不立即停止 loading，由 handleLocationChange 的 cityName 重试
      }
    })
  })
}

const syncSelectedOrigin = () => {
  const selectedOrigin = sessionStorage.getItem('selected_origin')
  if (selectedOrigin) {
    try {
      const data = JSON.parse(selectedOrigin)
      originText.value = data?.name || '我的位置'
    } catch {
      originText.value = '我的位置'
    }
  } else {
    originText.value = '我的位置'
  }
}

// 跳转到创建订单页
const toCreateOrder = () => {
  router.push('/passenger/order/create')
}

const goToSearchOrigin = () => {
  router.push('/passenger/search-origin')
}

// 接收地图加载完成的回调（可选，用于扩展功能）
const handleMapLoaded = (mapInstance) => {
  console.log('地图加载完成，实例：', mapInstance)
  // 可在这里添加标记、路线等扩展功能
}

// 接收定位结果（可选）
const handleLocationChange = (position) => {
  console.log('当前定位：', position)
  if (position?.lng != null && position?.lat != null) {
    sessionStorage.setItem('current_origin', `${position.lng},${position.lat}`)

    // 定位成功后，尝试通过经纬度获取城市信息并更新天气
    if (window.AMap) {
      window.AMap.plugin('AMap.Geocoder', () => {
        const geocoder = new window.AMap.Geocoder()
        geocoder.getAddress([position.lng, position.lat], (status, result) => {
          if (status === 'complete' && result.regeocode) {
            const component = result.regeocode.addressComponent
            const cityName = component.city || component.province || '北京市'
            const adcode = component.adcode

            fetchWeather(adcode)

            setTimeout(() => {
              if (!weatherInfo.value && isWeatherLoading.value) {
                console.log('尝试使用城市名获取天气:', cityName)
                fetchWeather(cityName)
              }
            }, 2000)
          }
        })
      })
    }
  }
}

onMounted(() => {
  syncSelectedOrigin()
})
</script>

<template>
  <div class="page-container">
    <div class="map-bg">
      <MapContainer
        @mapLoaded="handleMapLoaded"
        @locationChange="handleLocationChange"
      />
    </div>

    <div class="home-card">
      <div class="header">
        <div class="user-info">
          <h2>👋 你好，要去哪里？</h2>
          <div class="weather-box" v-if="weatherInfo">
            <span class="city">{{ weatherInfo.city }}</span>
            <span class="weather">{{ weatherInfo.weather }}</span>
            <span class="temp">{{ weatherInfo.temperature }}℃</span>
          </div>
          <div class="weather-box loading" v-else-if="isWeatherLoading">
            <van-loading size="12px">获取天气中...</van-loading>
          </div>
        </div>
        <div
          class="tips-bar"
          :class="weatherInfo ? 'has-weather' : ''"
          v-if="weatherInfo || isWeatherLoading"
        >
          <van-icon name="volume-o" />
          <div class="tips-content">{{ currentTip }}</div>
        </div>
      </div>

      <div class="address-input" @click="goToSearchOrigin">
        <div class="dot green"></div>
        <div class="text">{{ originText }}</div>
      </div>
      <div class="address-input destination" @click="toCreateOrder">
        <div class="dot red"></div>
        <div class="text placeholder">输入目的地...</div>
      </div>

      <!-- 底部功能栏 (自定义样式，与司机端一致) -->
      <div class="bottom-tabs">
        <div class="tab-item" @click="router.push('/passenger/home')">
          <div class="icon-box blue">
            <van-icon name="wap-home-o" />
          </div>
          <span>首页</span>
        </div>
        <div
          class="tab-item"
          @click="router.push('/passenger/order/list?favorites=1')"
        >
          <div class="icon-box orange">
            <van-icon name="star-o" />
          </div>
          <span>我的收藏</span>
        </div>
        <div class="tab-item">
          <div class="icon-box purple">
            <van-icon name="service-o" />
          </div>
          <span>客服</span>
        </div>
        <div class="tab-item" @click="router.push('/passenger/user-center')">
          <div class="icon-box green">
            <van-icon name="user-o" />
          </div>
          <span>个人中心</span>
        </div>
      </div>
    </div>
  </div>
</template>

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
  height: 70%;
}

.home-card {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: auto;
  min-height: 220px;
  background: #fff;
  border-radius: 20px 20px 0 0;
  padding: 20px;
  box-shadow: 0 -5px 20px rgba(0, 0, 0, 0.05);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.header {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.user-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header h2 {
  margin: 0;
  font-size: 18px;
  color: #333;
}

.weather-box {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #666;
  background: #f0f7ff;
  padding: 3px 8px;
  border-radius: 20px;
}

.weather-box.loading {
  background: transparent;
  color: #999;
}

.weather-box .temp {
  color: #1989fa;
  font-weight: bold;
}

.tips-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #fffbe8;
  border-radius: 8px;
  color: #ed6a0c;
  font-size: 12px;
  line-height: 1.4;
}

.tips-bar.has-weather {
  background: #f0fdf4;
  color: #16a34a;
}

.tips-content {
  flex: 1;
}

.address-input {
  background: #f7f8fa;
  padding: 12px 15px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.address-input:active {
  background: #f0f2f5;
}

.address-input.destination {
  background: #fff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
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

.text {
  font-size: 15px;
  color: #333;
  font-weight: 500;
}
.text.placeholder {
  color: #999;
}

.bottom-tabs {
  display: flex;
  justify-content: space-between;
  margin-top: 5px;
}

.tab-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #666;
  cursor: pointer;
}

.icon-box {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  transition: transform 0.1s;
}
.tab-item:active .icon-box {
  transform: scale(0.9);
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
  background: #f2f0ff;
  color: #722ed1;
}
.icon-box.green {
  background: #e6fffa;
  color: #00b578;
}
</style>
