<template>
  <div class="profile-page">
    <van-nav-bar
      title="个人信息"
      left-arrow
      @click-left="router.back()"
      right-text="保存"
      @click-right="handleSave"
    />

    <div class="avatar-section">
      <van-uploader :after-read="afterRead">
        <van-image
          round
          width="80"
          height="80"
          :src="getFullUrl(userStore.userInfo.avatar)"
        />
      </van-uploader>
      <div class="tip">点击更换头像</div>
    </div>

    <van-form>
      <van-field
        v-model="form.username"
        name="username"
        label="用户名"
        placeholder="请输入用户名"
        :rules="[{ required: true, message: '请填写用户名' }]"
      />
      <van-field
        v-model="form.phone"
        type="tel"
        name="phone"
        label="手机号"
        placeholder="请输入手机号"
      />
      <template v-if="userStore.userInfo.role === 'driver'">
        <van-field
          v-model="form.carModel"
          name="carModel"
          label="车型"
          placeholder="如：大众帕萨特"
        />
        <van-field
          v-model="form.plate"
          name="plate"
          label="车牌号"
          placeholder="如：粤B·88888"
        />
      </template>
    </van-form>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import { updateUserInfo, getUserInfo } from '@/api/user'
import { showSuccessToast, showFailToast, showLoadingToast, closeToast } from 'vant'
import request from '@/utils/request'

const router = useRouter()
const userStore = useUserStore()

const form = ref({
  username: userStore.userInfo.username,
  phone: userStore.userInfo.phone || '',
  carModel: userStore.userInfo.carModel || '',
  plate: userStore.userInfo.plate || '',
  avatar: userStore.userInfo.avatar || ''
})

const getFullUrl = (url) => {
  if (!url) return 'https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg'
  if (url.startsWith('http')) return url
  // 拼接后端基础地址
  // 如果 VITE_API_BASE_URL 未定义，默认使用 http://localhost:3000
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
  return baseUrl.replace(/\/$/, '') + url
}

// 头像上传
const afterRead = async (file) => {
  const formData = new FormData()
  formData.append('file', file.file)

  showLoadingToast({ message: '上传中...', forbidClick: true })

  try {
    // 假设后端上传接口为 /api/upload
    const res = await request.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    if (res.code === 200 && res.data?.url) {
      // 后端现在返回相对路径，直接存入
      form.value.avatar = res.data.url
      userStore.userInfo.avatar = res.data.url
      showSuccessToast('头像上传成功')
    } else {
      showFailToast('上传失败')
    }
  } catch {
    showFailToast('上传出错')
  } finally {
    closeToast()
  }
}

// 每次进入页面时获取最新信息
onMounted(async () => {
  try {
    const res = await getUserInfo(userStore.userInfo.id)
    if (res.code === 200 && res.data) {
      const u = res.data
      form.value.username = u.username
      form.value.phone = u.phone || ''
      form.value.carModel = u.carModel || ''
      form.value.plate = u.plate || ''
      form.value.avatar = u.avatar || userStore.userInfo.avatar || ''

      // 同步更新store
      Object.assign(userStore.userInfo, u)
    }
  } catch {
    // 静默失败，使用本地缓存数据
  }
})

const handleSave = async () => {
  try {
    const res = await updateUserInfo(form.value)
    console.log('Update response:', res) // Debug log
    // 兼容 { code: 200 } 和可能的其他成功状态码
    if (res && (res.code === 200 || res.status === 200)) {
      showSuccessToast('保存成功')
      // 更新本地 store
      Object.assign(userStore.userInfo, form.value)
      // 立即返回
      router.back()
    } else {
      showFailToast(res?.msg || '保存失败')
    }
  } catch (err) {
    console.error('Save error:', err) // Debug log
    if (err.response && err.response.status === 404) {
      showFailToast('接口未找到，请重启后端服务')
    } else {
      // 只有在真正的错误时才提示网络错误
      showFailToast('网络错误: ' + (err.message || '未知错误'))
    }
  }
}
</script>

<style scoped>
.profile-page {
  min-height: 100vh;
  background-color: #f7f8fa;
}
.avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 30px 0;
  background: #fff;
  margin-bottom: 12px;
}
.tip {
  margin-top: 10px;
  font-size: 12px;
  color: #999;
}
</style>
