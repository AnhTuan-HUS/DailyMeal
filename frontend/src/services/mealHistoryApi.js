/**
 * @file services/mealHistoryApi.js
 * @description Service giao tiếp với API Lịch sử bữa ăn đã nấu (`/api/v1/meal-history`):
 * lấy danh sách mâm cơm đã nấu từ PostgreSQL, ghi nhận bữa ăn (kể cả ngày đã qua)
 * và xóa bản ghi lịch sử thuộc tài khoản đang đăng nhập.
 */
import { http } from './http'

/**
 * Chuẩn hóa một món ăn nằm trong bản ghi lịch sử bữa ăn từ Backend (`MealHistoryRecipeOut`).
 *
 * @param {object} raw - Dữ liệu món ăn thô từ API.
 * @returns {{
 *   recipe_id: number,
 *   recipe_name: string,
 *   image_url: string | null,
 *   cooking_time: number | null,
 *   dish_type_id: number | null,
 * }}
 */
function normalizeHistoryRecipe(raw) {
  return {
    recipe_id: Number(raw?.recipe_id ?? raw?.id ?? 0) || 0,
    recipe_name: String(raw?.recipe_name ?? raw?.name ?? 'Món ăn').trim() || 'Món ăn',
    image_url: raw?.image_url || null,
    cooking_time: raw?.cooking_time !== null && raw?.cooking_time !== undefined
      ? Number(raw.cooking_time) || null
      : null,
    dish_type_id: raw?.dish_type_id !== null && raw?.dish_type_id !== undefined
      ? Number(raw.dish_type_id) || null
      : null,
  }
}

/**
 * Chuẩn hóa một bản ghi lịch sử mâm cơm từ Backend (`MealHistoryOut`).
 *
 * @param {object} raw - Đối tượng lịch sử thô từ API.
 * @returns {{
 *   history_id: number,
 *   meal_name: string,
 *   cooked_at: string,
 *   total_kcal: number,
 *   estimated_cost: number,
 *   recipes: Array<ReturnType<typeof normalizeHistoryRecipe>>,
 * }}
 */
export function normalizeMealHistoryRecord(raw) {
  const recipes = Array.isArray(raw?.recipes) ? raw.recipes.map(normalizeHistoryRecipe) : []
  return {
    history_id: Number(raw?.history_id ?? raw?.id ?? 0) || 0,
    meal_name: String(raw?.meal_name || 'Mâm cơm gia đình').trim() || 'Mâm cơm gia đình',
    cooked_at: raw?.cooked_at || new Date().toISOString(),
    total_kcal: Number(raw?.total_kcal ?? 0) || 0,
    estimated_cost: Number(raw?.estimated_cost ?? 0) || 0,
    recipes,
  }
}

export const mealHistoryApi = {
  /**
   * Lấy danh sách lịch sử bữa ăn đã nấu của người dùng hiện tại (`GET /api/v1/meal-history`).
   *
   * @param {{
   *   days?: number,
   *   from_date?: string,
   *   to_date?: string,
   *   q?: string,
   *   page?: number,
   *   limit?: number,
   * }} [params] - Bộ lọc thời gian, từ khóa tên món và phân trang.
   * @returns {Promise<{ items: Array<ReturnType<typeof normalizeMealHistoryRecord>>, meta: object | null }>}
   */
  async list(params = {}) {
    const query = {
      page: Math.max(1, Number(params.page) || 1),
      limit: Math.min(100, Math.max(1, Number(params.limit) || 50)),
    }
    if (params.days !== undefined && params.days !== null) {
      query.days = Math.min(365, Math.max(1, Number(params.days) || 30))
    }
    if (params.from_date) query.from_date = params.from_date
    if (params.to_date) query.to_date = params.to_date
    if (params.q && String(params.q).trim()) query.q = String(params.q).trim()

    const envelope = await http('/meal-history', {
      params: query,
      rawEnvelope: true,
    })
    const rawList = Array.isArray(envelope?.data) ? envelope.data : []
    return {
      items: rawList.map(normalizeMealHistoryRecord),
      meta: envelope?.meta || null,
    }
  },

  /**
   * Lưu một mâm cơm đã nấu lên Backend (`POST /api/v1/meal-history`).
   * Backend hỗ trợ chống trùng lặp tự nhiên (idempotent) nếu trùng ngày, tên bữa và tập `recipe_ids`,
   * đồng thời từ chối ngày `cooked_at` ở tương lai.
   *
   * @param {{
   *   meal_name: string,
   *   cooked_at?: string,
   *   recipe_ids: number[],
   * }} payload - Thông tin mâm cơm cần lưu.
   * @returns {Promise<ReturnType<typeof normalizeMealHistoryRecord>>}
   */
  async create(payload) {
    const cleanIds = Array.from(
      new Set(
        (Array.isArray(payload?.recipe_ids) ? payload.recipe_ids : [])
          .map(Number)
          .filter(id => Number.isInteger(id) && id > 0)
      )
    ).slice(0, 15)

    const body = {
      meal_name: String(payload?.meal_name || 'Mâm cơm gia đình').trim().slice(0, 200),
      recipe_ids: cleanIds,
    }
    if (payload?.cooked_at) {
      body.cooked_at = payload.cooked_at
    }

    const data = await http('/meal-history', {
      method: 'POST',
      body,
    })
    return normalizeMealHistoryRecord(data)
  },

  /**
   * Xóa một bản ghi lịch sử bữa ăn của chính người dùng (`DELETE /api/v1/meal-history/{history_id}`).
   *
   * @param {number} historyId - Mã bản ghi lịch sử cần xóa.
   * @returns {Promise<{ history_id: number }>}
   */
  async remove(historyId) {
    const id = Number(historyId)
    return http(`/meal-history/${id}`, {
      method: 'DELETE',
    })
  },
}
