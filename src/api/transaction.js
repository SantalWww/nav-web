import request from '@/utils/request'

/**
 * 获取交易明细
 */
export const getTransactionList = () => {
  return request({
    url: '/user/transactions',
    method: 'get'
  })
}
