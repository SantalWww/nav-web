import { createApp } from 'vue'
import '@/assets/css/global.scss'

import App from './App.vue'
import router from './router'
import pinia from './stores'
import { useUserStore } from './stores/modules/user'
import { connectSocket } from './utils/socket'

const app = createApp(App)


app.use(router)
app.use(pinia)
// 在应用启动时，如果已登录则连接 WebSocket（携带JWT）
const userStore = useUserStore()
if (userStore.isLogin && userStore.userInfo?.token) {
  connectSocket(userStore.userInfo.token)
}
app.mount('#app')
