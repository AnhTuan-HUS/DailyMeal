/**
 * @file services/healthApi.js
 * @description Service kiểm tra trạng thái hoạt động của máy chủ Backend (`GET /health`).
 * Tự động suy ra gốc máy chủ từ `API_BASE_URL` nên tương thích cả chế độ proxy cùng origin (`/api/v1`)
 * lẫn triển khai khác domain (`https://api.example.com/api/v1`).
 */
import { API_BASE_URL } from '@/config/env'

function resolveHealthUrl() {
  const base = String(API_BASE_URL || '/api/v1').replace(/\/+$/, '')
  const root = base.replace(/\/api\/v\d+$/i, '')
  return `${root}/health`
}

export const healthApi = {
  /**
   * Gửi yêu cầu kiểm tra sống tới Backend (`GET /health`) với timeout 8 giây.
   *
   * @returns {Promise<{ status: string, service?: string, environment?: string, api_version?: string }>}
   */
  async ping() {
    const res = await fetch(resolveHealthUrl(), {
      signal:
        typeof AbortSignal !== 'undefined' && AbortSignal.timeout
          ? AbortSignal.timeout(8000)
          : undefined,
    })
    if (!res.ok) {
      throw new Error(`Health check HTTP ${res.status}`)
    }
    return res.json()
  },
}
