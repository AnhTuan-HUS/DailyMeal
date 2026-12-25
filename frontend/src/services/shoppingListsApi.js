/**
 * @file services/shoppingListsApi.js
 * @description Service quản lý Danh sách đi chợ & các mặt hàng kết nối trọn bộ 9 endpoint `/api/v1/shopping-lists`:
 *   - `GET /api/v1/shopping-lists` — Danh sách các đợt đi chợ
 *   - `POST /api/v1/shopping-lists` — Tạo danh sách mới
 *   - `GET /api/v1/shopping-lists/{id}` — Chi tiết danh sách kèm `items` & `grouped_by_stall`
 *   - `PUT /api/v1/shopping-lists/{id}` — Đổi tên danh sách
 *   - `DELETE /api/v1/shopping-lists/{id}` — Xóa cả danh sách
 *   - `POST /api/v1/shopping-lists/{id}/items` — Thêm nguyên liệu cần mua
 *   - `PUT /api/v1/shopping-lists/{id}/items/{ingredient_id}` — Sửa số lượng / đơn vị
 *   - `PATCH /api/v1/shopping-lists/{id}/items/{ingredient_id}/purchase` — Đánh dấu đã mua (+ tùy chọn cộng dồn tủ lạnh)
 *   - `DELETE /api/v1/shopping-lists/{id}/items/{ingredient_id}` — Xóa nguyên liệu khỏi danh sách
 */
import { http } from './http'

const INT32_MAX = 2147483647

/** Kiểm tra ID nguyên dương hợp lệ theo giới hạn INT32 của Backend. */
function assertValidId(value, label = 'ID') {
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0 || id > INT32_MAX) {
    throw new Error(`${label} không hợp lệ.`)
  }
  return id
}

/** Chuẩn hóa số lượng cần mua theo schema `ShoppingListItemCreate` (`0.01 - 99999999.99`). */
export function normalizePurchaseQty(raw, fallback = 1) {
  const num = Number(raw)
  if (!Number.isFinite(num) || num < 0.01) return fallback
  return Math.min(99999999.99, Math.round(num * 100) / 100)
}

/**
 * Tách chuỗi định lượng hiển thị (VD: `"300 g"`, `"2 quả"`, `"1 phần"`) thành `{ quantity, unit }`
 * tương thích schema `ShoppingListItemCreate` / `AvailableIngredientCreate`.
 *
 * @param {string|number} qtyText
 * @returns {{ quantity: number, unit: string }}
 */
export function parseQtyString(qtyText) {
  const raw = String(qtyText ?? '').trim()
  if (!raw) return { quantity: 1, unit: 'phần' }
  const match = raw.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/)
  if (match) {
    const num = Number(match[1].replace(',', '.'))
    const unit = String(match[2] || '').trim().slice(0, 30) || 'phần'
    return {
      quantity: normalizePurchaseQty(num, 1),
      unit,
    }
  }
  return { quantity: 1, unit: raw.slice(0, 30) || 'phần' }
}

/** Định dạng `{ quantity, unit }` thành chuỗi ngắn gọn cho giao diện (VD: `300 g`, `2 quả`). */
export function formatQtyDisplay(quantity, unit) {
  const num = Number(quantity)
  const numStr = Number.isFinite(num)
    ? Number.isInteger(num)
      ? String(num)
      : String(Number(num.toFixed(2)))
    : '1'
  const cleanUnit = String(unit || 'phần').trim() || 'phần'
  return `${numStr} ${cleanUnit}`
}

