/**
 * @file utils/date.js
 * @description Tiện ích tính toán ngày tháng cho Thực đơn tuần (tách riêng ngoài file Component
 * để tuân thủ quy tắc Fast Refresh `react/only-export-components` của `oxlint`).
 */

/**
 * Tính danh sách 7 chuỗi ngày/tháng (`DD/MM`) từ Thứ Hai đến Chủ Nhật của tuần hiện tại.
 *
 * Đầu vào: Không có.
 * Đầu ra: Array<string> — Mảng 7 chuỗi ngày định dạng `DD/MM`.
 */
export function getCurrentWeekDates() {
  const now = new Date()
  const dayOfWeek = now.getDay() // 0=CN, 1=T2, ..., 6=T7
  const monday = new Date(now)
  monday.setDate(now.getDate() - ((dayOfWeek + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}
