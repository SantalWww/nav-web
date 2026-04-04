// src/router/index.js
import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/stores/modules/user' // 修正导入路径！

const publicRoutes = [
  { path: '/', redirect: '/login' },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { title: '登录/注册' }
  },
  { path: '/404', name: '404', component: () => import('@/views/404.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/404' },
  {
    path: '/passenger/user-center',
    name: 'PassengerUserCenter',
    component: () => import('@/views/passenger/UserCenter.vue'),
    meta: { title: '个人中心', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/passenger/settings',
    name: 'PassengerSettings',
    component: () => import('@/views/passenger/Settings.vue'),
    meta: { title: '设置', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/passenger/account',
    name: 'PassengerAccount',
    component: () => import('@/views/common/Account.vue'),
    meta: { title: '个人账户', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/passenger/transactions',
    name: 'PassengerTransactions',
    component: () => import('@/views/common/TransactionList.vue'),
    meta: { title: '交易明细', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/driver/user-center',
    name: 'DriverUserCenter',
    component: () => import('@/views/driver/UserCenter.vue'),
    meta: { title: '个人中心', requiresAuth: true, role: 'driver' }
  },
  {
    path: '/driver/settings',
    name: 'DriverSettings',
    component: () => import('@/views/driver/Settings.vue'),
    meta: { title: '设置', requiresAuth: true, role: 'driver' }
  },
  {
    path: '/driver/shared-items',
    name: 'DriverSharedItems',
    component: () => import('@/views/driver/SharedItems.vue'),
    meta: { title: '共享物品管理', requiresAuth: true, role: 'driver' }
  },
  {
    path: '/passenger/driver-items/:orderId',
    name: 'PassengerDriverItems',
    component: () => import('@/views/passenger/DriverItems.vue'),
    meta: { title: '车内共享物品', requiresAuth: true }
  },
  {
    path: '/driver/account',
    name: 'DriverAccount',
    component: () => import('@/views/common/Account.vue'),
    meta: { title: '个人账户', requiresAuth: true, role: 'driver' }
  },
  {
    path: '/driver/transactions',
    name: 'DriverTransactions',
    component: () => import('@/views/common/TransactionList.vue'),
    meta: { title: '交易明细', requiresAuth: true, role: 'driver' }
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('@/views/common/Profile.vue'),
    meta: { title: '个人信息', requiresAuth: true }
  },
  {
    path: '/chat/:orderId',
    name: 'Chat',
    component: () => import('@/views/common/Chat.vue'),
    meta: { title: '联系对话', requiresAuth: true }
  }
]

const passengerRoutes = [
  {
    path: '/passenger/home',
    name: 'PassengerHome',
    component: () => import('@/views/passenger/Home.vue'),
    meta: { title: '乘客打车', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/passenger/order/create',
    name: 'CreateOrder',
    component: () => import('@/views/passenger/CreateOrder.vue'),
    meta: { title: '创建订单', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/passenger/search-destination',
    name: 'SearchDestination',
    component: () => import('@/views/passenger/SearchDestination.vue'),
    meta: { title: '搜索目的地', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/passenger/search-origin',
    name: 'SearchOrigin',
    component: () => import('@/views/passenger/SearchOrigin.vue'),
    meta: { title: '搜索出发地', requiresAuth: true, role: 'passenger' }
  },
  {
    path: '/passenger/order/detail/:id',
    name: 'PassengerOrderDetail',
    component: () => import('@/views/passenger/OrderDetail.vue'),
    meta: { title: '订单详情', requiresAuth: true, role: 'passenger' },
    props: true
  },
  {
    path: '/passenger/order/list',
    name: 'PassengerOrderList',
    component: () => import('@/views/passenger/OrderList.vue'),
    meta: { title: '我的订单', requiresAuth: true, role: 'passenger' }
  }
]

const driverRoutes = [
  {
    path: '/driver/home',
    name: 'DriverHome',
    component: () => import('@/views/driver/Home.vue'),
    meta: { title: '司机接单', requiresAuth: true, role: 'driver' }
  },
  {
    path: '/driver/order/detail/:id',
    name: 'DriverOrderDetail',
    component: () => import('@/views/driver/OrderDetail.vue'),
    meta: { title: '订单详情', requiresAuth: true, role: 'driver' },
    props: true
  },
  {
    path: '/driver/order/list',
    name: 'DriverOrderList',
    component: () => import('@/views/driver/OrderList.vue'),
    meta: { title: '接单大厅', requiresAuth: true, role: 'driver' }
  },
  {
    path: '/driver/history',
    name: 'DriverHistory',
    component: () => import('@/views/driver/DriverHistory.vue'),
    meta: { title: '我的行程', requiresAuth: true, role: 'driver' }
  }
]

const routes = [...publicRoutes, ...passengerRoutes, ...driverRoutes]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

// 优化后的路由守卫
router.beforeEach((to, _from) => {
  document.title = to.meta.title || '打车项目'
  const userStore = useUserStore()

  // 无需登录的页面，直接放行
  if (!to.meta.requiresAuth) {
    return true
  }

  // 需要登录的页面
  if (!userStore.isLogin) {
    // 未登录，跳登录页并记录要返回的路径
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  // 已登录，但角色不匹配
  if (to.meta.role && to.meta.role !== userStore.userInfo.role) {
    return { path: '/404' }
  }

  // 登录且角色匹配，放行
  return true
})

export default router
