<script setup>
import BaseHeader from '@/components/BaseHeader.vue'
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <div class="page-container">
    <BaseHeader title="页面不存在" :showBack="false" />
    <div
      style="
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        background-color: #fff;
      "
    >
      <van-icon name="warning-o" size="80" color="#ff976a" />
      <h2 style="margin: 20px 0; font-size: 20px; color: #333">
        404 页面走丢了
      </h2>
      <p style="color: #999; margin-bottom: 30px">您访问的页面不存在或已删除</p>
      <van-button type="primary" @click="router.push('/login')">
        返回首页
      </van-button>
    </div>
  </div>
</template>

<style scoped></style>
