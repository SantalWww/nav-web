import { createRouter, createWebHistory } from 'vue-router'
import Layout from '../layout/index.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      component: () => import('../views/login/index.vue')
    },
    {
      path: '/',
      component: Layout,
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          component: () => import('../views/dashboard/index.vue'),
          meta: { title: '控制台', icon: 'Dashboard' }
        },
        {
          path: 'user',
          component: () => import('../views/user/index.vue'),
          meta: { title: '用户管理', icon: 'User' }
        },
        {
          path: 'order',
          component: () => import('../views/order/index.vue'),
          meta: { title: '订单管理', icon: 'List' }
        }
      ]
    }
  ]
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('admin_token')
  if (to.path !== '/login' && !token) {
    next('/login')
  } else {
    next()
  }
})

export default router
