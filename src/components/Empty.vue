<!-- src/components/Empty.vue -->
<script setup>
const { text, icon } = defineProps({
  text: {
    type: String,
    default: '暂无数据'
  },
  icon: {
    type: String,
    default: 'orders-o' // Vant内置图标
  }
})
</script>

<template>
  <div
    class="empty-container"
    style="width: 100%; padding: 40px 0; text-align: center"
  >
    <van-icon :name="icon" size="60" color="#ccc" />
    <p style="margin-top: 10px; color: #999; font-size: 14px">{{ text }}</p>
  </div>
</template>
