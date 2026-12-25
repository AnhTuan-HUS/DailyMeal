/**
 * @file services/chatApi.js
 * @description Service giao tiếp với Trợ lý Chatbot AI DailyMeal kết nối đủ 4 endpoint `/api/v1/chat`:
 *   - `POST /api/v1/chat/messages` — Gửi tin nhắn đồng bộ JSON
 *   - `POST /api/v1/chat/messages/stream` — Gửi tin nhắn & nhận luồng phản hồi thời gian thực (SSE: `meta`, `delta`, `done`, `error`)
 *   - `GET /api/v1/chat/sessions/{session_id}` — Tải lại lịch sử phiên hội thoại từ Redis
 *   - `DELETE /api/v1/chat/sessions/{session_id}` — Xóa phiên hội thoại khỏi Redis để bắt đầu mới
 */
import { API_BASE_URL } from '@/config/env'
import { getAccessToken, http } from './http'

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/

/** Kiểm tra `session_id` hợp lệ theo regex của Backend (`^[a-zA-Z0-9_-]+$`). */
export function isValidChatSessionId(sessionId) {
  return typeof sessionId === 'string' && SESSION_ID_RE.test(sessionId)
}

/** Xây dựng payload chuẩn cho `ChatMessageRequest`. */
function buildChatPayload({ message, session_id, profile_ids }) {
  const cleanMsg = String(message || '').trim().slice(0, 2000)
  if (!cleanMsg) throw new Error('Nội dung tin nhắn không được để trống.')
  const body = {
    message: cleanMsg,
    profile_ids: Array.isArray(profile_ids)
      ? profile_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
      : [],
  }
  if (isValidChatSessionId(session_id)) {
    body.session_id = session_id
  }
  return body
}

export const chatApi = {
  /** Gửi tin nhắn tới trợ lý AI và nhận phản hồi hoàn chỉnh (`POST /api/v1/chat/messages`). */
  sendMessage({ message, session_id, profile_ids } = {}) {
    const body = buildChatPayload({ message, session_id, profile_ids })
    return http('/chat/messages', { method: 'POST', body })
  },

  /**
   * Gửi tin nhắn và đọc luồng Server-Sent Events (`POST /api/v1/chat/messages/stream`).
   * Tự phân tách các block `event: <type>\ndata: <json>\n\n` và gọi callback tương ứng theo thời gian thực.
   *
   * @param {object} options
   * @param {string} options.message
   * @param {string|null} [options.session_id]
   * @param {number[]} [options.profile_ids]
   * @param {(meta: { session_id: string }) => void} [options.onMeta]
   * @param {(chunk: string, fullText: string) => void} [options.onDelta]
   * @param {(done: { session_id: string, reply: string }) => void} [options.onDone]
   * @param {AbortSignal} [options.signal]
   * @returns {Promise<{ session_id: string, reply: string }>}
   */
  async streamMessage({ message, session_id, profile_ids, onMeta, onDelta, onDone, signal } = {}) {
    const body = buildChatPayload({ message, session_id, profile_ids })
    const token = getAccessToken()
    const res = await fetch(`${API_BASE_URL}/chat/messages/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    })

    if (!res.ok) {
      const payload = await res.json().catch(() => null)
      const detail =
        (typeof payload?.detail === 'string' && payload.detail) ||
        payload?.message ||
        `Lỗi dịch vụ Chatbot (${res.status})`
      const err = new Error(detail)
      err.status = res.status
      throw err
    }

    if (!res.body || typeof res.body.getReader !== 'function') {
      throw new Error('Trình duyệt không hỗ trợ đọc luồng stream SSE.')
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let resolvedSessionId = session_id || ''
    let fullText = ''
    let streamError = null

    const processEventBlock = rawBlock => {
      const lines = rawBlock.split(/\r?\n/)
      let eventType = 'message'
      const dataLines = []
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim())
        }
      }
      if (dataLines.length === 0) return
      let parsed = null
      try {
        parsed = JSON.parse(dataLines.join('\n'))
      } catch {
        return
      }

      if (eventType === 'meta' && parsed?.session_id) {
        resolvedSessionId = parsed.session_id
        onMeta?.(parsed)
      } else if (eventType === 'delta' && typeof parsed?.content === 'string') {
        fullText += parsed.content
        onDelta?.(parsed.content, fullText)
      } else if (eventType === 'done') {
        if (parsed?.session_id) resolvedSessionId = parsed.session_id
        if (typeof parsed?.reply === 'string' && parsed.reply) fullText = parsed.reply
        onDone?.({ session_id: resolvedSessionId, reply: fullText })
      } else if (eventType === 'error') {
        streamError = new Error(parsed?.detail || 'Đã xảy ra lỗi khi phản hồi từ AI.')
      }
    }

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() || ''
      for (const block of blocks) {
        if (block.trim()) processEventBlock(block)
      }
    }
    if (buffer.trim()) processEventBlock(buffer)

    if (streamError) throw streamError
    return { session_id: resolvedSessionId, reply: fullText.trim() }
  },

  /** Lấy lịch sử hội thoại của một phiên chat trên Redis (`GET /api/v1/chat/sessions/{session_id}`). */
  getSessionHistory(sessionId) {
    if (!isValidChatSessionId(sessionId)) {
      return Promise.reject(new Error('Mã phiên chat không hợp lệ.'))
    }
    return http(`/chat/sessions/${sessionId}`)
  },

  /** Xóa lịch sử một phiên chat khỏi Redis (`DELETE /api/v1/chat/sessions/{session_id}`). */
  deleteSession(sessionId) {
    if (!isValidChatSessionId(sessionId)) {
      return Promise.resolve(null)
    }
    return http(`/chat/sessions/${sessionId}`, { method: 'DELETE' })
  },
}
