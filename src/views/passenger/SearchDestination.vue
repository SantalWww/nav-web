<!-- src/views/passenger/SearchDestination.vue -->
<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getInputTips } from '@/api/map'

const router = useRouter()
const keywords = ref('')
const suggestions = ref([])
const loading = ref(false)
const userLocation = ref('') // 存储从上一页传来的起点坐标
let timer = null

const handleInput = (val) => {
  // 处理 Vant van-search 可能传递的 Event 对象或字符串
  const text = typeof val === 'string' ? val : val?.target?.value || ''

  if (timer) clearTimeout(timer)

  if (!text || text.trim() === '') {
    suggestions.value = []
    return
  }

  loading.value = true
  timer = setTimeout(async () => {
    try {
      // 传递 userLocation 实现就近优先
      const res = await getInputTips(text, '全国', userLocation.value)
      if (res.code === 200) {
        let results = res.data.filter(
          (tip) => tip.location && tip.location.length > 0
        )

        // 【新增】前端手动排序兜底逻辑
        if (userLocation.value && results.length > 0) {
          const [uLng, uLat] = userLocation.value.split(',').map(Number)

          results = results.sort((a, b) => {
            const [aLng, aLat] = a.location.split(',').map(Number)
            const [bLng, bLat] = b.location.split(',').map(Number)

            // 计算直线距离的平方（性能更高，效果一致）
            const distA = Math.pow(aLng - uLng, 2) + Math.pow(aLat - uLat, 2)
            const distB = Math.pow(bLng - uLng, 2) + Math.pow(bLat - uLat, 2)
            return distA - distB
          })
        }

        suggestions.value = results
      } else {
        console.warn('Search API Error:', res.msg)
      }
    } catch (err) {
      console.error('获取建议失败', err)
    } finally {
      loading.value = false
    }
  }, 400)
}

const selectItem = (item) => {
  // 选中后清理临时存储的坐标
  sessionStorage.removeItem('current_origin')
  // 将选中的地点信息存入 sessionStorage，方便返回上一页读取
  const destination = {
    name: item.name,
    address: item.district + item.address,
    location: item.location
  }
  sessionStorage.setItem('selected_destination', JSON.stringify(destination))
  router.back()
}

const onCancel = () => {
  sessionStorage.removeItem('current_origin')
  router.back()
}

onMounted(() => {
  // 获取从上一页传来的起点坐标
  const origin = sessionStorage.getItem('current_origin')
  if (origin && origin !== 'undefined,undefined') {
    userLocation.value = origin
  } else {
    // 兜底方案：如果没传过来，尝试再次定位
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        const { longitude, latitude } = pos.coords
        userLocation.value = `${longitude},${latitude}`
      })
    }
  }
})
</script>

<template>
  <div class="search-page">
    <div class="search-header">
      <van-search
        v-model="keywords"
        show-action
        placeholder="请输入目的地"
        autofocus
        @update:model-value="handleInput"
        @cancel="onCancel"
      >
        <template #left>
          <div class="back-icon" @click="onCancel">
            <van-icon name="arrow-left" />
          </div>
        </template>
      </van-search>
    </div>

    <div class="result-list">
      <div v-if="loading" class="loading-box">
        <van-loading type="spinner" size="24px">搜索中...</van-loading>
      </div>

      <van-empty
        v-else-if="keywords && suggestions.length === 0"
        description="未找到相关地点"
      />

      <div
        v-for="(item, index) in suggestions"
        :key="index"
        class="result-item"
        @click="selectItem(item)"
      >
        <div class="icon-box">
          <van-icon name="location-o" />
        </div>
        <div class="info-box">
          <div class="name">{{ item.name }}</div>
          <div class="address">{{ item.district }}{{ item.address }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-page {
  width: 100vw;
  height: 100vh;
  background: #fff;
  display: flex;
  flex-direction: column;
}

.search-header {
  padding-top: env(safe-area-inset-top);
  border-bottom: 1px solid #f5f5f5;
}

.back-icon {
  padding-right: 12px;
  font-size: 20px;
  display: flex;
  align-items: center;
}

.result-list {
  flex: 1;
  overflow-y: auto;
}

.loading-box {
  padding: 40px;
  text-align: center;
}

.result-item {
  display: flex;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid #f9f9f9;
}

.result-item:active {
  background: #f2f3f5;
}

.icon-box {
  margin-right: 12px;
  color: #969799;
  font-size: 20px;
}

.info-box {
  flex: 1;
  overflow: hidden;
}

.name {
  font-size: 16px;
  color: #323233;
  font-weight: 500;
  margin-bottom: 4px;
}

.address {
  font-size: 12px;
  color: #969799;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
