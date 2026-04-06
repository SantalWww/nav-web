import { io } from 'socket.io-client'

// 动态获取 WebSocket 地址，解决移动端或线上部署无法连接 localhost 的问题
const getWsUrl = () => {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL
  }
  
  // 未配置环境变量时，动态使用当前访问的域名或 IP，默认后端端口为 3000
  // 如果通过 Nginx 反向代理并且前后端同端口，建议配置 .env.production 中 VITE_WS_URL="/"
  const { protocol, hostname } = window.location
  return `${protocol}//${hostname}:3000`
}

const WS_URL = getWsUrl()
const socket = io(WS_URL, { autoConnect: false })

export const connectSocket = (token) => {
  if (token) {
    socket.auth = { token }
  }
  if (!socket.connected) {
    socket.connect()
  }
}
export const disconnectSocket = () => {
  if (socket.connected) socket.disconnect()
}
export default socket
