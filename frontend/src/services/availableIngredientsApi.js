/**
 * @file services/availableIngredientsApi.js
 * @description Service quản lý Thực phẩm sẵn có trong tủ lạnh kết nối đủ 5 endpoint `/api/v1/available-ingredients`:
 *   - `GET /api/v1/available-ingredients?q&food_group`
 *   - `GET /api/v1/available-ingredients/{ingredient_id}`
 *   - `POST /api/v1/available-ingredients`
 *   - `PUT /api/v1/available-ingredients/{ingredient_id}`
 *   - `DELETE /api/v1/available-ingredients/{ingredient_id}`
 */
import { http } from './http'

const INT32_MAX = 2147483647

/** Kiểm tra ID nguyên liệu hợp lệ theo giới hạn INT32 của Backend. */
function assertValidIngredientId(ingredientId) {
  const id = Number(ingredientId)
  if (!Number.isInteger(id) || id <= 0 || id > INT32_MAX) {
    throw new Error('Mã nguyên liệu (ingredient_id) không hợp lệ.')
  }
  return id
}

/** Chuẩn hóa số lượng về khoảng hợp lệ của schema `AvailableIngredientCreate` (`0 - 99999999.99`). */
function normalizeQuantity(raw, fallback = 1) {
  const num = Number(raw)
  if (!Number.isFinite(num) || num < 0) return fallback
  return Math.min(99999999.99, Math.round(num * 100) / 100)
}

/** Chuẩn hóa ngày hết hạn từ input `YYYY-MM-DD` hoặc ISO string sang chuỗi ISO hợp lệ cho FastAPI. */
function normalizeExpiryIso(rawDate) {
  if (rawDate === undefined) return undefined
  if (rawDate === null || String(rawDate).trim() === '') return null
  const text = String(rawDate).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return `${text}T23:59:59+07:00`
  }
  return text
}

/** Chuẩn hóa bản ghi `AvailableIngredientOut` trả về từ Backend. */
export function normalizeAvailableIngredient(item) {
  if (!item) return null
  return {
    user_id: Number(item.user_id),
    ingredient_id: Number(item.ingredient_id),
    ingredient_name: String(item.ingredient_name || '').trim(),
    food_group: String(item.food_group || '').trim(),
    quantity: Number(item.quantity ?? 0),
    unit: String(item.unit || 'phần').trim() || 'phần',
    expiry_date: item.expiry_date || null,
    created_at: item.created_at || null,
    days_until_expiry:
      item.days_until_expiry !== undefined && item.days_until_expiry !== null
        ? Number(item.days_until_expiry)
        : null,
    is_expired: Boolean(item.is_expired),
  }
}

export const availableIngredientsApi = {
  /**
   * Lấy danh sách thực phẩm hiện có trong tủ lạnh (`GET /api/v1/available-ingredients`).
   *
   * @param {{ q?: string, food_group?: string }} [params]
   * @returns {Promise<Array>}
   */
  async list(params = {}) {
    const query = {}
    if (params.q && String(params.q).trim()) query.q = String(params.q).trim()
    if (params.food_group && String(params.food_group).trim()) {
      query.food_group = String(params.food_group).trim()
    }
    const items = await http('/available-ingredients', {
      params: Object.keys(query).length > 0 ? query : undefined,
    })
    return (Array.isArray(items) ? items : []).map(normalizeAvailableIngredient).filter(Boolean)
  },

  /** Xem chi tiết một thực phẩm sẵn có theo ID (`GET /api/v1/available-ingredients/{ingredient_id}`). */
  async get(ingredientId) {
    const id = assertValidIngredientId(ingredientId)
    const data = await http(`/available-ingredients/${id}`)
    return normalizeAvailableIngredient(data)
  },

  /**
   * Thêm mới thực phẩm vào tủ lạnh (`POST /api/v1/available-ingredients`).
   *
   * @param {{ ingredient_id: number, quantity?: number, unit?: string, expiry_date?: string|null }} payload
   * @returns {Promise<object|null>}
   */
  async create(payload) {
    const id = assertValidIngredientId(payload?.ingredient_id)
    const unit = String(payload?.unit || 'phần').trim().slice(0, 30) || 'phần'
    const body = {
      ingredient_id: id,
      quantity: normalizeQuantity(payload?.quantity, 1),
      unit,
    }
    const expiryIso = normalizeExpiryIso(payload?.expiry_date)
    if (expiryIso !== undefined) body.expiry_date = expiryIso
    const data = await http('/available-ingredients', { method: 'POST', body })
    return normalizeAvailableIngredient(data)
  },

  /**
   * Cập nhật số lượng, đơn vị hoặc hạn sử dụng thực phẩm trong tủ lạnh (`PUT /api/v1/available-ingredients/{ingredient_id}`).
   *
   * @param {number} ingredientId
   * @param {{ quantity?: number, unit?: string, expiry_date?: string|null }} payload
   * @returns {Promise<object|null>}
   */
  async update(ingredientId, payload = {}) {
    const id = assertValidIngredientId(ingredientId)
    const body = {}
    if (payload.quantity !== undefined) body.quantity = normalizeQuantity(payload.quantity, 0)
    if (payload.unit !== undefined) {
      const cleanUnit = String(payload.unit).trim().slice(0, 30)
      if (cleanUnit) body.unit = cleanUnit
    }
    if ('expiry_date' in payload) {
      body.expiry_date = normalizeExpiryIso(payload.expiry_date)
    }
    const data = await http(`/available-ingredients/${id}`, { method: 'PUT', body })
    return normalizeAvailableIngredient(data)
  },

  /** Xóa thực phẩm khỏi tủ lạnh (`DELETE /api/v1/available-ingredients/{ingredient_id}`). */
  remove(ingredientId) {
    const id = assertValidIngredientId(ingredientId)
    return http(`/available-ingredients/${id}`, { method: 'DELETE' })
  },
}
