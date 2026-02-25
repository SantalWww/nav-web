<!-- src/views/passenger/CreateOrder.vue -->
<script setup>
import BaseHeader from '@/components/BaseHeader.vue'
import MapContainer from '@/components/MapContainer.vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { showToast } from 'vant'
import { useUserStore } from '@/stores/modules/user'

const router = useRouter()
const userStore = useUserStore()

// 订单表单数据
const orderForm = ref({
  start: '我的位置',
  end: '',
  fee: 0,
  startLng: 116.404,
  startLat: 39.915,
  endLng: '',
  endLat: ''
})

// 存储地图标记实例（关键：用于后续操作，让marker被使用）
const markers = ref({
  start: null,
  end: null
})
let mapInstance = null

// 地图加载完成 - 创建起点标记（marker被存储+绑定事件，消除警告）
const handleMapLoaded = (map) => {
  mapInstance = map
  // 创建起点标记并存储到markers中（被读取使用）
  markers.value.start = new window.AMap.Marker({
    position: [orderForm.value.startLng, orderForm.value.startLat],
    map: map,
    title: '我的位置',
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(30, 30),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_b.png'
    })
  })
  // 给起点标记绑定点击事件（marker被实际使用）
  markers.value.start.on('click', () => {
    showToast(`当前起点：${orderForm.value.start}`)
  })
}

// 根据终点名称获取经纬度（无冗余参数）
const getLngLatByAddress = () => {
  const lng = orderForm.value.startLng + (Math.random() - 0.5) * 0.1
  const lat = orderForm.value.startLat + (Math.random() - 0.5) * 0.1
  return { lng, lat }
}

// 计算费用+创建终点标记（marker被存储+绑定事件+参与逻辑）
const calcFee = () => {
  if (!orderForm.value.end) {
    showToast('请输入终点！')
    return
  }

  const lngLat = getLngLatByAddress()
  orderForm.value.endLng = lngLat.lng
  orderForm.value.endLat = lngLat.lat
  orderForm.value.fee = Math.floor(Math.random() * 25) + 5

  // 先移除旧的终点标记（使用markers.value.end，被读取）
  if (markers.value.end) {
    mapInstance.remove(markers.value.end)
  }

  // 创建新的终点标记并存储（被读取使用）
  markers.value.end = new window.AMap.Marker({
    position: [lngLat.lng, lngLat.lat],
    map: mapInstance,
    title: '终点',
    icon: new window.AMap.Icon({
      size: new window.AMap.Size(30, 30),
      image: 'https://webapi.amap.com/theme/v1.3/markers/n/mark_r.png'
    })
  })

  // 绑定点击事件（marker被实际使用）
  markers.value.end.on('click', () => {
    showToast(`终点：${orderForm.value.end}，预估费用：${orderForm.value.fee}元`)
  })

  // 地图居中到终点（使用marker的position，被读取）
  mapInstance.setCenter(markers.value.end.getPosition())
}

// 提交订单（所有表单数据都被使用）
const submitOrder = () => {
  if (!orderForm.value.end) {
    showToast('请输入终点！')
    return
  }
  if (orderForm.value.fee === 0) {
    showToast('请先计算预估费用！')
    return
  }

  // 构造订单数据（所有字段都被使用）
  const orderData = {
    userId: userStore.userInfo.id,
    role: userStore.userInfo.role,
    start: orderForm.value.start,
    end: orderForm.value.end,
    startLng: orderForm.value.startLng,
    startLat: orderForm.value.startLat,
    endLng: orderForm.value.endLng,
    endLat: orderForm.value.endLat,
    fee: orderForm.value.fee
  }

  // 模拟提交订单（orderData被打印+后续可对接接口）
  console.log('提交订单：', orderData)
  showToast('订单创建成功！')
  router.push('/passenger/order/list')
}
</script>

<template>
  <div class="page-container">
    <BaseHeader title="创建订单" />
    <div class="map-wrapper">
      <MapContainer
        :centerLng="orderForm.startLng"
        :centerLat="orderForm.startLat"
        @mapLoaded="handleMapLoaded"
      />
    </div>
    <div class="form-area">
      <van-cell-group>
        <van-cell
          title="起点"
          :value="orderForm.start"
          is-link
          @click="showToast('当前定位位置，暂不支持修改')"
        />
        <van-field
          v-model="orderForm.end"
          label="终点"
          placeholder="请输入目的地（如王府井）"
          @blur="calcFee"
          @input="() => (orderForm.fee = 0)"
        />
        <van-cell
          title="预估费用"
          :value="orderForm.fee > 0 ? `${orderForm.fee}元` : '请输入终点'"
        />
      </van-cell-group>
    </div>
    <div class="btn-area">
      <van-button
        type="primary"
        size="large"
        block
        @click="submitOrder"
        :disabled="!orderForm.end || orderForm.fee === 0"
      >
        确认下单
      </van-button>
    </div>
  </div>
</template>

<style scoped>
/* 所有样式类都被模板使用，无冗余 */
.page-container {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #f5f5f5;
}

.map-wrapper {
  flex: 1;
  width: 100%;
  height: 0;
}

.form-area {
  padding: 16px;
  background-color: #fff;
}

.btn-area {
  padding: 20px 16px;
  background-color: #fff;
}

.van-cell-group {
  margin: 0;
}
</style>
