<template>
  <div class="transaction-page">
    <van-nav-bar title="交易明细" left-arrow @click-left="router.back()" />

    <van-pull-refresh v-model="refreshing" @refresh="onRefresh">
      <van-list
        v-model:loading="loading"
        :finished="finished"
        finished-text="没有更多了"
        @load="onLoad"
      >
        <div v-if="list.length === 0 && !loading" class="empty-box">
          <van-empty description="暂无交易记录" />
        </div>

        <div v-for="item in list" :key="item.id" class="transaction-item">
          <div class="item-left">
            <div class="type-title">{{ item.description }}</div>
            <div class="time">{{ formatDate(item.create_time) }}</div>
          </div>
          <div class="item-right" :class="{ 'plus': item.amount > 0, 'minus': item.amount < 0 }">
            {{ item.amount > 0 ? '+' : '' }}{{ item.amount }}
            <div class="balance-after">余额: ¥{{ item.balance_after }}</div>
          </div>
        </div>
      </van-list>
    </van-pull-refresh>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { getTransactionList } from '@/api/transaction'

const router = useRouter()
const list = ref([])
const loading = ref(false)
const finished = ref(false)
const refreshing = ref(false)

const onLoad = async () => {
  try {
    loading.value = true
    const res = await getTransactionList()
    if (res.code === 200) {
      if (refreshing.value) {
        list.value = []
        refreshing.value = false
      }
      list.value = res.data
      finished.value = true // 目前后端一次性返回全部，不分页
    }
  } catch (err) {
    console.error('加载交易明细失败:', err)
  } finally {
    loading.value = false
  }
}

const onRefresh = () => {
  finished.value = false
  loading.value = true
  onLoad()
}

const formatDate = (dateStr) => {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}
</script>

<style scoped>
.transaction-page {
  min-height: 100vh;
  background-color: #f7f8fa;
}

.transaction-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  background-color: #fff;
  border-bottom: 1px solid #ebedf0;
}

.item-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.type-title {
  font-size: 15px;
  color: #323233;
  font-weight: 500;
}

.time {
  font-size: 12px;
  color: #969799;
}

.item-right {
  text-align: right;
  font-size: 18px;
  font-weight: bold;
}

.plus {
  color: #00b578;
}

.minus {
  color: #323233;
}

.balance-after {
  font-size: 11px;
  color: #969799;
  font-weight: normal;
  margin-top: 2px;
}

.empty-box {
  padding-top: 50px;
}
</style>
