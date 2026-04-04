<template>
  <div class="order-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>订单列表</span>
          <el-form :inline="true" :model="searchForm" class="search-form">
            <el-form-item label="状态">
              <el-select v-model="searchForm.status" placeholder="全部" clearable style="width: 120px;">
                <el-option label="等待中" value="pending" />
                <el-option label="已接单" value="accepted" />
                <el-option label="已上车" value="picked_up" />
                <el-option label="已完成" value="finished" />
                <el-option label="已取消" value="cancelled" />
              </el-select>
            </el-form-item>
            <el-form-item label="订单ID">
              <el-input v-model="searchForm.orderId" placeholder="输入订单ID搜索" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="getOrders">查询</el-button>
            </el-form-item>
          </el-form>
        </div>
      </template>
      <el-table :data="pagedOrders" border stripe v-loading="loading">
        <el-table-column prop="id" label="订单ID" width="100" />
        <el-table-column prop="passengerName" label="乘客" />
        <el-table-column prop="driverName" label="司机">
          <template #default="scope">
            {{ scope.row.driverName || '未接单' }}
          </template>
        </el-table-column>
        <el-table-column prop="start" label="起点" show-overflow-tooltip />
        <el-table-column prop="end" label="终点" show-overflow-tooltip />
        <el-table-column prop="fee" label="费用" width="100">
          <template #default="scope">
            ¥{{ Number(scope.row.fee).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="scope">
            <el-tag :type="getStatusTag(scope.row.status)">{{ getStatusText(scope.row.status) }}</el-tag>
            <el-tag v-if="scope.row.refund_status === 'refunded'" type="danger" size="small" style="margin-top: 4px;">已退款</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="create_time" label="下单时间" width="180">
          <template #default="scope">
            {{ new Date(scope.row.create_time).toLocaleString() }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="scope">
            <el-button size="small" @click="handleDetail(scope.row)">详情</el-button>
            <el-button
              size="small"
              type="danger"
              v-if="!['finished', 'cancelled'].includes(scope.row.status)"
              @click="handleCancel(scope.row)"
            >
              取消
            </el-button>
            <el-button
              size="small"
              type="warning"
              v-if="scope.row.status === 'finished' && scope.row.refund_status !== 'refunded'"
              @click="handleRefund(scope.row)"
            >
              退款
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-container">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          :total="orders.length"
        />
      </div>

      <!-- 订单详情弹窗 -->
      <el-dialog v-model="detailVisible" title="订单详情" width="600px">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="订单ID">{{ currentOrder.id }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="getStatusTag(currentOrder.status)">{{ getStatusText(currentOrder.status) }}</el-tag>
            <el-tag v-if="currentOrder.refund_status === 'refunded'" type="danger" size="small" style="margin-left: 8px;">已退款</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="乘客">{{ currentOrder.passengerName }}</el-descriptions-item>
          <el-descriptions-item label="司机">{{ currentOrder.driverName || '未接单' }}</el-descriptions-item>
          <el-descriptions-item label="起点" :span="2">
            <div>{{ currentOrder.start }}</div>
            <div style="color: #999; font-size: 12px;">坐标: {{ currentOrder.start_lng }}, {{ currentOrder.start_lat }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="终点" :span="2">
            <div>{{ currentOrder.end }}</div>
            <div style="color: #999; font-size: 12px;">坐标: {{ currentOrder.end_lng }}, {{ currentOrder.end_lat }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="费用">¥{{ Number(currentOrder.fee || 0).toFixed(2) }}</el-descriptions-item>
          <el-descriptions-item label="下单时间">{{ currentOrder.create_time ? new Date(currentOrder.create_time).toLocaleString() : '' }}</el-descriptions-item>
        </el-descriptions>
        <template #footer>
          <el-button @click="detailVisible = false">关闭</el-button>
          <el-button
            type="warning"
            v-if="currentOrder.status === 'finished' && currentOrder.refund_status !== 'refunded'"
            @click="handleRefund(currentOrder)"
          >
            退款
          </el-button>
        </template>
      </el-dialog>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../../api/request'

const orders = ref([])
const loading = ref(false)
const searchForm = reactive({
  status: '',
  orderId: ''
})

// 分页相关
const currentPage = ref(1)
const pageSize = ref(10)
const pagedOrders = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value
  return orders.value.slice(start, end)
})

// 详情相关
const detailVisible = ref(false)
const currentOrder = ref({})

const getOrders = async () => {
  loading.value = true
  try {
    const res = await request.get('/admin/orders', { params: searchForm })
    orders.value = res.data
  } finally {
    loading.value = false
  }
}

const handleDetail = (row) => {
  currentOrder.value = row
  detailVisible.value = true
}

const handleCancel = (row) => {
  ElMessageBox.confirm(`确定要强制取消订单 ${row.id} 吗？`, '提示', {
    type: 'warning'
  }).then(async () => {
    await request.delete(`/admin/orders/${row.id}`)
    ElMessage.success('订单已强制取消')
    getOrders()
  })
}

const handleRefund = (row) => {
  ElMessageBox.confirm(`确定要为订单 ${row.id} 办理退款吗？金额 ¥${Number(row.fee).toFixed(2)} 将返还至乘客余额。`, '退款确认', {
    type: 'warning',
    confirmButtonText: '确定退款',
    cancelButtonText: '取消',
    confirmButtonClass: 'el-button--warning'
  }).then(async () => {
    try {
      const res = await request.post(`/admin/orders/${row.id}/refund`)
      ElMessage.success(res.msg || '退款成功')
      detailVisible.value = false
      getOrders()
    } catch (err) {
      console.error('退款失败:', err)
    }
  })
}

const getStatusTag = (status) => {
  switch (status) {
    case 'pending': return 'info'
    case 'accepted': return 'primary'
    case 'picked_up': return 'warning'
    case 'finished': return 'success'
    case 'cancelled': return 'danger'
    default: return ''
  }
}

const getStatusText = (status) => {
  const statusMap = {
    pending: '等待中',
    accepted: '已接单',
    picked_up: '已上车',
    finished: '已完成',
    cancelled: '已取消'
  }
  return statusMap[status] || status
}

onMounted(() => {
  getOrders()
})
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.search-form {
  margin-bottom: -18px;
}
.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
