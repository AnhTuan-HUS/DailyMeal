/**
 * @file services/recommendationsApi.js
 * @description Service Gợi ý món ăn lẻ & Mâm cơm hoàn chỉnh cân bằng dinh dưỡng, kết nối trọn bộ 5 endpoint `/api/v1/recommendations`:
 *   - `POST /api/v1/recommendations/dishes` — Gợi ý danh sách món ăn cá nhân hóa
 *   - `POST /api/v1/recommendations/dishes/select` — Chốt 1 món ăn (lưu lịch sử & thêm đồ thiếu vào giỏ đi chợ)
 *   - `POST /api/v1/recommendations/meal-sets` — Gợi ý bộ 3 món (Mặn · Canh · Rau/Xào) theo RDA & ngân sách
 *   - `POST /api/v1/recommendations/meal-sets/details` — Xem chi tiết & chốt mâm cơm (lưu `meal_history` & tạo/cập nhật giỏ đi chợ)
 *   - `POST /api/v1/recommendations/meal-sets/swap` — Đổi riêng 1 vị trí (MAIN / SOUP / SIDE) giữ nguyên 2 món còn lại
 */
import { http } from './http'
import { normalizeRecipe } from './recipesApi'

/** Chuẩn hóa kết quả gợi ý 1 món ăn (`DishRecommendationOut`). */
function normalizeDishRecommendation(item) {
  if (!item) return null
  return {
    recipe: normalizeRecipe(item.recipe),
    missing_ingredients_count: Number(item.missing_ingredients_count ?? 0),
    available_ingredients_count: Number(item.available_ingredients_count ?? 0),
    missing_ingredients: Array.isArray(item.missing_ingredients) ? item.missing_ingredients : [],
  }
}

/** Chuẩn hóa đối tượng mâm cơm 3 món (`MealSetComboOut`) trả về từ Backend. */
export function normalizeMealSetCombo(combo) {
  if (!combo) return null
  return {
    combo_id: String(combo.combo_id || ''),
    title: String(combo.title || 'Mâm cơm gia đình'),
    tag: combo.tag || null,
    tag_color: combo.tag_color || '#4CAF50',
    total_cook_time_minutes: Number(combo.total_cook_time_minutes ?? 0),
    estimated_price: Number(combo.estimated_price ?? 0),
    nutrition_summary: combo.nutrition_summary || null,
    nutrition_target: combo.nutrition_target || null,
    nutrition_score:
      combo.nutrition_score !== undefined && combo.nutrition_score !== null
        ? Number(combo.nutrition_score)
        : null,
    nutrition_coverage: combo.nutrition_coverage || null,
    is_estimated: Boolean(combo.is_estimated),
    main_dish: normalizeRecipe(combo.main_dish),
    soup_dish: normalizeRecipe(combo.soup_dish),
    side_dish: normalizeRecipe(combo.side_dish),
    missing_ingredients_count: Number(combo.missing_ingredients_count ?? 0),
  }
}

