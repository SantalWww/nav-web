<script setup>
import BaseHeader from '@/components/BaseHeader.vue'
import MapContainer from '@/components/MapContainer.vue'
import OrderStatusTag from '@/components/OrderStatusTag.vue'
import { useRoute } from 'vue-router'
import { ref } from 'vue'

const route = useRoute()
// 获取订单ID
const orderId = route.params.id

// 模拟订单详情
const orderDetail = ref({
  id: orderId,
  start: '天安门',
  end: '王府井',
  status: 'accepted',
  fee: 15,
  driver: {
    name: '王师傅',
    car: '京A12345',
    phone: '13800138000'
  },
  driverLocation: { lng: 116.404, lat: 39.915 } // 司机实时位置
})

// 取消订单（仅待接单状态可用）
const cancelOrder = () => {
  if (orderDetail.value.status !== 'pending') {
    vanToast('仅待接单订单可取消！')
    return
  }
  orderDetail.value.status = 'cancelled'
  vanToast('订单已取消！')
}

import { Toast as vanToast } from 'vant'
</script>

<template>
  <div class="page-container">
    <BaseHeader title="订单详情" />

    <!-- 地图区域 -->
    <div class="map-wrapper">
      <MapContainer
        :centerLng="116.414"
        :centerLat="39.925"
        :showLocation="false"
      />
    </div>
    <!-- 订单信息 -->
    <div style="padding: 16px; background-color: #fff;">
      <van-cell-group>
        <van-cell title="订单状态">
          <OrderStatusTag :status="orderDetail.status" />
        </van-cell>
        <van-cell title="起点" :value="orderDetail.start" />
        <van-cell title="终点" :value="orderDetail.end" />
        <van-cell title="预估费用" :value="`${orderDetail.fee}元`" />
        <!-- 司机信息（已接单状态显示） -->
        <van-cell v-if="orderDetail.status === 'accepted'" title="司机信息">
          <div>
            <p>{{ orderDetail.driver.name }} {{ orderDetail.driver.car }}</p>
            <p style="font-size: 12px; color: #999; margin-top: 4px;">{{ orderDetail.driver.phone }}</p>
          </div>
        </van-cell>
      </van-cell-group>
    </div>
    <!-- 操作按钮 -->
    <div class="btn-group" v-if="orderDetail.status === 'pending'">
      <van-button type="danger" size="large" block @click="cancelOrder">
        取消订单
      </van-button>
    </div>
    <div class="btn-group" v-if="orderDetail.status === 'accepted'">
      <van-button type="primary" size="large" block>
        联系司机
      </van-button>
    </div>
  </div>
</template>

<style scoped>
.van-cell-group {
  margin: 0;
}

.btn-group {
  padding: 20px 16px;
  background-color: #fff;
}
</style>
