/**
 * @file utils/servings.js
 * @description Tiện ích chuẩn hóa số người ăn (`1..20`) và quy đổi định lượng nguyên liệu
 * của món ăn theo số người dùng lựa chọn (từ trang Lên thực đơn sang Đi chợ & Vào bếp),
 * khớp chính xác với công thức nhân khẩu phần của Backend (`scale = targetServings / baseServings`).
 */

export const MIN_SERVINGS = 1
export const MAX_SERVINGS = 20

/**
 * Ép kiểu và giới hạn số người ăn hợp lệ trong khoảng `[1, 20]`.
 *
 * @param {number | string | null | undefined} value - Giá trị số người ăn đầu vào.
 * @param {number} [fallback=1] - Giá trị dự phòng nếu đầu vào không hợp lệ.
 * @returns {number} Số người ăn nguyên dương hợp lệ.
 */
export function clampServings(value, fallback = 1) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < MIN_SERVINGS) {
    return Math.max(MIN_SERVINGS, Math.min(MAX_SERVINGS, Math.round(Number(fallback) || 1)))
  }
  return Math.max(MIN_SERVINGS, Math.min(MAX_SERVINGS, Math.round(parsed)))
}

/**
 * Tính hệ số nhân định lượng giữa số người mục tiêu và khẩu phần gốc của công thức.
 *
 * @param {object | null | undefined} dish - Công thức món ăn.
 * @param {number | null | undefined} targetServings - Số người ăn mong muốn.
 * @returns {number} Hệ số quy đổi dương (`1` nếu không cần đổi).
 */
export function getServingsScale(dish, targetServings) {
  const target = Number(targetServings)
  if (!Number.isFinite(target) || target <= 0) return 1
  const base = Number(dish?.servings) > 0 ? Number(dish.servings) : 1
  return target / base
}

/**
 * Quy đổi và làm tròn khối lượng/số lượng nguyên liệu cho gọn đẹp khi hiển thị và đi chợ.
 *
 * @param {number | string} quantity - Định lượng gốc trong công thức.
 * @param {number} scale - Hệ số nhân (`targetServings / baseServings`).
 * @returns {number | null} Giá trị đã quy đổi hoặc `null` nếu không hợp lệ.
 */
export function scaleQuantityValue(quantity, scale = 1) {
  const num = Number(quantity)
  if (!Number.isFinite(num) || num <= 0) return null
  const scaled = num * (Number.isFinite(scale) && scale > 0 ? scale : 1)
  if (scaled >= 100) return Math.round(scaled)
  if (scaled >= 10) return Math.round(scaled * 10) / 10
  return Math.round(scaled * 100) / 100
}

/**
 * Định dạng số lượng đã quy đổi thành chuỗi gọn (bỏ `.0` thừa).
 *
 * @param {number | string | null | undefined} val - Giá trị số lượng.
 * @returns {string} Chuỗi định dạng sạch.
 */
export function formatScaledQuantity(val) {
  const num = Number(val)
  if (!Number.isFinite(num) || num <= 0) return ''
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)))
}

/**
 * Nhân tỷ lệ số lượng mở đầu trong một dòng nguyên liệu dạng chuỗi (VD: `"300 g Thịt ba chỉ"`).
 * Giữ nguyên những dòng không có định lượng số rõ ràng (VD: `"Gia vị vừa ăn"`).
 *
 * @param {string} lineText - Chuỗi mô tả nguyên liệu.
 * @param {number} scale - Hệ số quy đổi khẩu phần.
 * @returns {string} Chuỗi nguyên liệu sau khi quy đổi.
 */
export function scaleIngredientText(lineText, scale = 1) {
  const text = String(lineText || '').trim()
  if (!text || !Number.isFinite(scale) || Math.abs(scale - 1) < 0.001) return text

  const match = text.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/)
  if (!match) return text

  const rawNum = Number(match[1].replace(',', '.'))
  const scaled = scaleQuantityValue(rawNum, scale)
  if (scaled === null) return text
  const rest = match[2] ? ` ${match[2].trim()}` : ''
  return `${formatScaledQuantity(scaled)}${rest}`
}

/**
 * Trả về danh sách nguyên liệu đã quy đổi theo `targetServings` ở định dạng sẵn sàng truyền cho
 * `addBulkIngredients` (ưu tiên `rawIngredients` từ PostgreSQL, fallback sang `ingredients`).
 *
 * @param {object | null | undefined} dish - Công thức món ăn.
 * @param {number | null | undefined} targetServings - Số người ăn cần tính định lượng.
 * @returns {Array<object | string>} Mảng nguyên liệu đã nhân khẩu phần.
 */
export function getScaledRawIngredients(dish, targetServings) {
  if (!dish) return []
  const scale = getServingsScale(dish, targetServings)

  if (Array.isArray(dish.rawIngredients) && dish.rawIngredients.length > 0) {
    return dish.rawIngredients.map(ri => {
      if (!ri || typeof ri !== 'object') return ri
      const scaledQty = scaleQuantityValue(ri.quantity, scale)
      return {
        ...ri,
        quantity: scaledQty !== null ? scaledQty : ri.quantity,
      }
    })
  }

  if (Array.isArray(dish.ingredients) && dish.ingredients.length > 0) {
    return dish.ingredients.map(entry => {
      if (typeof entry === 'string') return scaleIngredientText(entry, scale)
      if (entry && typeof entry === 'object') {
        const scaledQty = scaleQuantityValue(entry.quantity, scale)
        return {
          ...entry,
          quantity: scaledQty !== null ? scaledQty : entry.quantity,
        }
      }
      return entry
    })
  }

  return []
}

/**
 * Chuẩn hóa danh sách nguyên liệu đã quy đổi theo số người ăn để hiển thị trên giao diện
 * (Vào bếp, Modal xem nhanh công thức).
 *
 * @param {object | null | undefined} dish - Công thức món ăn.
 * @param {number | null | undefined} targetServings - Số người ăn cần tính định lượng.
 * @returns {Array<{ idx: number, name: string, qtyLabel: string, displayText: string, raw: object | string }>}
 */
export function buildScaledIngredientEntries(dish, targetServings) {
  const scaledList = getScaledRawIngredients(dish, targetServings)
  return scaledList
    .map((entry, idx) => {
      let name = ''
      let qtyLabel = ''
      let displayText = ''

      if (typeof entry === 'string') {
        displayText = entry.trim()
        const m = displayText.match(/^([\d.,/]+\s*\S+)\s+(.+)$/)
        if (m) {
          qtyLabel = m[1].trim()
          name = m[2].trim()
        } else {
          name = displayText
        }
      } else if (entry && typeof entry === 'object') {
        name = String(entry.ingredient_name || entry.name || '').trim()
        const q = formatScaledQuantity(entry.quantity)
        const u = String(entry.unit || '').trim()
        qtyLabel = [q, u].filter(Boolean).join(' ')
        displayText = [qtyLabel, name].filter(Boolean).join(' ')
      }

      if (!name && !displayText) return null
      return {
        idx,
        name: name || displayText,
        qtyLabel,
        displayText: displayText || name,
        raw: entry,
      }
    })
    .filter(Boolean)
}
