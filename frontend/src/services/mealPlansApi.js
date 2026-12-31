/**
 * @file services/mealPlansApi.js
 * @description Service quản lý Kế hoạch thực đơn ngày & tuần kết nối đủ 4 endpoint `/api/v1/meal-plans`:
 *   - `GET    /api/v1/meal-plans?from_date&to_date` — Lấy kế hoạch thực đơn theo khoảng ngày (tối đa 31 ngày)
 *   - `PUT    /api/v1/meal-plans/days/{plan_date}` — Lưu / cập nhật thực đơn & `servings` của 1 ngày
 *   - `PUT    /api/v1/meal-plans/week`             — Lưu / đồng bộ hàng loạt thực đơn cả tuần trong 1 transaction
 *   - `DELETE /api/v1/meal-plans/days/{plan_date}` — Xóa thực đơn cả ngày hoặc 1 bữa (`?meal_type=...`)
 */
import { http } from './http'
import { DISH_TYPE_TO_UI_GROUP, sanitizeFoodImageUrl } from './recipesApi'
import { normalizeMealSlot } from '@/utils/mealPlan'
import { clampServings } from '@/utils/servings'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const INT32_MAX = 2147483647
const VALID_MEAL_TYPES = new Set(['breakfast', 'lunch', 'dinner'])
const VALID_DISH_ROLES = new Set(['breakfast', 'main', 'soup', 'side'])

/** Kiểm tra chuỗi ngày `YYYY-MM-DD` hợp lệ trước khi gửi lên FastAPI. */
function assertValidDateStr(raw, label = 'plan_date') {
  const clean = String(raw || '').trim()
  if (!DATE_RE.test(clean)) {
    throw new Error(`${label} phải có định dạng YYYY-MM-DD.`)
  }
  return clean
}

/** Chuẩn hóa `dish_role` về đúng 1 trong 4 giá trị hợp lệ của schema `DishRole`. */
function normalizeDishRole(role, mealKey, index = 0) {
  const clean = String(role || '').trim().toLowerCase()
  if (VALID_DISH_ROLES.has(clean)) return clean
  if (mealKey === 'breakfast') return 'breakfast'
  if (index === 0) return 'main'
  if (index === 1) return 'soup'
  return 'side'
}

/**
 * Chuyển một ô bữa ăn frontend (`number | null | Array<{ id, role }>`) sang mảng `MealPlanSlotItemIn`
 * đúng chuẩn Pydantic (`recipe_id` nguyên dương INT32, không trùng lặp, tối đa 12 món).
 *
 * @param {number|object|Array|null|undefined} slotValue
 * @param {'breakfast'|'lunch'|'dinner'} mealKey
 * @returns {Array<{ recipe_id: number, dish_role: string }>}
 */
export function buildMealPlanSlotPayload(slotValue, mealKey) {
  const entries = normalizeMealSlot(slotValue, mealKey)
  const out = []
  const seen = new Set()
  entries.forEach((entry, idx) => {
    const id = Number(entry?.id)
    if (!Number.isInteger(id) || id <= 0 || id > INT32_MAX || seen.has(id)) return
    seen.add(id)
    if (out.length < 12) {
      out.push({
        recipe_id: id,
        dish_role: normalizeDishRole(entry?.role, mealKey, out.length || idx),
      })
    }
  })
  return out
}

/**
 * Tạo bản ghi món ăn rút gọn từ `MealPlanSlotItemOut` trả về bởi Backend để hiển thị tức thì
 * trên UI trước khi tiến trình nền tải đầy đủ nguyên liệu & hướng dẫn từ `/api/v1/recipes/{id}`.
 *
 * @param {object} item - Phần tử `MealPlanSlotItemOut`.
 * @returns {object|null}
 */
export function mapPlanSlotItemToLiteDish(item) {
  const id = Number(item?.recipe_id)
  if (!Number.isInteger(id) || id <= 0) return null
  const kcal = Number(item?.calories)
  const cookMins = Number(item?.cook_time_minutes)
  const dishTypeId = Number(item?.dish_type_id) || null
  const dishTypeCode =
    dishTypeId === 1
      ? 'main'
      : dishTypeId === 2
        ? 'soup'
        : dishTypeId === 3
          ? 'side'
          : dishTypeId === 4
            ? 'staple'
            : dishTypeId === 5
              ? 'appetizer_condiment'
              : dishTypeId === 6
                ? 'dessert'
                : 'main'

  return {
    id,
    name: String(item.recipe_name || `Món #${id}`).trim(),
    img: sanitizeFoodImageUrl(item.image_url, id),
    time: Number.isFinite(cookMins) && cookMins > 0 ? Math.round(cookMins) : 25,
    cal: Number.isFinite(kcal) && kcal > 0 ? `${Math.round(kcal)} kcal` : '350 kcal',
    kcal: Number.isFinite(kcal) && kcal > 0 ? Math.round(kcal) : 0,
    type: DISH_TYPE_TO_UI_GROUP[dishTypeCode] || 'man',
    dishTypeId,
    dishTypeCode,
    servings: 1,
    ingredients: [],
    rawSteps: [],
    _isLitePlanItem: true,
  }
}

