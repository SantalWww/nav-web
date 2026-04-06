<template>
  <div class="driver-items-page">
    <van-nav-bar
      title="车内物品借用/购买"
      left-arrow
      @click-left="router.back()"
      :right-text="!isPassenger ? '添加' : ''"
      @click-right="!isPassenger && openAddDialog()"
    />

    <div class="content">
      <van-cell-group inset title="共享借用 (使用费)" class="mt-12">
        <van-cell
          v-for="item in sharedItems"
          :key="item.name"
          :title="item.name"
          :value="'¥' + item.price + '/次'"
          icon="shop-o"
          is-link
          @click="handleAdd(item)"
        />
      </van-cell-group>

      <van-cell-group inset title="非共享物品 (购买)" class="mt-12">
        <div v-if="disposableItems.length === 0" class="empty-tip">
          该车主暂未提供额外物品
        </div>
        <van-cell
          v-for="item in disposableItems"
          :key="item.id || item.name"
          :title="item.name"
          :value="'¥' + item.price"
          icon="goods-o"
          is-link
          @click="handleAdd(item)"
        />
      </van-cell-group>

      <div class="consumed-section mt-12" v-if="consumedItems.length > 0">
        <div class="section-header">
          <span class="title">本次行程已选物品</span>
          <span class="hint"><van-icon name="arrow-left" /> 左滑可删除</span>
        </div>
        <van-cell-group inset>
          <van-swipe-cell v-for="item in consumedItems" :key="item.id">
            <van-cell :title="item.name" :label="'单价: ¥' + item.price">
              <template #value>
                <div class="item-value-box">
                  <span class="sub-total"
                    >¥{{ (item.price * item.quantity).toFixed(2) }}</span
                  >
                  <van-stepper
                    v-model="item.quantity"
                    theme="round"
                    button-size="22"
                    min="1"
                    @change="(val) => handleQuantityChange(item.id, val)"
                  />
                </div>
              </template>
            </van-cell>
            <template #right>
              <van-button
                square
                type="danger"
                text="删除"
                class="delete-button"
                @click="handleDelete(item.id)"
              />
            </template>
          </van-swipe-cell>
          <van-cell
            title="物品小计"
            :value="'¥' + totalConsumedFee"
            value-class="total-price"
          />
        </van-cell-group>
      </div>
    </div>

    <!-- 添加物品弹窗 (仅司机可用) -->
    <van-dialog
      v-model:show="showAddDialog"
      title="添加非共享物品"
      show-cancel-button
      @confirm="handleSaveNewItem"
    >
      <div class="dialog-content">
        <van-field
          v-model="newItem.name"
          label="物品名称"
          placeholder="如：矿泉水"
          required
        />
        <van-field
          v-model="newItem.price"
          type="number"
          label="价格 (元)"
          placeholder="请输入价格"
          required
        />
      </div>
    </van-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import socket from '@/utils/socket'
import {
  getOrderDriverItems,
  consumeItem,
  getOrderConsumedItems,
  updateConsumedItem,
  deleteConsumedItem,
  updateDriverItem
} from '@/api/driver'
import {
  showToast,
  showConfirmDialog,
  showLoadingToast,
  closeToast
} from 'vant'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const orderId = route.params.orderId
const items = ref([])
const consumedItems = ref([])

// 添加物品相关 (仅司机)
const showAddDialog = ref(false)
const newItem = ref({
  name: '',
  price: '',
  type: 'disposable'
})

const isPassenger = computed(() => userStore.userInfo?.role === 'passenger')

const openAddDialog = () => {
  newItem.value = {
    name: '',
    price: '',
    type: 'disposable'
  }
  showAddDialog.value = true
}

const handleSaveNewItem = async () => {
  if (!newItem.value.name || !newItem.value.price) {
    showToast('请填写完整信息')
    return
  }

  try {
    showLoadingToast({ message: '添加中...', forbidClick: true })
    const res = await updateDriverItem(newItem.value)
    if (res.code === 200) {
      showToast('物品已添加到库存')
      fetchItems() // 重新获取列表
    } else {
      showToast(res.msg || '添加失败')
    }
  } catch {
    showToast('网络错误')
  } finally {
    closeToast()
  }
}

