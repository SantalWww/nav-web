import { io } from 'socket.io-client'
const WS_URL = import.meta?.env?.VITE_WS_URL || 'http://localhost:3000'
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
