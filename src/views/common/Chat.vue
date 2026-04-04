<template>
  <div class="chat-page">
    <van-nav-bar
      :title="chatTitle"
      left-arrow
      fixed
      placeholder
      @click-left="router.back()"
    />

    <!-- 消息列表 -->
    <div class="message-list" ref="messageListRef">
      <div
        v-for="(msg, index) in messages"
        :key="index"
        :class="['message-item', msg.fromSelf ? 'mine' : 'other']"
      >
        <van-image
          round
          width="40"
          height="40"
          :src="getFullUrl(msg.avatar)"
          class="avatar"
        />
        <div class="msg-content">
          <!-- 文字消息 -->
          <div v-if="msg.type === 'text'" class="text-bubble">
            {{ msg.content }}
          </div>
          <!-- 语音消息 (模拟) -->
          <div
            v-else-if="msg.type === 'voice'"
            class="voice-bubble"
            @click="playVoice(msg)"
          >
            <van-icon name="volume-o" />
            <span>{{ msg.duration }}s</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 底部输入栏 -->
    <div class="input-bar">
      <!-- 模式切换按钮 -->
      <!-- 文字模式显示语音图标，点击切换到语音；语音模式显示键盘图标，点击切换到文字 -->
      <van-icon
        :name="isVoiceMode ? 'chat-o' : 'music-o'"
        class="bar-icon"
        @click="isVoiceMode = !isVoiceMode"
      />

      <!-- 输入框/录音按钮 -->
      <div class="input-wrapper">
        <van-field
          v-if="!isVoiceMode"
          v-model="inputText"
          rows="1"
          autosize
          type="textarea"
          placeholder="发送消息..."
          @keyup.enter="handleSendText"
        />
        <div
          v-else
          class="record-btn"
          @touchstart.prevent="startRecord"
          @touchend.prevent="stopRecord"
        >
          {{ isRecording ? '松开 结束' : '按住 说话' }}
        </div>
      </div>

      <!-- 表情按钮 -->
      <van-popover
        v-model:show="showEmoji"
        placement="top-end"
        :offset="[10, 10]"
      >
        <div class="emoji-picker">
          <span v-for="e in emojiList" :key="e" @click="addEmoji(e)">{{
            e
          }}</span>
        </div>
        <template #reference>
          <van-icon name="smile-o" class="bar-icon" />
        </template>
      </van-popover>

      <!-- 发送按钮 -->
      <van-button
        v-if="inputText.trim() && !isVoiceMode"
        type="primary"
        size="small"
        class="send-btn"
        @click="handleSendText"
        >发送</van-button
      >
    </div>

    <!-- 录音状态提示 -->
    <van-overlay :show="isRecording" class-name="record-overlay">
      <div class="record-card">
        <van-icon name="audio" size="48" color="#00b578" />
        <p>正在录音...</p>
      </div>
    </van-overlay>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, nextTick, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import socket from '@/utils/socket'
import { showToast } from 'vant'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const { orderId } = route.params

const defaultAvatar = 'https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg'
const inputText = ref('')
const isVoiceMode = ref(false)
const isRecording = ref(false)
const showEmoji = ref(false)
const messageListRef = ref(null)
const messages = ref([])

// 处理头像 URL 的函数
const getFullUrl = (url) => {
  if (!url) return defaultAvatar
  if (url.startsWith('http')) return url
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
  return baseUrl.replace(/\/$/, '') + url
}

const chatTitle = computed(() => {
  return userStore.userInfo.role === 'driver' ? '联系乘客' : '联系司机'
})

const emojiList = [
  '😀',
  '😁',
  '😂',
  '🤣',
  '😃',
  '😄',
  '😅',
  '😆',
  '😉',
  '😊',
  '😋',
  '😎',
  '😍',
  '😘',
  '😗',
  '😙',
  '😚',
  '🙂',
  '🤗',
  '🤩',
  '🤔',
  '🤨',
  '😐',
  '😑',
  '😶',
  '🙄',
  '😏',
  '😣',
  '😥',
  '😮'
]

// 自动滚动到底部
const scrollToBottom = async () => {
  await nextTick()
  if (messageListRef.value) {
    messageListRef.value.scrollTop = messageListRef.value.scrollHeight
  }
}

