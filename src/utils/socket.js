import { io } from 'socket.io-client'

// 动态获取 WebSocket 地址
const getWsUrl = () => {
  // 使用相对路径，让 WebSocket 走 Nginx 代理
  // 适用于 HTTPS 部署，前后端同域名同端口
  return '/'
}

const WS_URL = getWsUrl()
const socket = io(WS_URL, {
  autoConnect: false,
  path: '/socket.io/',
  transports: ['websocket', 'polling']
})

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
