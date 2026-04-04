<template>
  <div class="account-page">
    <van-nav-bar title="个人账户" left-arrow @click-left="router.back()" />

    <div class="balance-card">
      <div class="label">当前余额 (元)</div>
      <div class="amount">¥ {{ userStore.userInfo.balance }}</div>
      <div class="tip">账户余额可用于支付打车费用</div>
    </div>

    <van-cell-group inset title="账户操作" class="mt-12">
      <van-cell
        title="充值"
        is-link
        icon="gold-coin-o"
        @click="openDialog('recharge')"
      />
      <van-cell
        title="提现"
        is-link
        icon="cash-back-record-o"
        @click="openDialog('withdraw')"
      />
      <van-cell
        title="交易明细"
        is-link
        icon="description-o"
        @click="handleAction"
      />
    </van-cell-group>

    <!-- 充值/提现弹窗 -->
    <van-dialog
      v-model:show="showDialog"
      :title="dialogType === 'recharge' ? '账户充值' : '余额提现'"
      show-cancel-button
      :before-close="handleBeforeClose"
    >
      <div class="dialog-input-box">
        <van-field
          v-model="amount"
          type="number"
          label="金额 (元)"
          placeholder="请输入金额"
          label-width="70"
          autofocus
        />
        <div class="dialog-tip" v-if="dialogType === 'withdraw'">
          当前可用余额：¥ {{ userStore.userInfo.balance }}
        </div>
      </div>
    </van-dialog>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/modules/user'
import { showToast, showLoadingToast, closeToast } from 'vant'
import { updateUserBalance } from '@/api/user'

const router = useRouter()
const userStore = useUserStore()

const showDialog = ref(false)
const dialogType = ref('') // 'recharge' | 'withdraw'
const amount = ref('')

const openDialog = (type) => {
  dialogType.value = type
  amount.value = ''
  showDialog.value = true
}

const handleBeforeClose = async (action) => {
  if (action === 'cancel') return true

  const val = Number(amount.value)
  if (!val || val <= 0) {
    showToast('请输入正确的金额')
    return false
  }

  if (dialogType.value === 'withdraw' && val > userStore.userInfo.balance) {
    showToast('余额不足')
    return false
  }

  try {
    showLoadingToast({ message: '处理中...', forbidClick: true })
    const res = await updateUserBalance(val, dialogType.value)
    if (res.code === 200) {
      // 更新本地 Pinia 状态
      userStore.userInfo.balance = res.data.balance
      showToast(dialogType.value === 'recharge' ? '充值成功' : '提现成功')
      return true
    } else {
      showToast(res.msg || '操作失败')
      return false
    }
  } catch {
    showToast('网络错误')
    return false
  } finally {
    closeToast()
  }
}

const handleAction = () => {
  router.push(`/${userStore.userInfo.role}/transactions`)
}
</script>

<style scoped>
.account-page {
  min-height: 100vh;
  background-color: #f7f8fa;
}

.balance-card {
  margin: 16px;
  padding: 30px 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 16px;
  color: #fff;
  text-align: center;
  box-shadow: 0 10px 20px rgba(118, 75, 162, 0.2);
}

.balance-card .label {
  font-size: 14px;
  opacity: 0.8;
  margin-bottom: 10px;
}

.balance-card .amount {
  font-size: 36px;
  font-weight: bold;
  margin-bottom: 10px;
}

.balance-card .tip {
  font-size: 12px;
  opacity: 0.6;
}

.mt-12 {
  margin-top: 12px;
}

.dialog-input-box {
  padding: 20px 10px;
}

.dialog-tip {
  padding: 8px 16px;
  font-size: 12px;
  color: #969799;
}
</style>
