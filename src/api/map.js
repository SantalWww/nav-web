import request from '@/utils/request'

// 地址转经纬度（地理编码）
export const geocode = (address) => {
  return request.get('/map/geocode', {
    params: { address }
  })
}

// 计算打车费用
export const calcFee = (startLng, startLat, endLng, endLat) => {
  return request.get('/map/calc-fee', {
    params: { startLng, startLat, endLng, endLat }
  })
}

// 获取用户真实定位
export const getUserLocation = (userId) => {
  return request.get(`/map/location/${userId}`)
}
