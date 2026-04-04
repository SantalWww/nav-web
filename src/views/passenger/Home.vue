<!-- src/views/passenger/Home.vue -->
<script setup>
// 1. 引入通用组件
import MapContainer from '@/components/MapContainer.vue'
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const originText = ref('我的位置')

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
        <h2>👋 你好，要去哪里？</h2>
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
        <div class="tab-item">
          <div class="icon-box orange">
            <van-icon name="star-o" />
          </div>
          <span>收藏</span>
        </div>
        <div class="tab-item">
          <div class="icon-box purple">
            <van-icon name="service-o" />
          </div>
          <span>客服</span>
        </div>
        <div class="tab-item" @click="router.push('/passenger/settings')">
          <div class="icon-box green">
            <van-icon name="setting-o" />
          </div>
          <span>设置</span>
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
  height: 35%;
  background: #fff;
  border-radius: 20px 20px 0 0;
  padding: 25px 20px;
  box-shadow: 0 -5px 20px rgba(0,0,0,0.05);
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.header h2 {
  margin: 0;
  font-size: 22px;
  color: #333;
}

.address-input {
  background: #f7f8fa;
  padding: 15px;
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
  box-shadow: 0 4px 12px rgba(0,0,0,0.08);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.dot.green { background: #00b578; }
.dot.red { background: #ff5252; }

.text {
  font-size: 16px;
  color: #333;
  font-weight: 500;
}
.text.placeholder {
  color: #999;
}

.bottom-tabs {
  display: flex;
  justify-content: space-between;
  margin-top: 10px;
}

.tab-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #666;
  cursor: pointer;
}

.icon-box {
  width: 45px;
  height: 45px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  transition: transform 0.1s;
}
.tab-item:active .icon-box {
  transform: scale(0.9);
}

.icon-box.blue { background: #e8f3ff; color: #1989fa; }
.icon-box.orange { background: #fff7e6; color: #ff976a; }
.icon-box.purple { background: #f2f0ff; color: #722ed1; }
.icon-box.green { background: #e6fffa; color: #00b578; }
</style>
