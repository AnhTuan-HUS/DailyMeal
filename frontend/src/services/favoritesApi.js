/**
 * @file services/favoritesApi.js
 * @description Service quản lý Món ăn yêu thích kết nối trực tiếp với Backend `/api/v1/favorites`:
 *   - `GET /api/v1/favorites` — Lấy danh sách món đã lưu (có phân trang, mới nhất trước).
 *   - `POST /api/v1/favorites/{recipe_id}` — Lưu công thức vào danh sách yêu thích.
 *   - `DELETE /api/v1/favorites/{recipe_id}` — Bỏ lưu công thức khỏi danh sách yêu thích.
 */
import { http } from './http'
import { normalizeRecipe } from './recipesApi'

const INT32_MAX = 2147483647

/** Kiểm tra và chuẩn hóa mã công thức `recipe_id` hợp lệ theo giới hạn INT32 của Backend. */
function assertValidRecipeId(recipeId) {
  const id = Number(recipeId)
  if (!Number.isInteger(id) || id <= 0 || id > INT32_MAX) {
    throw new Error('Mã công thức món ăn (recipe_id) không hợp lệ.')
  }
  return id
}

/** Chuẩn hóa bản ghi `FavoriteRecipeOut` từ Backend kèm đối tượng `recipe` đã chuẩn hóa cho UI. */
function normalizeFavoriteItem(item) {
  if (!item) return null
  const recipe = item.recipe ? normalizeRecipe(item.recipe) : null
  const recipeId = Number(item.recipe_id ?? recipe?.id)
  if (!Number.isFinite(recipeId) || recipeId <= 0) return null
  return {
    recipe_id: recipeId,
    created_at: item.created_at || null,
    savedAt: item.created_at ? new Date(item.created_at).getTime() : Date.now(),
    recipe,
  }
}

export const favoritesApi = {
  /**
   * Lấy danh sách món ăn yêu thích của người dùng hiện tại (`GET /api/v1/favorites`).
   *
   * @param {{ page?: number, limit?: number }} [params]
   * @returns {Promise<{ items: Array, meta: object }>}
   */
  async list(params = {}) {
    const page = Number(params.page) || 1
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 100))
    const envelope = await http('/favorites', {
      params: { page, limit },
      rawEnvelope: true,
    })
    const rawItems = Array.isArray(envelope?.data) ? envelope.data : []
    return {
      items: rawItems.map(normalizeFavoriteItem).filter(Boolean),
      meta: envelope?.meta || {
        page,
        limit,
        total_items: rawItems.length,
        total_pages: 1,
      },
    }
  },

  /**
   * Thêm một công thức món ăn vào danh sách yêu thích (`POST /api/v1/favorites/{recipe_id}`).
   *
   * @param {number} recipeId
   * @returns {Promise<object|null>}
   */
  async add(recipeId) {
    const id = assertValidRecipeId(recipeId)
    const data = await http(`/favorites/${id}`, { method: 'POST' })
    return normalizeFavoriteItem(data)
  },

  /**
   * Xóa một công thức món ăn khỏi danh sách yêu thích (`DELETE /api/v1/favorites/{recipe_id}`).
   *
   * @param {number} recipeId
   * @returns {Promise<null>}
   */
  remove(recipeId) {
    const id = assertValidRecipeId(recipeId)
    return http(`/favorites/${id}`, { method: 'DELETE' })
  },
}