export const recommendationsApi = {
  /**
   * Gợi ý món ăn lẻ theo hồ sơ gia đình, tủ lạnh và thời gian nấu (`POST /api/v1/recommendations/dishes`).
   *
   * @param {object} [filter]
   * @returns {Promise<Array>}
   */
  async recommendDishes(filter = {}) {
    const body = {
      use_available_only: Boolean(filter.use_available_only),
      limit: Math.min(20, Math.max(1, Number(filter.limit) || 5)),
    }
    if (Array.isArray(filter.profile_ids) && filter.profile_ids.length > 0) {
      body.profile_ids = filter.profile_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
    }
    if (filter.max_cook_time && Number(filter.max_cook_time) >= 5) {
      body.max_cook_time = Number(filter.max_cook_time)
    }
    if (filter.dish_type_id && Number(filter.dish_type_id) > 0) {
      body.dish_type_id = Number(filter.dish_type_id)
    }
    if (Array.isArray(filter.exclude_recipe_ids) && filter.exclude_recipe_ids.length > 0) {
      body.exclude_recipe_ids = filter.exclude_recipe_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
    }

    const items = await http('/recommendations/dishes', { method: 'POST', body })
    return (Array.isArray(items) ? items : []).map(normalizeDishRecommendation).filter(Boolean)
  },

  /**
   * Chốt một món ăn từ gợi ý, lưu lịch sử nấu ăn và tự động thêm nguyên liệu thiếu vào giỏ đi chợ
   * (`POST /api/v1/recommendations/dishes/select`).
   *
   * @param {{ recipe_id: number, servings?: number, auto_add_missing_to_shopping_list?: boolean, shopping_list_id?: number|null }} payload
   */
  selectDish(payload) {
    const body = {
      recipe_id: Number(payload.recipe_id),
      servings: Math.min(20, Math.max(1, Number(payload.servings) || 4)),
      auto_add_missing_to_shopping_list: payload.auto_add_missing_to_shopping_list !== false,
    }
    if (payload.shopping_list_id) body.shopping_list_id = Number(payload.shopping_list_id)
    return http('/recommendations/dishes/select', { method: 'POST', body })
  },

  /**
   * Gợi ý mâm cơm hoàn chỉnh 3 món (Mặn · Canh · Xào/Rau) theo dinh dưỡng & ngân sách
   * (`POST /api/v1/recommendations/meal-sets`).
   *
   * @param {object} [filter]
   * @returns {Promise<Array>}
   */
  async recommendMealSets(filter = {}) {
    const body = {
      person_count: Math.min(20, Math.max(1, Number(filter.person_count) || 4)),
      meal_type: filter.meal_type || 'DINNER',
      limit: Math.min(10, Math.max(1, Number(filter.limit) || 3)),
    }
    if (Array.isArray(filter.profile_ids) && filter.profile_ids.length > 0) {
      body.profile_ids = filter.profile_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
    }
    if (filter.budget !== undefined && filter.budget !== null && Number(filter.budget) >= 0) {
      body.budget = Number(filter.budget)
    }
    if (filter.max_cook_time && Number(filter.max_cook_time) >= 10) {
      body.max_cook_time = Number(filter.max_cook_time)
    }
    if (Array.isArray(filter.exclude_combo_ids) && filter.exclude_combo_ids.length > 0) {
      body.exclude_combo_ids = filter.exclude_combo_ids.map(String)
    }

    const combos = await http('/recommendations/meal-sets', { method: 'POST', body })
    return (Array.isArray(combos) ? combos : []).map(normalizeMealSetCombo).filter(Boolean)
  },

  /**
   * Chốt mâm cơm 3 món (tự động ghi nhận vào `meal_history` và thêm nguyên liệu thiếu vào giỏ đi chợ)
   * (`POST /api/v1/recommendations/meal-sets/details`).
   *
   * @param {{ combo_id: string, main_dish_id: number, soup_dish_id: number, side_dish_id: number, person_count?: number, auto_add_to_shopping_list?: boolean, shopping_list_id?: number|null }} payload
   */
  async selectMealSet(payload) {
    const body = {
      combo_id: String(payload.combo_id || `combo-${payload.main_dish_id}-${payload.soup_dish_id}-${payload.side_dish_id}`),
      main_dish_id: Number(payload.main_dish_id),
      soup_dish_id: Number(payload.soup_dish_id),
      side_dish_id: Number(payload.side_dish_id),
      person_count: Math.min(20, Math.max(1, Number(payload.person_count) || 4)),
      auto_add_to_shopping_list: payload.auto_add_to_shopping_list !== false,
    }
    if (payload.shopping_list_id) body.shopping_list_id = Number(payload.shopping_list_id)
    const data = await http('/recommendations/meal-sets/details', { method: 'POST', body })
    return normalizeMealSetCombo(data)
  },

  /**
   * Đổi riêng 1 món (`MAIN` / `SOUP` / `SIDE`) trong mâm cơm và tính lại dinh dưỡng + giá tiền
   * (`POST /api/v1/recommendations/meal-sets/swap`).
   *
   * @param {{ slot: 'MAIN'|'SOUP'|'SIDE', main_dish_id: number, soup_dish_id: number, side_dish_id: number, person_count?: number, profile_ids?: number[], budget?: number, max_cook_time?: number, meal_type?: string, exclude_recipe_ids?: number[] }} payload
   */
  async swapMealSetDish(payload) {
    const body = {
      slot: payload.slot,
      main_dish_id: Number(payload.main_dish_id),
      soup_dish_id: Number(payload.soup_dish_id),
      side_dish_id: Number(payload.side_dish_id),
      person_count: Math.min(20, Math.max(1, Number(payload.person_count) || 4)),
      meal_type: payload.meal_type || 'DINNER',
    }
    if (Array.isArray(payload.profile_ids) && payload.profile_ids.length > 0) {
      body.profile_ids = payload.profile_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
    }
    if (payload.budget !== undefined && payload.budget !== null && Number(payload.budget) >= 0) {
      body.budget = Number(payload.budget)
    }
    if (payload.max_cook_time && Number(payload.max_cook_time) >= 10) {
      body.max_cook_time = Number(payload.max_cook_time)
    }
    if (Array.isArray(payload.exclude_recipe_ids) && payload.exclude_recipe_ids.length > 0) {
      body.exclude_recipe_ids = payload.exclude_recipe_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
    }

    const data = await http('/recommendations/meal-sets/swap', { method: 'POST', body })
    return normalizeMealSetCombo(data)
  },
}
