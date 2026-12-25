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
