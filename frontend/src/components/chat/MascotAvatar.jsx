/**
 * @file components/chat/MascotAvatar.jsx
 * @description Hiển thị biểu tượng linh vật đầu bếp AI (`chatbot-mascot.png`) đại diện cho Trợ lý Bếp DailyMeal
 * tại nút nổi kéo thả, tiêu đề hộp thoại chat và các bong bóng tin nhắn của Bot.
 */
import chatbotMascot from '@/assets/chatbot-mascot.png'

/**
 * Thành phần hiển thị avatar linh vật Trợ lý Bếp DailyMeal trong khung trò chuyện.
 *
 * @param {object} props
 * @param {string} [props.className=''] - Lớp CSS bổ sung cho thẻ ảnh logo.
 * @returns {JSX.Element}
 */
export default function MascotAvatar({ className = '' }) {
  return (
    <img
      src={chatbotMascot}
      alt="Trợ lý Bếp DailyMeal"
      className={className}
      decoding="async"
      draggable={false}
    />
  )
}
