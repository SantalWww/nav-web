<!-- src/components/BaseHeader.vue -->
<script setup>
import { useRouter } from 'vue-router'
const router = useRouter()

// 接收props：标题、是否显示返回按钮、右侧文本/点击事件
const { title, showBack, rightText } = defineProps({
  title: {
    type: String,
    default: ''
  },
  showBack: {
    type: Boolean,
    default: true
  },
  rightText: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['rightClick'])

const handleBack = () => {
  router.go(-1)
}

const handleRightClick = () => {
  emit('rightClick')
}
</script>

<template>
  <van-nav-bar
    :title="title"
    :left-arrow="showBack"
    @click-left="handleBack"
    @click-right="handleRightClick"
  >
    <template #right>
      <span v-if="rightText" class="right-text">{{ rightText }}</span>
    </template>
  </van-nav-bar>
</template>

<style scoped>
.right-text {
  color: #409eff;
  font-size: 14px;
}
</style>
