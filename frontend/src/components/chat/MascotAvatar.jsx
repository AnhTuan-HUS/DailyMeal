/**
 * @file components/chat/MascotAvatar.jsx
 * @description Hiển thị logo chính thức của DailyMeal (`dailymeal-emblem.png`) làm biểu tượng đại diện
 * cho Trợ lý AI Bếp DailyMeal (nút nổi kéo thả, tiêu đề hộp thoại chat, màn chào mừng và từng tin nhắn bot).
 */
import dailymealEmblem from '@/assets/dailymeal-emblem.png'

/**
 * Thành phần hiển thị avatar logo DailyMeal cho trợ lý AI trong khung trò chuyện.
 *
 * @param {object} props
 * @param {string} [props.className=''] - Lớp CSS bổ sung cho thẻ ảnh logo.
 * @returns {JSX.Element}
 */
export default function MascotAvatar({ className = '' }) {
  return (
    <img
      src={dailymealEmblem}
      alt="Trợ lý Bếp DailyMeal"
      className={className}
      decoding="async"
      draggable={false}
    />
  )
}