// 接收消息
const onReceiveMessage = (data) => {
  if (String(data.orderId) === String(orderId)) {
    messages.value.push({
      ...data,
      fromSelf: Number(data.userId) === Number(userStore.userInfo.id)
    })
    scrollToBottom()
  }
}

onMounted(() => {
  // 确保 socket 已连接
  if (!socket.connected) {
    const token = userStore.userInfo?.token
    if (token) {
      socket.auth = { token }
      socket.connect()
    }
  }

  // 加入房间
  socket.emit('order:subscribe', { orderId })

  // 监听连接成功事件
  socket.on('connect', () => {
    socket.emit('order:subscribe', { orderId })
  })

  socket.on('chat:message', onReceiveMessage)
})

onUnmounted(() => {
  socket.off('chat:message', onReceiveMessage)
})

const handleSendText = () => {
  if (!inputText.value.trim()) return

  const msgData = {
    orderId: String(orderId),
    userId: userStore.userInfo.id,
    type: 'text',
    content: inputText.value,
    avatar: userStore.userInfo.avatar,
    timestamp: Date.now()
  }

  socket.emit('chat:send', msgData)
  inputText.value = ''
  showEmoji.value = false
}

const addEmoji = (emoji) => {
  inputText.value += emoji
}

// 模拟录音逻辑
let recordStartTime = 0
const startRecord = () => {
  isRecording.value = true
  recordStartTime = Date.now()
}

const stopRecord = () => {
  if (!isRecording.value) return
  isRecording.value = false
  const duration = Math.round((Date.now() - recordStartTime) / 1000)

  if (duration < 1) {
    showToast('说话时间太短')
    return
  }

  const msgData = {
    orderId,
    userId: userStore.userInfo.id,
    type: 'voice',
    duration: Math.min(duration, 60),
    avatar: userStore.userInfo.avatar,
    timestamp: Date.now()
  }

  socket.emit('chat:send', msgData)
}

const playVoice = (msg) => {
  showToast(`正在播放 ${msg.duration}秒 语音...`)
}
</script>

<style scoped>
.chat-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #f7f8fa;
}

.message-list {
  flex: 1;
  overflow-y: auto;
  padding: 15px;
}

.message-item {
  display: flex;
  margin-bottom: 20px;
  align-items: flex-start;
}

.message-item.mine {
  flex-direction: row-reverse;
}

.avatar {
  flex-shrink: 0;
}

.msg-content {
  max-width: 70%;
  margin: 0 10px;
}

.text-bubble {
  padding: 10px 15px;
  border-radius: 8px;
  background-color: #fff;
  font-size: 15px;
  line-height: 1.4;
  word-break: break-all;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.mine .text-bubble {
  background-color: #00b578;
  color: #fff;
}

.voice-bubble {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 15px;
  background-color: #fff;
  border-radius: 8px;
  min-width: 60px;
  cursor: pointer;
}

.mine .voice-bubble {
  background-color: #00b578;
  color: #fff;
  flex-direction: row-reverse;
}

.input-bar {
  display: flex;
  align-items: center;
  padding: 10px 15px;
  background-color: #fff;
  border-top: 1px solid #ebedf0;
  gap: 10px;
}

.bar-icon {
  font-size: 24px;
  color: #646566;
}

.input-wrapper {
  flex: 1;
  background-color: #f7f8fa;
  border-radius: 4px;
}

.record-btn {
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: bold;
  color: #323233;
  user-select: none;
}

.record-btn:active {
  background-color: #ebedf0;
}

.emoji-picker {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 10px;
  padding: 10px;
  max-height: 200px;
  overflow-y: auto;
  font-size: 24px;
}

.record-overlay {
  display: flex;
  align-items: center;
  justify-content: center;
}

.record-card {
  background-color: rgba(0, 0, 0, 0.7);
  padding: 20px 30px;
  border-radius: 12px;
  text-align: center;
  color: #fff;
}

.record-card p {
  margin-top: 10px;
  font-size: 14px;
}

.send-btn {
  padding: 0 12px;
}
</style>
