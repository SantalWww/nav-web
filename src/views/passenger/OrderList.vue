<template>
  <div class="order-list-page">
    <van-nav-bar
      title="我的订单"
      fixed
      @click-left="handleBack"
    />
    <div class="order-list">
      <!-- 加载中 -->
      <van-loading v-if="loading" class="loading" />

      <!-- 空数据 -->
      <div class="empty" v-else-if="orderList.length === 0">
        <van-empty description="暂无订单数据" />
      </div>

      <!-- 订单列表 -->
      <van-cell-group v-else>
        <div
          class="order-item"
          v-for="item in orderList"
          :key="item.id"
          @click="goToDetail(item.id)"
        >
          <!-- 订单基本信息 -->
          <div class="order-header">
            <span class="order-id">订单ID：{{ item.id }}</span>
            <span
              class="order-status"
              :class="{
                pending: item.status === 'pending',
                accepted: item.status === 'accepted',
                finished: item.status === 'finished'
              }"
            >
              {{ statusText[item.status] }}
            </span>
          </div>

          <!-- 地址信息 -->
          <div class="order-address">
            <p><i class="van-icon-location-o"></i> 起点：{{ item.start }}</p>
            <p><i class="van-icon-location-o"></i> 终点：{{ item.end }}</p>
          </div>

          <!-- 费用和时间 -->
          <div class="order-footer">
            <span class="order-fee">¥{{ item.fee }}</span>
            <span class="order-time">{{ item.create_time }}</span>
          </div>

          <!-- 司机接单按钮（仅司机角色且订单待接单时显示） -->
          <van-button
            v-if="userRole === 'driver' && item.status === 'pending'"
            type="primary"
            size="small"
            class="accept-btn"
            @click.stop="handleAccept(item.id)"
          >
            立即接单
          </van-button>
        </div>
      </van-cell-group>
    </div>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useOrderStore } from '@/stores/order'

// 路由实例
const router = useRouter()
// 用户状态
const userStore = useUserStore()
// 订单状态
const orderStore = useOrderStore()

// 解构状态
const { userInfo, userRole } = userStore
const { orderList, loading } = orderStore

// 订单状态文本映射
const statusText = {
  pending: '待接单',
  accepted: '已接单',
  finished: '已完成'
}

// 页面加载时获取订单列表
onMounted(() => {
  if (userStore.isLogin) {
    orderStore.getOrderList(userRole, userInfo.id)
  } else {
    router.push('/login')
  }
})

// 返回上一页
const handleBack = () => {
  router.go(-1)
}

// 跳转到订单详情页
const goToDetail = (orderId) => {
  router.push(`/order/detail/${orderId}`)
}

// 司机接单
const handleAccept = async (orderId) => {
  const success = await orderStore.acceptOrder(orderId, userInfo.id)
  if (success) {
    // 重新获取订单列表
    orderStore.getOrderList(userRole, userInfo.id)
  }
}
</script>

<style scoped>
.order-list-page {
  padding-top: 46px;
  min-height: 100vh;
  background-color: #f5f5f5;
}

.order-list {
  padding: 10px;
}

.loading {
  padding: 50px 0;
  text-align: center;
}

.empty {
  padding: 50px 0;
}

.order-item {
  background-color: #fff;
  border-radius: 8px;
  padding: 15px;
  margin-bottom: 10px;
}

.order-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 14px;
}

.order-id {
  color: #666;
}

.order-status {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.order-status.pending {
  background-color: #fff0f0;
  color: #f56c6c;
}

.order-status.accepted {
  background-color: #f0f9ff;
  color: #409eff;
}

.order-status.finished {
  background-color: #f0f9ff;
  color: #67c23a;
}

.order-address {
  margin-bottom: 10px;
  font-size: 14px;
}

.order-address p {
  margin: 5px 0;
}

.order-footer {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  color: #666;
}

.order-fee {
  color: #f56c6c;
  font-weight: bold;
}

.accept-btn {
  margin-top: 10px;
  width: 100%;
}
</style>
