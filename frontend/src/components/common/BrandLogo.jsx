/**
 * @file components/common/BrandLogo.jsx
 * @description Cụm logo và tiêu đề thương hiệu DailyMeal — Hôm nay ăn gì
 * dùng thống nhất trên Header, Footer, bản xem trước và Sidebar ứng dụng.
 */
import emblemImg from '@/assets/dailymeal-emblem.png'
import wordmarkLightImg from '@/assets/dailymeal-wordmark.png'
import wordmarkDarkImg from '@/assets/dailymeal-wordmark-dark.png'

/**
 * Hiển thị logo tròn DailyMeal kèm cụm chữ nghệ thuật "DailyMeal · Hôm nay ăn gì".
 *
 * @param {Object} props
 * @param {'header'|'sidebar'|'preview'|'footer'} [props.size='header'] - Biến thể kích thước theo vị trí đặt.
 * @param {'light'|'dark'} [props.theme='light'] - Nền sáng ('light') hoặc nền tối ('dark', ví dụ Footer).
 * @param {string} [props.className=''] - Lớp CSS bổ sung tùy chọn.
 */
export default function BrandLogo({ size = 'header', theme = 'light', className = '' }) {
  const wordmarkSrc = theme === 'dark' ? wordmarkDarkImg : wordmarkLightImg

  return (
    <span className={`dm-brand dm-brand--${size} ${className}`.trim()}>
      <img
        src={emblemImg}
        alt=""
        aria-hidden="true"
        className="dm-brand-emblem"
        decoding="async"
      />
      <img
        src={wordmarkSrc}
        alt="DailyMeal — Hôm nay ăn gì"
        className="dm-brand-wordmark"
        decoding="async"
      />
    </span>
  )
}
