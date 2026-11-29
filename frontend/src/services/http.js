/**
 * @file services/http.js
 * @description Cổng giao tiếp HTTP trung tâm (HTTP Client Wrapper) của toàn bộ Frontend.
 * Chịu trách nhiệm chuẩn hóa URL, tự động đính kèm JWT Token, giải nén cấu trúc `ResponseEnvelope`
 * từ FastAPI Backend và chuẩn hóa thông báo lỗi tiếng Việt trước khi trả về cho tầng Services/UI.
 */
import { API_BASE_URL } from '@/config/env'

/** Khóa lưu trữ chuỗi JWT Access Token trong `localStorage` của trình duyệt. */
export const TOKEN_KEY = 'dm_access_token'

/**
 * Đọc JWT Access Token hiện tại của người dùng từ `localStorage`.
 *
 * Đầu vào:
 *   Không có.
 * Đầu ra:
 *   string: Chuỗi JWT token nếu đã đăng nhập, ngược lại trả về chuỗi rỗng `""`.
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
 * Đầu vào:
 *   token (string | null | undefined): Chuỗi JWT cần lưu; truyền chuỗi rỗng hoặc `null` để xóa token.
 * Đầu ra:
 *   void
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
 * Gửi HTTP request bất đồng bộ tới Backend FastAPI (`/api/v1/...`).
 *
 * Luồng xử lý:
 *   1. Ghép `API_BASE_URL` với `path` và tuần tự hóa đối tượng `params` thành chuỗi Query String.
 *   2. Tự động đọc JWT từ `localStorage` và đính kèm vào header `Authorization: Bearer <token>`.
 *   3. Gửi request qua `fetch` API với định dạng JSON.
 *   4. Kiểm tra mã trạng thái HTTP: nếu thất bại (`!res.ok`), trích xuất thông báo lỗi từ `payload.detail`
 *      hoặc `payload.message` và ném đối tượng `Error` kèm mã `err.status`.
 *   5. Tự động bóc tách trường `data` bên trong phong bì `ResponseEnvelope` của Backend (trừ khi `rawEnvelope = true`).
 *
 * Đầu vào:
 *   path (string): Đường dẫn tương đối của endpoint (VD: `'/ingredients'`, `'/auth/login'`).
 *   options (object, optional): Cấu hình request bao gồm:
 *     - method (string): Phương thức HTTP (`'GET' | 'POST' | 'PUT' | 'DELETE'`), mặc định `'GET'`.
 *     - body (object | undefined): Dữ liệu JSON gửi lên trong phần thân request.
 *     - params (object | undefined): Các tham số lọc/phân trang trên URL (VD: `{ q: 'khoai', page: 1 }`).
 *     - headers (object | undefined): Các HTTP header bổ sung nếu cần.
 *     - rawEnvelope (boolean): Nếu `true`, trả về nguyên vẹn `{ success, message, data, meta }`.
 * Đầu ra:
 *   Promise<any>: Dữ liệu đã bóc tách từ `ResponseEnvelope.data` (hoặc toàn bộ envelope nếu `rawEnvelope = true`).
 */
export async function http(path, { method = 'GET', body, params, headers, rawEnvelope = false } = {}) {
  // 1. Khởi tạo URL đích và nối chuỗi tham số truy vấn (bỏ qua giá trị rỗng/null/undefined)
  let url = API_BASE_URL + path
  if (params) {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, String(v))
    })
    const queryString = qs.toString()
    if (queryString) url += (url.includes('?') ? '&' : '?') + queryString
  }

  // 2. Chuẩn bị HTTP Headers và tự động đính kèm Bearer Token nếu có phiên đăng nhập
  const token = getAccessToken()
  const reqHeaders = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  }

  // 3. Thực thi lời gọi mạng tới Backend
  const res = await fetch(url, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (res.status === 204) return null

  // 4. Phân tích dữ liệu JSON trả về và xử lý ngoại lệ HTTP (4xx / 5xx)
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

  // 5. Giải nén chiếc phong bì ResponseEnvelope của FastAPI và trả kết quả cho tầng gọi
  if (rawEnvelope) return payload
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data
  }
  return payload
}
