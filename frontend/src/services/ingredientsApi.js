/**
 * @file services/ingredientsApi.js
 * @description Service quản lý Danh mục Nguyên liệu & Dinh dưỡng (`/api/v1/ingredients`).
 * Kết nối trọn bộ 5 endpoint của `backend/app/api/v1/endpoints/ingredients.py`.
 */
import { http } from './http'

function assertValidIngredientId(ingredientId) {
  const id = Number(ingredientId)
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Mã nguyên liệu (ingredient_id) không hợp lệ.')
  }
  return id
}

export const ingredientsApi = {
  /**
   * Tra cứu, tìm kiếm, lọc theo nhóm thực phẩm và phân trang (`GET /api/v1/ingredients`).
   */
  async list(params = {}) {
    const envelope = await http('/ingredients', { params, rawEnvelope: true })
    const items = Array.isArray(envelope?.data) ? envelope.data : []
    return {
      items,
      meta: envelope?.meta || {
        page: Number(params.page) || 1,
        limit: Number(params.limit) || 20,
        total_items: items.length,
        total_pages: 1,
      },
    }
  },

  /**
   * Xem chi tiết nguyên liệu và thành phần dinh dưỡng (`GET /api/v1/ingredients/{id}`).
   */
  get(ingredientId) {
    const id = assertValidIngredientId(ingredientId)
    return http(`/ingredients/${id}`)
  },

  /**
   * Thêm mới nguyên liệu vào danh mục (`POST /api/v1/ingredients`).
   */
  create(payload) {
    return http('/ingredients', { method: 'POST', body: payload })
  },

  /**
   * Cập nhật thông tin & dinh dưỡng nguyên liệu (`PUT /api/v1/ingredients/{id}`).
   */
  update(ingredientId, payload) {
    const id = assertValidIngredientId(ingredientId)
    return http(`/ingredients/${id}`, { method: 'PUT', body: payload })
  },

  /**
   * Xóa nguyên liệu khỏi danh mục (`DELETE /api/v1/ingredients/{id}`).
   */
  remove(ingredientId) {
    const id = assertValidIngredientId(ingredientId)
    return http(`/ingredients/${id}`, { method: 'DELETE' })
  },
}
