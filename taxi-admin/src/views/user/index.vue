<template>
  <div class="user-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>用户列表</span>
          <el-form :inline="true" :model="searchForm" class="search-form">
            <el-form-item label="角色">
              <el-select v-model="searchForm.role" placeholder="全部" clearable style="width: 120px;">
                <el-option label="乘客" value="passenger" />
                <el-option label="司机" value="driver" />
                <el-option label="管理员" value="admin" />
              </el-select>
            </el-form-item>
            <el-form-item label="状态">
              <el-select v-model="searchForm.status" placeholder="全部" clearable style="width: 120px;">
                <el-option label="正常" value="active" />
                <el-option label="禁用" value="disabled" />
              </el-select>
            </el-form-item>
            <el-form-item label="用户名">
              <el-input v-model="searchForm.username" placeholder="输入用户名搜索" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="getUsers">查询</el-button>
            </el-form-item>
          </el-form>
        </div>
      </template>
      <el-table :data="pagedUsers" border stripe v-loading="loading">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="username" label="用户名" />
        <el-table-column prop="role" label="角色" width="100">
          <template #default="scope">
            <el-tag :type="getRoleTag(scope.row.role)">{{ getRoleText(scope.row.role) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="phone" label="手机号" />
        <el-table-column prop="balance" label="余额" width="120">
          <template #default="scope">
            ¥{{ Number(scope.row.balance).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="scope">
            <el-tag :type="scope.row.status === 'active' ? 'success' : 'danger'">
              {{ scope.row.status === 'active' ? '正常' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="create_time" label="注册时间" width="180">
          <template #default="scope">
            {{ new Date(scope.row.create_time).toLocaleString() }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="scope">
            <el-button size="small" type="primary" @click="handleEdit(scope.row)">编辑</el-button>
            <el-button
              size="small"
              :type="scope.row.status === 'active' ? 'danger' : 'success'"
              @click="handleToggleStatus(scope.row)"
            >
              {{ scope.row.status === 'active' ? '禁用' : '启用' }}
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
          :total="users.length"
        />
      </div>

      <!-- 编辑弹窗 -->
      <el-dialog v-model="editDialogVisible" title="编辑用户信息" width="500px">
        <el-form :model="editForm" label-width="80px">
          <el-form-item label="用户名">
            <el-input v-model="editForm.username" disabled />
          </el-form-item>
          <el-form-item label="余额调整">
            <el-input-number v-model="balanceAdjustment" :precision="2" :step="10" />
            <div class="tip">输入正数增加余额，负数减少余额</div>
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="editDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="submitEdit">确定</el-button>
        </template>
      </el-dialog>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../../api/request'

const users = ref([])
const loading = ref(false)
const searchForm = reactive({
  role: '',
  username: '',
  status: ''
})

// 分页相关
const currentPage = ref(1)
const pageSize = ref(10)
const pagedUsers = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value
  return users.value.slice(start, end)
})

// 编辑相关
const editDialogVisible = ref(false)
const editForm = ref({})
const balanceAdjustment = ref(0)

const getUsers = async () => {
  loading.value = true
  try {
    const res = await request.get('/admin/users', { params: searchForm })
    users.value = res.data
  } finally {
    loading.value = false
  }
}

const handleEdit = (row) => {
  editForm.value = { ...row }
  balanceAdjustment.value = 0
  editDialogVisible.value = true
}

const submitEdit = async () => {
  if (balanceAdjustment.value !== 0) {
    await request.post(`/admin/users/${editForm.value.id}/balance`, {
      amount: balanceAdjustment.value
    })
    ElMessage.success('余额调整成功')
  }
  editDialogVisible.value = false
  getUsers()
}

const handleToggleStatus = (row) => {
  const newStatus = row.status === 'active' ? 'disabled' : 'active'
  const actionText = newStatus === 'active' ? '启用' : '禁用'
  
  ElMessageBox.confirm(`确定要${actionText}用户 ${row.username} 吗？`, '提示', {
    type: 'warning'
  }).then(async () => {
    await request.put(`/admin/users/${row.id}/status`, { status: newStatus })
    ElMessage.success(`${actionText}成功`)
    getUsers()
  })
}

const getRoleTag = (role) => {
  switch (role) {
    case 'admin': return 'danger'
    case 'driver': return 'warning'
    case 'passenger': return 'success'
    default: return 'info'
  }
}

const getRoleText = (role) => {
  switch (role) {
    case 'admin': return '管理员'
    case 'driver': return '司机'
    case 'passenger': return '乘客'
    default: return role
  }
}

onMounted(() => {
  getUsers()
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
.tip {
  font-size: 12px;
  color: #999;
  margin-top: 5px;
}
</style>