export const mealPlansApi = {
  /**
   * Lấy kế hoạch thực đơn của người dùng hiện tại trong khoảng ngày `[fromDate, toDate]`
   * (`GET /api/v1/meal-plans`). Mặc định trả tuần hiện tại T2..CN theo UTC+7.
   *
   * @param {{ fromDate?: string, toDate?: string }} [params]
   * @returns {Promise<{ from_date: string, to_date: string, days: Array }>}
   */
  async getRange({ fromDate, toDate } = {}) {
    const query = {}
    if (fromDate) query.from_date = assertValidDateStr(fromDate, 'from_date')
    if (toDate) query.to_date = assertValidDateStr(toDate, 'to_date')
    const data = await http('/meal-plans', {
      params: Object.keys(query).length > 0 ? query : undefined,
    })
    return {
      from_date: data?.from_date || fromDate || '',
      to_date: data?.to_date || toDate || '',
      days: Array.isArray(data?.days) ? data.days : [],
    }
  },

  /**
   * Lưu hoặc cập nhật thực đơn & `servings` của 1 ngày cụ thể (`PUT /api/v1/meal-plans/days/{plan_date}`).
   * Chỉ gửi những trường được truyền vào (`breakfast`, `lunch`, `dinner`, `servings`).
   *
   * @param {string} planDate - Ngày dạng `YYYY-MM-DD`.
   * @param {{ servings?: number, breakfast?: Array, lunch?: Array, dinner?: Array }} payload
   * @returns {Promise<object>}
   */
  async upsertDay(planDate, payload = {}) {
    const dateKey = assertValidDateStr(planDate, 'plan_date')
    const body = {}
    if (payload.servings !== undefined && payload.servings !== null) {
      body.servings = clampServings(payload.servings, 1)
    }
    if (payload.breakfast !== undefined) {
      body.breakfast = buildMealPlanSlotPayload(payload.breakfast, 'breakfast')
    }
    if (payload.lunch !== undefined) {
      body.lunch = buildMealPlanSlotPayload(payload.lunch, 'lunch')
    }
    if (payload.dinner !== undefined) {
      body.dinner = buildMealPlanSlotPayload(payload.dinner, 'dinner')
    }
    return http(`/meal-plans/days/${dateKey}`, { method: 'PUT', body })
  },

  /**
   * Lưu hoặc đồng bộ hàng loạt thực đơn cả tuần trong 1 transaction (`PUT /api/v1/meal-plans/week`).
   *
   * @param {{ fromDate: string, toDate: string, replaceRange?: boolean, days: Array<{ plan_date: string, servings?: number, breakfast?: Array, lunch?: Array, dinner?: Array }> }} params
   * @returns {Promise<{ from_date: string, to_date: string, days: Array }>}
   */
  async upsertWeek({ fromDate, toDate, replaceRange = true, days = [] }) {
    const fromStr = assertValidDateStr(fromDate, 'from_date')
    const toStr = assertValidDateStr(toDate, 'to_date')
    const formattedDays = (Array.isArray(days) ? days : [])
      .filter(d => d?.plan_date && DATE_RE.test(String(d.plan_date)))
      .map(d => ({
        plan_date: String(d.plan_date),
        servings: clampServings(d.servings ?? 1, 1),
        breakfast: buildMealPlanSlotPayload(d.breakfast, 'breakfast'),
        lunch: buildMealPlanSlotPayload(d.lunch, 'lunch'),
        dinner: buildMealPlanSlotPayload(d.dinner, 'dinner'),
      }))

    const data = await http('/meal-plans/week', {
      method: 'PUT',
      body: {
        from_date: fromStr,
        to_date: toStr,
        replace_range: Boolean(replaceRange),
        days: formattedDays,
      },
    })
    return {
      from_date: data?.from_date || fromStr,
      to_date: data?.to_date || toStr,
      days: Array.isArray(data?.days) ? data.days : [],
    }
  },

  /**
   * Xóa thực đơn cả ngày hoặc 1 bữa cụ thể (`DELETE /api/v1/meal-plans/days/{plan_date}`).
   *
   * @param {string} planDate - Ngày dạng `YYYY-MM-DD`.
   * @param {'breakfast'|'lunch'|'dinner'|null} [mealType=null] - Bữa cần xóa; bỏ trống để xóa cả ngày.
   * @returns {Promise<{ plan_date: string, meal_type: string|null, deleted_count: number }>}
   */
  async deleteDay(planDate, mealType = null) {
    const dateKey = assertValidDateStr(planDate, 'plan_date')
    const params = {}
    if (mealType && VALID_MEAL_TYPES.has(mealType)) {
      params.meal_type = mealType
    }
    return http(`/meal-plans/days/${dateKey}`, {
      method: 'DELETE',
      params: Object.keys(params).length > 0 ? params : undefined,
    })
  },
}
