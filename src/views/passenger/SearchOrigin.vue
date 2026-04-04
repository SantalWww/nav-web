<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getInputTips } from '@/api/map'

const router = useRouter()
const keywords = ref('')
const suggestions = ref([])
const loading = ref(false)
const userLocation = ref('')
let timer = null

const handleInput = (val) => {
  const text = typeof val === 'string' ? val : val?.target?.value || ''

  if (timer) clearTimeout(timer)

  if (!text || text.trim() === '') {
    suggestions.value = []
    return
  }

  loading.value = true
  timer = setTimeout(async () => {
    try {
      const res = await getInputTips(text, '全国', userLocation.value)
      if (res.code === 200) {
        let results = res.data.filter(
          (tip) => tip.location && tip.location.length > 0
        )

        if (userLocation.value && results.length > 0) {
          const [uLng, uLat] = userLocation.value.split(',').map(Number)

          results = results.sort((a, b) => {
            const [aLng, aLat] = a.location.split(',').map(Number)
            const [bLng, bLat] = b.location.split(',').map(Number)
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
  sessionStorage.removeItem('current_origin')
  const origin = {
    name: item.name,
    address: item.district + item.address,
    location: item.location
  }
  sessionStorage.setItem('selected_origin', JSON.stringify(origin))
  router.back()
}

const useCurrentLocation = () => {
  sessionStorage.removeItem('current_origin')
  sessionStorage.removeItem('selected_origin')
  router.back()
}

const onCancel = () => {
  sessionStorage.removeItem('current_origin')
  router.back()
}

onMounted(() => {
  const origin = sessionStorage.getItem('current_origin')
  if (origin && origin !== 'undefined,undefined') {
    userLocation.value = origin
  } else {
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
        placeholder="请输入出发地"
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
      <div class="current-item" @click="useCurrentLocation">
        <div class="icon-box current">
          <van-icon name="aim" />
        </div>
        <div class="info-box">
          <div class="name">使用当前位置</div>
          <div class="address">默认：我的位置</div>
        </div>
      </div>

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

.current-item,
.result-item {
  display: flex;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid #f9f9f9;
}

.current-item:active,
.result-item:active {
  background: #f2f3f5;
}

.icon-box {
  margin-right: 12px;
  color: #969799;
  font-size: 20px;
}

.icon-box.current {
  color: #1989fa;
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