export const shoppingListsApi = {
  /** Lấy danh sách các đợt mua sắm (`GET /api/v1/shopping-lists`). */
  async list(params = {}) {
    const page = Number(params.page) || 1
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20))
    const query = { page, limit }
    if (params.q && String(params.q).trim()) query.q = String(params.q).trim()
    const envelope = await http('/shopping-lists', { params: query, rawEnvelope: true })
    const items = Array.isArray(envelope?.data) ? envelope.data : []
    return {
      items,
      meta: envelope?.meta || {
        page,
        limit,
        total_items: items.length,
        total_pages: 1,
      },
    }
  },

  /** Tạo mới một danh sách mua sắm (`POST /api/v1/shopping-lists`). */
  create({ list_name, items = [] }) {
    const cleanName = String(list_name || '').trim().slice(0, 150) || 'Sổ đi chợ gia đình'
    return http('/shopping-lists', {
      method: 'POST',
      body: {
        list_name: cleanName,
        items: Array.isArray(items)
          ? items.map(it => ({
              ingredient_id: assertValidId(it.ingredient_id, 'ingredient_id'),
              quantity: normalizePurchaseQty(it.quantity, 1),
              unit: String(it.unit || 'phần').trim().slice(0, 30) || 'phần',
            }))
          : [],
      },
    })
  },

  /** Xem chi tiết một danh sách mua sắm kèm mặt hàng và phân quầy (`GET /api/v1/shopping-lists/{id}`). */
  get(shoppingListId) {
    const id = assertValidId(shoppingListId, 'shopping_list_id')
    return http(`/shopping-lists/${id}`)
  },

  /** Đổi tên danh sách mua sắm (`PUT /api/v1/shopping-lists/{id}`). */
  update(shoppingListId, { list_name }) {
    const id = assertValidId(shoppingListId, 'shopping_list_id')
    const cleanName = String(list_name || '').trim().slice(0, 150)
    if (!cleanName) throw new Error('Tên danh sách mua sắm không được để trống.')
    return http(`/shopping-lists/${id}`, {
      method: 'PUT',
      body: { list_name: cleanName },
    })
  },

  /** Xóa toàn bộ một danh sách mua sắm (`DELETE /api/v1/shopping-lists/{id}`). */
  remove(shoppingListId) {
    const id = assertValidId(shoppingListId, 'shopping_list_id')
    return http(`/shopping-lists/${id}`, { method: 'DELETE' })
  },

  /** Thêm một nguyên liệu cần mua vào danh sách (`POST /api/v1/shopping-lists/{id}/items`). */
  addItem(shoppingListId, { ingredient_id, quantity, unit }) {
    const listId = assertValidId(shoppingListId, 'shopping_list_id')
    const ingId = assertValidId(ingredient_id, 'ingredient_id')
    return http(`/shopping-lists/${listId}/items`, {
      method: 'POST',
      body: {
        ingredient_id: ingId,
        quantity: normalizePurchaseQty(quantity, 1),
        unit: String(unit || 'phần').trim().slice(0, 30) || 'phần',
      },
    })
  },

  /** Chỉnh sửa số lượng hoặc đơn vị nguyên liệu cần mua (`PUT /api/v1/shopping-lists/{id}/items/{ingredient_id}`). */
  updateItem(shoppingListId, ingredientId, { quantity, unit } = {}) {
    const listId = assertValidId(shoppingListId, 'shopping_list_id')
    const ingId = assertValidId(ingredientId, 'ingredient_id')
    const body = {}
    if (quantity !== undefined) body.quantity = normalizePurchaseQty(quantity, 1)
    if (unit !== undefined) {
      const cleanUnit = String(unit).trim().slice(0, 30)
      if (cleanUnit) body.unit = cleanUnit
    }
    return http(`/shopping-lists/${listId}/items/${ingId}`, {
      method: 'PUT',
      body,
    })
  },

  /**
   * Đánh dấu trạng thái đã mua/chưa mua của mặt hàng (`PATCH /api/v1/shopping-lists/{id}/items/{ingredient_id}/purchase`).
   * Khi `auto_add_to_fridge = true` và `is_purchased = true`, Backend tự cộng dồn nguyên liệu vào tủ lạnh.
   */
  setPurchaseStatus(shoppingListId, ingredientId, { is_purchased, auto_add_to_fridge = false }) {
    const listId = assertValidId(shoppingListId, 'shopping_list_id')
    const ingId = assertValidId(ingredientId, 'ingredient_id')
    return http(`/shopping-lists/${listId}/items/${ingId}/purchase`, {
      method: 'PATCH',
      body: {
        is_purchased: Boolean(is_purchased),
        auto_add_to_fridge: Boolean(auto_add_to_fridge),
      },
    })
  },

  /** Xóa nguyên liệu khỏi danh sách mua sắm (`DELETE /api/v1/shopping-lists/{id}/items/{ingredient_id}`). */
  removeItem(shoppingListId, ingredientId) {
    const listId = assertValidId(shoppingListId, 'shopping_list_id')
    const ingId = assertValidId(ingredientId, 'ingredient_id')
    return http(`/shopping-lists/${listId}/items/${ingId}`, { method: 'DELETE' })
  },
}
