/**
 * @file utils/uiScale.js
 * @description Cơ chế tự động đồng bộ tỷ lệ khung hình (Viewport UI Scaling) giữa các thiết bị.
 * Giữ bố cục chuẩn theo độ rộng thiết kế `DESIGN_WIDTH = 1536px` (tương ứng màn 1920px @ 125% Windows Scaling),
 * tự động thu phóng mượt mà khi mở trên màn hình có độ phân giải hoặc tỷ lệ DPI khác nhau.
 */

const DESIGN_WIDTH = 1536   // Độ rộng tham chiếu chuẩn (CSS px)
const MIN_VIEWPORT = 1024   // Ngưỡng tối thiểu áp dụng zoom; nhỏ hơn ngưỡng này ưu tiên chế độ Mobile/Tablet Responsive
const MIN_ZOOM = 0.8
const MAX_ZOOM = 1.6

/**
 * Tính toán hệ số thu phóng `zoom` dựa trên độ rộng cửa sổ trình duyệt hiện tại
 * và cập nhật biến CSS `--ui-zoom` trên phần tử gốc `<html>`.
 *
 * Đầu vào:
 *   Không có (đọc trực tiếp `window.innerWidth`).
 * Đầu ra:
 *   void
 */
export function applyUiScale() {
  // 1. Đo chiều rộng thực tế của cửa sổ hiển thị
  const root = document.documentElement
  const w = window.innerWidth

  // 2. Tính hệ số zoom trên màn hình Desktop và giới hạn trong biên an toàn [0.8, 1.6]
  let zoom = w >= MIN_VIEWPORT ? w / DESIGN_WIDTH : 1
  zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

  // 3. Áp dụng thuộc tính zoom và đồng bộ biến --ui-zoom để bù trừ chiều cao 100vh trong CSS
  root.style.zoom = String(zoom)
  root.style.setProperty('--ui-zoom', String(zoom))
}

applyUiScale()
window.addEventListener('resize', applyUiScale)
