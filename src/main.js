import { createApp } from 'vue'
import '@/assets/css/global.scss'
// 引入 Vant 全局样式，确保 showToast, showDialog 等函数式组件样式正常
import 'vant/lib/index.css'
// 如果需要按需加载特定组件的样式，可以使用：
// import 'vant/es/toast/index.css'
// import 'vant/es/dialog/index.css'
// import 'vant/es/notify/index.css'
// import 'vant/es/image-preview/index.css'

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
