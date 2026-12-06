/**
 * @file services/http.js
 * @description Cổng giao tiếp HTTP trung tâm (HTTP Client Wrapper) của toàn bộ Frontend.
 * Chịu trách nhiệm chuẩn hóa URL, tự động đính kèm JWT Token, hỗ trợ cả JSON lẫn `FormData` (upload tệp),
 * giải nén cấu trúc `ResponseEnvelope` từ FastAPI Backend và chuẩn hóa thông báo lỗi tiếng Việt.
 */
import { API_BASE_URL } from '@/config/env'

/** Khóa lưu trữ chuỗi JWT Access Token trong `localStorage` của trình duyệt. */
export const TOKEN_KEY = 'dm_access_token'

/** Khóa lưu trữ chuỗi JWT Refresh Token (nếu Backend cấp kèm). */
export const REFRESH_TOKEN_KEY = 'dm_refresh_token'

/**
 * Đọc JWT Access Token hiện tại của người dùng từ `localStorage`.
 *
 * Đầu vào: Không có.
 * Đầu ra: string — Chuỗi JWT token nếu đã đăng nhập, ngược lại trả về chuỗi rỗng `""`.
 */
export function getAccessToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

/**
 * Lưu mới hoặc xóa bỏ JWT Access Token trong `localStorage`.
 *
 * Đầu vào: token (string | null | undefined) — Chuỗi JWT cần lưu; truyền chuỗi rỗng hoặc `null` để xóa token.
 * Đầu ra: void
 */
export function setAccessToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Bỏ qua lỗi tràn bộ nhớ trình duyệt (QuotaExceededError)
  }
}

/**
 * Lưu mới hoặc xóa bỏ JWT Refresh Token trong `localStorage`.
 *
 * Đầu vào: token (string | null | undefined)
 * Đầu ra: void
 */
export function setRefreshToken(token) {
  try {
    if (token) localStorage.setItem(REFRESH_TOKEN_KEY, token)
    else localStorage.removeItem(REFRESH_TOKEN_KEY)
  } catch {
    // Bỏ qua lỗi bộ nhớ trình duyệt
  }
}

/**
 * Gửi HTTP request bất đồng bộ tới Backend FastAPI (`/api/v1/...`).
 *
 * Đầu vào:
 *   path (string): Đường dẫn tương đối của endpoint (VD: `'/ingredients'`, `'/auth/login'`).
 *   options (object, optional): Cấu hình request (`method`, `body`, `params`, `headers`, `rawEnvelope`).
 * Đầu ra:
 *   Promise<any>: Dữ liệu đã bóc tách từ `ResponseEnvelope.data` (hoặc toàn bộ envelope nếu `rawEnvelope = true`).
 */
export async function http(path, { method = 'GET', body, params, headers, rawEnvelope = false } = {}) {
  // 1. Khởi tạo URL đích và nối chuỗi tham số truy vấn
  let url = API_BASE_URL + path
  if (params) {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v))
    })
    const queryString = qs.toString()
    if (queryString) url += (url.includes('?') ? '&' : '?') + queryString
  }

  // 2. Chuẩn bị HTTP Headers (tự động nhận diện FormData để trình duyệt tự gắn boundary multipart)
  const token = getAccessToken()
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const reqHeaders = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  }

  // 3. Thực thi lời gọi mạng trực tiếp tới Backend (kèm timeout 15s chống treo kết nối)
  let res
  try {
    res = await fetch(url, {
      method,
      headers: reqHeaders,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined,
    })
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError'
    const netErr = new Error(
      isTimeout
        ? 'Máy chủ phản hồi quá thời gian chờ (15s). Vui lòng thử lại.'
        : 'Không thể kết nối tới máy chủ Backend. Vui lòng kiểm tra kết nối hoặc dịch vụ API.'
    )
    netErr.status = 0
    throw netErr
  }

  if (res.status === 204) return null

  // 4. Phân tích dữ liệu JSON trả về và xử lý ngoại lệ HTTP (4xx / 5xx)
  const payload = await res.json().catch(() => null)

  if (!res.ok) {
    const detailMsg =
      (typeof payload?.detail === 'string' && payload.detail) ||
      (Array.isArray(payload?.detail) && payload.detail[0]?.msg) ||
      payload?.message ||
      `Lỗi máy chủ (${res.status})`
    const err = new Error(detailMsg)
    err.status = res.status
    err.payload = payload
    throw err
  }

  // 5. Giải nén chiếc phong bì ResponseEnvelope của FastAPI
  if (rawEnvelope) return payload
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data
  }
  return payload
}
