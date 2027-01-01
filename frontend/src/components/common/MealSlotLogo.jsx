/**
 * @file components/common/MealSlotLogo.jsx
 * @description Biểu tượng minh họa chuẩn cho 3 buổi ăn trong ngày (Bữa sáng · Bữa trưa · Bữa tối),
 * dùng thống nhất trên Trang chủ, Trang Lên thực đơn, Hộp thoại Tự lên thực đơn và Thẻ trạng thái trống.
 */
import breakfastLogo from '@/assets/meal-breakfast.png'
import lunchLogo from '@/assets/meal-lunch.png'
import dinnerLogo from '@/assets/meal-dinner.png'

/** Bảng ánh xạ ảnh logo từng buổi theo khóa meal slot (`breakfast` | `lunch` | `dinner`). */
const MEAL_LOGO_MAP = {
  breakfast: { src: breakfastLogo, alt: 'Bữa sáng' },
  lunch: { src: lunchLogo, alt: 'Bữa trưa' },
  dinner: { src: dinnerLogo, alt: 'Bữa tối' },
}

/**
 * Hiển thị logo minh họa theo buổi ăn (`breakfast`, `lunch`, `dinner`).
 *
 * @param {object} props
 * @param {'breakfast'|'lunch'|'dinner'} props.meal - Khóa buổi ăn cần hiển thị logo.
 * @param {number} [props.size=38] - Kích thước chiều rộng/cao (px) của logo.
 * @param {string} [props.className=''] - Lớp CSS bổ sung nếu cần.
 */
export default function MealSlotLogo({ meal, size = 38, className = '' }) {
  const item = MEAL_LOGO_MAP[meal] || MEAL_LOGO_MAP.lunch
  return (
    <img
      src={item.src}
      alt=""
      width={size}
      height={size}
      draggable={false}
      aria-hidden="true"
      className={`dm-meal-slot-logo${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
    />
  )
}