const sharedItems = computed(() =>
  items.value.filter((i) => i.type === 'shared')
)
const disposableItems = computed(() =>
  items.value.filter((i) => i.type === 'disposable')
)
const totalConsumedFee = computed(() => {
  return consumedItems.value
    .reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)
    .toFixed(2)
})

const fetchItems = async () => {
  try {
    const [driverItemsRes, consumedRes] = await Promise.all([
      getOrderDriverItems(orderId),
      getOrderConsumedItems(orderId)
    ])

    if (driverItemsRes.code === 200) {
      items.value = driverItemsRes.data
    }
    if (consumedRes.code === 200) {
      consumedItems.value = consumedRes.data
    }
  } catch {
    showToast('获取数据失败')
  }
}

// 物品更新监听
const onItemsUpdated = (p) => {
  if (String(p.orderId) === String(orderId)) {
    console.log('[Socket] 物品列表有更新')
    fetchItems()
  }
}

const handleAdd = (item) => {
  const confirmMsg = isPassenger.value
    ? `确定要添加物品 [${item.name}] 吗？费用 ¥${item.price} 将在行程结束后统一结算。`
    : `确定要为乘客添加物品 [${item.name}] 吗？`

  showConfirmDialog({
    title: '确认添加',
    message: confirmMsg
  })
    .then(async () => {
      try {
        showLoadingToast({ message: '添加中...', forbidClick: true })
        const res = await consumeItem({
          orderId,
          itemId: item.id,
          name: item.name,
          price: item.price,
          quantity: 1
        })
        if (res.code === 200) {
          showToast('添加成功')
          fetchItems()
        }
      } catch {
        showToast('操作失败')
      } finally {
        closeToast()
      }
    })
    .catch(() => {})
}

const handleQuantityChange = async (id, quantity) => {
  try {
    const res = await updateConsumedItem(id, quantity)
    if (res.code !== 200) {
      showToast(res.msg || '更新失败')
      fetchItems() // 失败则回滚界面显示
    }
  } catch {
    showToast('网络错误')
    fetchItems()
  }
}

const handleDelete = async (id) => {
  try {
    showLoadingToast({ message: '正在删除...', forbidClick: true })
    const res = await deleteConsumedItem(id)
    if (res.code === 200) {
      showToast('已删除')
      fetchItems()
    }
  } catch {
    showToast('操作失败')
  } finally {
    closeToast()
  }
}

// 处理可见性和重连
const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    fetchItems()
    if (socket.disconnected) socket.connect()
  }
}
const onSocketConnect = () => {
  socket.emit('order:subscribe', { orderId })
  fetchItems()
}

onMounted(() => {
  fetchItems()
  // 订阅订单房间并监听物品更新
  socket.emit('order:subscribe', { orderId })
  socket.on('order:items_updated', onItemsUpdated)
  socket.on('connect', onSocketConnect)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  socket.off('order:items_updated', onItemsUpdated)
  socket.off('connect', onSocketConnect)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style scoped>
.driver-items-page {
  min-height: 100vh;
  background-color: #f7f8fa;
}

.mt-12 {
  margin-top: 12px;
}

.section-header {
  padding: 16px 16px 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.section-header .title {
  color: #969799;
  font-size: 14px;
}

.section-header .hint {
  color: #c8c9cc;
  font-size: 12px;
}

.empty-tip {
  padding: 30px;
  text-align: center;
  color: #969799;
  font-size: 14px;
}

.dialog-content {
  padding: 20px 10px;
}

.total-price {
  color: #ee0a24;
  font-weight: bold;
  font-size: 16px;
}

.item-value-box {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.sub-total {
  font-weight: bold;
  color: #323233;
}

.delete-button {
  height: 100%;
}
</style>
