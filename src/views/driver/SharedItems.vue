<template>
  <div class="shared-items-page">
    <van-nav-bar
      title="共享物品管理"
      left-arrow
      @click-left="router.back()"
      right-text="添加"
      @click-right="openAddDialog"
    />

    <div class="content">
      <div class="tip">
        提示：雨伞和充电宝为系统默认共享物品，价格固定为 3.00 元/次。
      </div>

      <van-cell-group inset title="默认共享物品">
        <van-cell
          v-for="item in defaultItems"
          :key="item.name"
          :title="item.name"
          :value="'¥' + item.price"
          label="系统默认共享"
        />
      </van-cell-group>

      <van-cell-group inset title="自定义非共享物品" class="mt-12">
        <div v-if="customItems.length === 0" class="empty-tip">
          暂无自定义物品，点击右上角添加
        </div>
        <van-swipe-cell v-for="item in customItems" :key="item.id">
          <van-cell
            :title="item.name"
            :value="'¥' + item.price"
            is-link
            @click="editItem(item)"
          />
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
      </van-cell-group>
    </div>

    <!-- 添加/编辑弹窗 -->
    <van-dialog
      v-model:show="showDialog"
      :title="editingItem.id ? '编辑物品' : '添加物品'"
      show-cancel-button
      @confirm="handleSave"
    >
      <div class="dialog-content">
        <van-field
          v-model="editingItem.name"
          label="物品名称"
          placeholder="如：一次性雨衣"
          required
        />
        <van-field
          v-model="editingItem.price"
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
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  getDriverItems,
  updateDriverItem,
  deleteDriverItem
} from '@/api/driver'
import {
  showToast,
  showLoadingToast,
  closeToast,
  showConfirmDialog
} from 'vant'

const router = useRouter()
const items = ref([])
const showDialog = ref(false)
const editingItem = ref({
  id: null,
  name: '',
  price: '',
  type: 'disposable'
})

const defaultItems = computed(() => items.value.filter((i) => i.is_default))
const customItems = computed(() => items.value.filter((i) => !i.is_default))

const fetchItems = async () => {
  try {
    const res = await getDriverItems()
    if (res.code === 200) {
      items.value = res.data
    }
  } catch {
    showToast('获取数据失败')
  }
}

const openAddDialog = () => {
  editingItem.value = {
    id: null,
    name: '',
    price: '',
    type: 'disposable'
  }
  showDialog.value = true
}

const editItem = (item) => {
  editingItem.value = { ...item }
  showDialog.value = true
}

const handleSave = async () => {
  if (!editingItem.value.name || !editingItem.value.price) {
    showToast('请填写完整信息')
    return
  }

  try {
    showLoadingToast({ message: '保存中...', forbidClick: true })
    const res = await updateDriverItem(editingItem.value)
    if (res.code === 200) {
      showToast('保存成功')
      fetchItems()
    } else {
      showToast(res.msg || '保存失败')
    }
  } catch {
    showToast('网络错误')
  } finally {
    closeToast()
  }
}

const handleDelete = (id) => {
  showConfirmDialog({
    title: '提示',
    message: '确定要删除该物品吗？'
  })
    .then(async () => {
      try {
        showLoadingToast({ message: '删除中...', forbidClick: true })
        const res = await deleteDriverItem(id)
        if (res.code === 200) {
          showToast('删除成功')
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

onMounted(() => {
  fetchItems()
})
</script>

<style scoped>
.shared-items-page {
  min-height: 100vh;
  background-color: #f7f8fa;
}

.content {
  padding-bottom: 30px;
}

.tip {
  padding: 12px 16px;
  font-size: 13px;
  color: #ed6a0c;
  background-color: #fffbe8;
  line-height: 1.5;
}

.mt-12 {
  margin-top: 12px;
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

.delete-button {
  height: 100%;
}
</style>
