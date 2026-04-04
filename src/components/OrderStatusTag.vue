<!-- src/components/OrderStatusTag.vue -->
<script setup>
const { status } = defineProps({
  status: {
    type: String,
    required: true, // pending/accepted/completed/cancelled
    validator: (val) =>
      [
        'pending',
        'accepted',
        'picked_up',
        'completed',
        'finished',
        'cancelled'
      ].includes(val)
  }
})

// 根据状态映射文本和颜色
const statusMap = {
  pending: { text: '待接单', color: '#ff976a' },
  accepted: { text: '已接单', color: '#409eff' },
  picked_up: { text: '行程中', color: '#67c23a' },
  completed: { text: '已完成', color: '#67c23a' },
  finished: { text: '已完成', color: '#67c23a' },
  cancelled: { text: '已取消', color: '#909399' }
}
</script>

<template>
  <van-tag :color="statusMap[status].color" size="small">
    {{ statusMap[status].text }}
  </van-tag>
</template>
