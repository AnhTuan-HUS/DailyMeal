import { API_BASE_URL } from '@/config/env'

export const TOKEN_KEY = 'dm_access_token'

export function getAccessToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setAccessToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Wrapper fetch dùng chung cho toàn bộ Frontend:
 * - Tự động ghép API_BASE_URL (/api/v1) và query params (?q=...&page=1)
 * - Tự động đính kèm JWT Bearer Token nếu đã đăng nhập
 * - Đọc chuẩn ResponseEnvelope { success, message, data, meta } từ Backend FastAPI
 * - Ném lỗi có thông báo tiếng Việt rõ ràng khi Backend trả lỗi (400/401/404/422/500)
 */
export async function http(path, { method = 'GET', body, params, headers, rawEnvelope = false } = {}) {
  let url = API_BASE_URL + path
  if (params) {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v))
    })
    const queryString = qs.toString()
    if (queryString) url += (url.includes('?') ? '&' : '?') + queryString
  }

  const token = getAccessToken()
  const reqHeaders = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  }

  const res = await fetch(url, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (res.status === 204) return null

  const payload = await res.json().catch(() => null)

  if (!res.ok) {
    const detailMsg =
      (typeof payload?.detail === 'string' && payload.detail) ||
      (Array.isArray(payload?.detail) && payload.detail[0]?.msg) ||
      payload?.message ||
      `Lỗi kết nối máy chủ (${res.status})`
    const err = new Error(detailMsg)
    err.status = res.status
    err.payload = payload
    throw err
  }

  if (rawEnvelope) return payload
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data
  }
  return payload
}
