/**
 * @file components/chat/MascotAvatar.jsx
 * @description Hiển thị avatar Mascot Trợ lý Bếp DailyMeal (Eco-AI Sprout Bot) từ `/images/chatbot-mascot.png`,
 * kèm SVG dự phòng đồng bộ thiết kế (robot kem, mầm cây, mũ đầu bếp, tạp dề #2e7d52 và xẻng lật chảo).
 */
import { useState } from 'react'

function EcoSproutBotFallback({ className = '' }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role="img"
      aria-label="Trợ lý Bếp DailyMeal"
    >
      {/* Mũ đầu bếp lệch trái */}
      <g transform="translate(26,10) rotate(-18 22 22)">
        <path
          d="M10 28 C4 25 3 14 12 12 C14 5 26 4 30 11 C38 11 41 21 34 27 L32 36 L12 36 Z"
          fill="#fbfaf6"
          stroke="#7e887f"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </g>
      {/* Mầm cây xanh trên đầu */}
      <path d="M60 32 C60 22 60 18 60 14" stroke="#4f8e48" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M60 19 C50 14 46 6 55 5 C60 5 61 13 60 19 Z" fill="#77b255" stroke="#437c3d" strokeWidth="1.8" />
      <path d="M60 18 C70 11 76 6 73 14 C70 20 63 20 60 18 Z" fill="#88c264" stroke="#437c3d" strokeWidth="1.8" />
      {/* Đầu robot kem */}
      <circle cx="31" cy="52" r="7" fill="#c98c4a" stroke="#7c562c" strokeWidth="2" />
      <circle cx="89" cy="52" r="7" fill="#c98c4a" stroke="#7c562c" strokeWidth="2" />
      <rect x="33" y="29" width="54" height="44" rx="20" fill="#fbf9f3" stroke="#6f7268" strokeWidth="2.4" />
      {/* Màn hình mặt */}
      <rect x="40" y="38" width="40" height="27" rx="11" fill="#2d2620" />
      <path d="M47 50 Q51 45 55 50" stroke="#f7cb77" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M65 50 Q69 45 73 50" stroke="#f7cb77" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M55 56 Q60 61 65 56 Z" fill="#f7cb77" />
      {/* Xẻng lật chảo bên trái */}
      <g transform="translate(8,52) rotate(-22 14 26)">
        <rect x="7" y="4" width="14" height="17" rx="4" fill="#9fb294" stroke="#53634c" strokeWidth="2" />
        <rect x="12" y="21" width="4" height="14" fill="#b7804e" stroke="#6c492b" strokeWidth="1.6" />
      </g>
      {/* Thân & Tạp dề #2e7d52 */}
      <rect x="41" y="73" width="38" height="32" rx="14" fill="#f7f4ec" stroke="#6f7268" strokeWidth="2.2" />
      <path d="M45 77 H75 L77 101 Q60 106 43 101 Z" fill="#2e7d52" stroke="#1f5839" strokeWidth="2" />
      <line x1="49" y1="73" x2="49" y2="80" stroke="#c77a42" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="71" y1="73" x2="71" y2="80" stroke="#c77a42" strokeWidth="3.5" strokeLinecap="round" />
      {/* Túi tạp dề + thìa gỗ & mầm cây */}
      <path d="M52 89 H68 V96 Q60 101 52 96 Z" fill="#256844" stroke="#1f5839" strokeWidth="1.6" />
      <line x1="56" y1="84" x2="57" y2="90" stroke="#c88d55" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="62" y1="84" x2="62" y2="90" stroke="#7bc15c" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export default function MascotAvatar({ className = '' }) {
  const [imgFailed, setImgFailed] = useState(false)

  if (imgFailed) {
    return <EcoSproutBotFallback className={className} />
  }

  return (
    <img
      src="/images/chatbot-mascot.png"
      alt="Trợ lý Bếp DailyMeal"
      className={className}
      draggable={false}
      onError={() => setImgFailed(true)}
    />
  )
}
