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

    <van-form @submit="handleSave">
      <van-cell-group inset title="基础信息">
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
          :rules="[
            { required: true, message: '请填写手机号' },
            { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号格式' }
          ]"
        />
        <van-field name="gender" label="性别">
          <template #input>
            <van-radio-group v-model="form.gender" direction="horizontal">
              <van-radio name="male">男</van-radio>
              <van-radio name="female">女</van-radio>
            </van-radio-group>
          </template>
        </van-field>
      </van-cell-group>

      <template v-if="userStore.userInfo.role === 'driver'">
        <van-cell-group inset title="车辆信息" class="mt-12">
          <van-field
            v-model="form.carModel"
            name="carModel"
            label="车型"
            placeholder="如：大众帕萨特"
            :rules="[{ required: true, message: '请填写车型' }]"
          />
          <van-field
            v-model="form.plate"
            name="plate"
            label="车牌号"
            placeholder="如：粤B·88888"
          />
        </van-cell-group>
      </template>

      <div class="submit-btn-area">
        <van-button
          round
          block
          type="primary"
          native-type="submit"
          :loading="saving"
        >
          保存修改
        </van-button>
      </div>
    </van-form>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import { updateUserInfo, getUserInfo } from '@/api/user'
import {
  showSuccessToast,
  showFailToast,
  showLoadingToast,
  closeToast
} from 'vant'
import request from '@/utils/request'

const router = useRouter()
const userStore = useUserStore()
const saving = ref(false)

const form = ref({
  username: userStore.userInfo.username,
  phone: userStore.userInfo.phone || '',
  gender: userStore.userInfo.gender || 'unknown',
  carModel: userStore.userInfo.carModel || '',
  plate: userStore.userInfo.plate || '',
  avatar: userStore.userInfo.avatar || ''
})
// ... (getFullUrl method remains same)
const getFullUrl = (url) => {
  if (!url) return 'https://fastly.jsdelivr.net/npm/@vant/assets/cat.jpeg'
  if (url.startsWith('http')) return url
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
  return baseUrl.replace(/\/$/, '') + (url.startsWith('/') ? url : '/' + url)
}

// 头像上传
const afterRead = async (file) => {
  const formData = new FormData()
  formData.append('file', file.file)

  showLoadingToast({ message: '上传中...', forbidClick: true })

  try {
    const res = await request.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    if (res.code === 200 && res.data?.url) {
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
      form.value.gender = u.gender || 'unknown'
      form.value.carModel = u.carModel || ''
      form.value.plate = u.plate || ''
      form.value.avatar = u.avatar || userStore.userInfo.avatar || ''

      Object.assign(userStore.userInfo, u)
    }
  } catch {
    // 静默失败
  }
})

const handleSave = async () => {
  saving.value = true
  try {
    const res = await updateUserInfo(form.value)
    if (res && (res.code === 200 || res.status === 200)) {
      showSuccessToast('保存成功')

      // 关键修复：保存成功后，重新获取全量用户信息并更新 store
      const infoRes = await getUserInfo(userStore.userInfo.id)
      if (infoRes.code === 200) {
        userStore.login({
          ...userStore.userInfo,
          ...infoRes.data,
          car_model: infoRes.data.carModel
        })
      }

      setTimeout(() => {
        router.back()
      }, 1000)
    } else {
      showFailToast(res?.msg || '保存失败')
    }
  } catch (err) {
    console.error('Save error:', err)
    showFailToast('保存失败: ' + (err.message || '网络错误'))
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.profile-page {
  min-height: 100vh;
  background-color: #f7f8fa;
  padding-bottom: 40px;
}
.avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40px 0;
  background: #fff;
  margin-bottom: 12px;
}
.tip {
  margin-top: 12px;
  font-size: 13px;
  color: #999;
}
.mt-12 {
  margin-top: 12px;
}
.submit-btn-area {
  margin: 40px 16px 0;
}
:deep(.van-cell-group__title) {
  padding: 16px 16px 8px;
}
</style>
