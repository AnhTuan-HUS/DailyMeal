/**
 * @file utils/date.js
 * @description Tiện ích tính toán ngày tháng cho Thực đơn tuần (tách riêng ngoài file Component
 * để tuân thủ quy tắc Fast Refresh `react/only-export-components` của `oxlint`).
 */

function getMondayForOffset(weekOffset = 0) {
  const now = new Date()
  const dayOfWeek = now.getDay() // 0=CN, 1=T2, ..., 6=T7
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(now.getDate() - ((dayOfWeek + 6) % 7) + weekOffset * 7)
  return monday
}

/**
 * Tính mã tuần chuẩn `YYYY-MM-DD` (ngày Thứ Hai) tương ứng với `weekOffset` (`0` = tuần hiện tại).
 */
export function getWeekKey(weekOffset = 0) {
  const monday = getMondayForOffset(weekOffset)
  const y = monday.getFullYear()
  const m = String(monday.getMonth() + 1).padStart(2, '0')
  const d = String(monday.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Tính danh sách 7 chuỗi ngày/tháng (`DD/MM`) từ Thứ Hai đến Chủ Nhật theo độ lệch tuần `weekOffset`.
 */
export function getWeekDates(weekOffset = 0) {
  const monday = getMondayForOffset(weekOffset)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

/**
 * Tính danh sách 7 chuỗi ngày/tháng (`DD/MM`) từ Thứ Hai đến Chủ Nhật của tuần hiện tại.
 */
export function getCurrentWeekDates() {
  return getWeekDates(0)
}

/**
 * Trả về chuỗi ngày cục bộ dạng `YYYY-MM-DD` (không lệch múi giờ UTC).
 *
 * @param {Date} [date=new Date()] - Đối tượng ngày cần định dạng.
 * @returns {string} Chuỗi ngày `YYYY-MM-DD`.
 */
export function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Tính chuỗi ngày lịch `YYYY-MM-DD` từ mã tuần `weekKey` (Thứ Hai `YYYY-MM-DD`) và chỉ số ngày `0..6`.
 *
 * @param {string} weekKey - Mã tuần dạng `YYYY-MM-DD` ứng với Thứ Hai.
 * @param {number} dayIndex - Chỉ số ngày trong tuần (`0` = Thứ Hai .. `6` = Chủ Nhật).
 * @returns {string | null} Chuỗi ngày `YYYY-MM-DD` hoặc `null` nếu `weekKey` không hợp lệ.
 */
export function getCalendarDateForWeekDay(weekKey, dayIndex) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(weekKey || '').trim())
  if (!match) return null
  const idx = Number(dayIndex)
  if (!Number.isInteger(idx) || idx < 0 || idx > 6) return null
  const base = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(base.getTime())) return null
  base.setDate(base.getDate() + idx)
  return getLocalDateStr(base)
}

/**
 * Quy đổi một chuỗi ngày lịch `YYYY-MM-DD` bất kỳ về `{ weekKey, dayIdx }`:
 *   - `weekKey`: ngày Thứ Hai đầu tuần dạng `YYYY-MM-DD`
 *   - `dayIdx`: chỉ số thứ trong tuần (`0` = Thứ Hai .. `6` = Chủ Nhật)
 *
 * @param {string} dateStr - Chuỗi ngày `YYYY-MM-DD`.
 * @returns {{ weekKey: string, dayIdx: number } | null}
 */
export function getWeekKeyAndDayIndex(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim())
  if (!match) return null
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(dt.getTime())) return null
  const dayIdx = (dt.getDay() + 6) % 7 // 0=T2 .. 6=CN
  const monday = new Date(dt)
  monday.setDate(dt.getDate() - dayIdx)
  return { weekKey: getLocalDateStr(monday), dayIdx }
}
