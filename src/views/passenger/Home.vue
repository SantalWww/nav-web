<!-- src/views/passenger/Home.vue -->
<script setup>
// 1. 引入通用组件
import BaseHeader from '@/components/BaseHeader.vue'
import MapContainer from '@/components/MapContainer.vue'
import { useRouter } from 'vue-router'

const router = useRouter()

// 跳转到创建订单页
const toCreateOrder = () => {
  router.push('/passenger/order/create')
}

// 接收地图加载完成的回调（可选，用于扩展功能）
const handleMapLoaded = (mapInstance) => {
  console.log('地图加载完成，实例：', mapInstance)
  // 可在这里添加标记、路线等扩展功能
}

// 接收定位结果（可选）
const handleLocationChange = (position) => {
  console.log('当前定位：', position)
}
</script>

<template>
  <!-- 页面容器：flex垂直布局，占满全屏 -->
  <div class="page-container">
    <!-- 通用头部 -->
    <BaseHeader title="乘客打车" />

    <!-- 地图容器：flex:1 占满剩余高度（关键！否则地图无高度） -->
    <div class="map-wrapper">
      <MapContainer
        @mapLoaded="handleMapLoaded"
        @locationChange="handleLocationChange"
      />
    </div>

    <!-- 底部操作按钮 -->
    <div class="btn-group">
      <van-button type="primary" size="large" block @click="toCreateOrder">
        去打车
      </van-button>
    </div>
  </div>
</template>

<style scoped>
/* 核心样式：保证页面和地图容器有宽高 */
.page-container {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
}

/* 地图区域：flex:1 占满除头部和按钮外的所有空间 */
.map-wrapper {
  flex: 1;
  width: 100%;
  height: 0; /* 配合flex:1，强制占满剩余高度 */
}

.btn-group {
  padding: 20px 16px;
  background-color: #fff;
}
</style>