<template>
  <div class="settings-page">
    <van-nav-bar title="设置" left-arrow @click-left="router.back()" />

    <van-cell-group inset title="其他" class="mt-12">
      <van-cell title="版本更新" value="v1.0.0" />
      <van-cell title="清理缓存" is-link @click="handleClearCache" />
    </van-cell-group>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { showToast, showLoadingToast, closeToast } from 'vant'

const router = useRouter()

const handleClearCache = () => {
  showLoadingToast({ message: '清理中...', forbidClick: true })
  setTimeout(() => {
    closeToast()
    showToast('缓存清理成功')
  }, 1500)
}
</script>

<style scoped>
.settings-page {
  min-height: 100vh;
  background-color: #f7f8fa;
}
.mt-12 {
  margin-top: 12px;
}
</style>
