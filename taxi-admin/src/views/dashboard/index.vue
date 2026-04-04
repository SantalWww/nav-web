<template>
  <div class="dashboard-container">
    <el-row :gutter="20">
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="card-item">
            <div class="label">总用户数</div>
            <div class="value">{{ stats.totalUsers }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="card-item">
            <div class="label">总订单数</div>
            <div class="value">{{ stats.totalOrders }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="card-item">
            <div class="label">今日订单</div>
            <div class="value">{{ stats.todayOrders }}</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div class="card-item">
            <div class="label">总收入</div>
            <div class="value">¥{{ stats.totalRevenue }}</div>
          </div>
        </el-card>
      </el-col>
    </el-row>
    
    <el-row :gutter="20" style="margin-top: 20px;">
      <el-col :span="16">
        <el-card header="订单趋势 (最近7天)">
          <div id="chart" style="height: 400px;"></div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card header="用户分布">
          <div id="pie-chart" style="height: 400px;"></div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import * as echarts from 'echarts'
import request from '../../api/request'

const stats = ref({
  totalUsers: 0,
  totalOrders: 0,
  todayOrders: 0,
  totalRevenue: 0
})

const getStats = async () => {
  const res = await request.get('/admin/stats')
  stats.value = res.data
  initChart(res.data.trend)
  initPieChart(res.data.roles)
}

const initChart = (trend) => {
  const chartDom = document.getElementById('chart')
  if (!chartDom) return
  const myChart = echarts.init(chartDom)
  const option = {
    title: { text: '订单趋势' },
    xAxis: {
      type: 'category',
      data: trend.map((item) => item.date.split('T')[0])
    },
    yAxis: {
      type: 'value'
    },
    series: [
      {
        data: trend.map((item) => item.count),
        type: 'line',
        smooth: true,
        label: { show: true },
        areaStyle: {
          opacity: 0.1
        }
      }
    ],
    tooltip: { trigger: 'axis' }
  }
  myChart.setOption(option)
}

const initPieChart = (roles) => {
  const chartDom = document.getElementById('pie-chart')
  if (!chartDom) return
  const myChart = echarts.init(chartDom)
  
  const roleMap = {
    admin: '管理员',
    driver: '司机',
    passenger: '乘客'
  }

  const option = {
    tooltip: { trigger: 'item' },
    legend: { bottom: '5%', left: 'center' },
    series: [
      {
        name: '用户分布',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 10,
          borderColor: '#fff',
          borderWidth: 2
        },
        label: { show: false, position: 'center' },
        emphasis: {
          label: { show: true, fontSize: '20', fontWeight: 'bold' }
        },
        labelLine: { show: false },
        data: roles.map(item => ({
          value: item.count,
          name: roleMap[item.role] || item.role
        }))
      }
    ]
  }
  myChart.setOption(option)
}

onMounted(() => {
  getStats()
})
</script>

<style scoped>
.card-item {
  text-align: center;
}
.label {
  font-size: 14px;
  color: #666;
  margin-bottom: 10px;
}
.value {
  font-size: 24px;
  font-weight: bold;
}
</style>
