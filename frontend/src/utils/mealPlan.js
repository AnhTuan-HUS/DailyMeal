/**
 * @file utils/mealPlan.js
 * @description Tiện ích chuẩn hóa cấu trúc các bữa ăn (Sáng / Trưa / Tối) trong thực đơn tuần.
 * Hỗ trợ tương thích ngược giữa định dạng cũ (`number | null` — 1 món/bữa) và định dạng mới
 * (`Array<{ id: number, role: 'breakfast'|'main'|'soup'|'side' }>` — nhiều món trong một mâm cơm).
 */

export const MEAL_ROLE_LABELS = {
  breakfast: 'Món ăn sáng',
  main: 'Món chính',
  soup: 'Món canh',
  side: 'Món phụ',
}

/**
 * Chuẩn hóa một ô bữa ăn (`breakfast` | `lunch` | `dinner`) về mảng phần tử `{ id, role }` đồng nhất.
 *
 * @param {number|object|Array|null|undefined} slotValue - Giá trị lưu trong `weekPlan[dayIdx][mealKey]`.
 * @param {'breakfast'|'lunch'|'dinner'} [mealKey='lunch'] - Khóa bữa ăn để gán vai trò mặc định nếu thiếu.
 * @returns {Array<{ id: number, role: string }>}
 */
export function normalizeMealSlot(slotValue, mealKey = 'lunch') {
  if (slotValue === null || slotValue === undefined) return []

  const defaultRoleForIndex = idx => {
    if (mealKey === 'breakfast') return 'breakfast'
    if (idx === 0) return 'main'
    if (idx === 1) return 'soup'
    return 'side'
  }

  if (typeof slotValue === 'number' && Number.isFinite(slotValue) && slotValue > 0) {
    return [{ id: slotValue, role: defaultRoleForIndex(0) }]
  }

  if (Array.isArray(slotValue)) {
    const out = []
    const seen = new Set()
    slotValue.forEach((entry, idx) => {
      const id =
        typeof entry === 'number'
          ? entry
          : typeof entry === 'object' && entry !== null
            ? Number(entry.id ?? entry.recipe_id)
            : NaN
      if (!Number.isFinite(id) || id <= 0 || seen.has(id)) return
      seen.add(id)
      const role =
        typeof entry === 'object' && entry?.role
          ? String(entry.role)
          : defaultRoleForIndex(out.length || idx)
      out.push({ id, role })
    })
    return out
  }

  if (typeof slotValue === 'object') {
    const id = Number(slotValue.id ?? slotValue.recipe_id)
    if (Number.isFinite(id) && id > 0) {
      return [{ id, role: String(slotValue.role || defaultRoleForIndex(0)) }]
    }
  }

  return []
}

/** Trích xuất danh sách `recipe_id` hợp lệ từ một ô bữa ăn (bất kể dạng cũ hay mảng nhiều món). */
export function getSlotDishIds(slotValue) {
  return normalizeMealSlot(slotValue).map(entry => entry.id)
}

/** Trích xuất `recipe_id` đại diện đầu tiên của một ô bữa ăn (hoặc `null` nếu bữa đang trống). */
export function getPrimarySlotDishId(slotValue) {
  const ids = getSlotDishIds(slotValue)
  return ids.length > 0 ? ids[0] : null
}

/** Lấy nhãn tiếng Việt hiển thị của vai trò món trong mâm cơm. */
export function getMealRoleLabel(role, mealKey = 'lunch') {
  if (role && MEAL_ROLE_LABELS[role]) return MEAL_ROLE_LABELS[role]
  return mealKey === 'breakfast' ? MEAL_ROLE_LABELS.breakfast : MEAL_ROLE_LABELS.main
}
