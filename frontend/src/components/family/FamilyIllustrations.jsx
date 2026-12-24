/**
 * @file components/family/FamilyIllustrations.jsx
 * @description Bộ Avatar minh họa SVG phong cách Editorial ấm áp cho từng thành viên,
 * tranh minh họa mâm cơm gia đình nét mảnh và biểu tượng trực quan mức độ ăn cay.
 */
import { FAMILY_AVATAR_PRESETS, inferAvatarPresetId } from '@/utils/family'

/**
 * Vẽ chân dung SVG Editorial tối giản theo từng nhân vật gia đình.
 */
function AvatarSvgGraphic({ presetId, size = 40 }) {
  const bg = FAMILY_AVATAR_PRESETS.find(p => p.id === presetId)?.bg || '#e9f0e7'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="32" fill={bg} />

      {presetId === 'me' && (
        <>
          <circle cx="32" cy="21" r="7" fill="#3a2f2a" />
          <path d="M18 32C18 22.5 24 16 32 16C40 16 46 22.5 46 32V38H18V32Z" fill="#3a2f2a" />
          <path d="M17 59C18.5 47 24.5 42 32 42C39.5 42 45.5 47 47 59" fill="#2e7d52" />
          <path d="M26 43L32 48L38 43" stroke="#f2f4ec" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="32" cy="29" r="10.5" fill="#f7d7c2" />
          <path d="M21.5 28C23 22 28.5 20 33.5 21C38.5 22 41.5 25 42.5 28.5C38.5 25.5 27.5 25.5 21.5 28Z" fill="#3a2f2a" />
          <circle cx="28" cy="29.5" r="1.15" fill="#2f3a31" />
          <circle cx="36" cy="29.5" r="1.15" fill="#2f3a31" />
          <path d="M29 33.5C30.8 35 33.2 35 35 33.5" stroke="#b85a3a" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="21" cy="31.5" r="1.5" fill="#d97236" />
          <circle cx="43" cy="31.5" r="1.5" fill="#d97236" />
        </>
      )}

      {presetId === 'bo' && (
        <>
          <path d="M16 59C17.8 46.8 24.2 42 32 42C39.8 42 46.2 46.8 48 59" fill="#d97236" />
          <path d="M26 42.5L32 47.5L38 42.5" stroke="#fafaf7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="28.5" y="37" width="7" height="6" rx="3" fill="#efc7ad" />
          <circle cx="32" cy="28.5" r="11" fill="#f3ccb3" />
          <path d="M21 26.5C21 19.5 26 15.5 32.5 15.5C39 15.5 43 19.8 43 26.5C40.5 22.5 36.5 21.5 31.5 21.8C26.5 22 23 23.8 21 26.5Z" fill="#2e2926" />
          <circle cx="28" cy="29" r="1.2" fill="#2f3a31" />
          <circle cx="36" cy="29" r="1.2" fill="#2f3a31" />
          <path d="M28.5 33.5C30.6 35.2 33.4 35.2 35.5 33.5" stroke="#8f4a32" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}

      {presetId === 'ong' && (
        <>
          <path d="M16 59C18 47 24.2 42 32 42C39.8 42 46 47 48 59" fill="#4f6c58" />
          <path d="M27 42.5V48M37 42.5V48" stroke="#f2f4ec" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="32" cy="28.5" r="11" fill="#f2cbb4" />
          <path d="M21 26.5C21.5 19 26.5 16 32 16C37.5 16 42.5 19 43 26.5C40 22.8 36 22 32 22C28 22 24 22.8 21 26.5Z" fill="#cfd6cf" />
          <circle cx="27.5" cy="29" r="3.4" stroke="#3a453c" strokeWidth="1.4" fill="rgba(255,255,255,0.28)" />
          <circle cx="36.5" cy="29" r="3.4" stroke="#3a453c" strokeWidth="1.4" fill="rgba(255,255,255,0.28)" />
          <path d="M30.9 29H33.1" stroke="#3a453c" strokeWidth="1.4" />
          <path d="M29 34C30.8 35.2 33.2 35.2 35 34" stroke="#8f4a32" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}

      {presetId === 'ba' && (
        <>
          <circle cx="32" cy="14.5" r="6" fill="#cdd3cc" />
          <path d="M16 59C18 47 24.2 42 32 42C39.8 42 46 47 48 59" fill="#c96f40" />
          <path d="M25 43C27.5 46.5 36.5 46.5 39 43" stroke="#fafaf7" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="29" r="10.8" fill="#f5d3bd" />
          <path d="M21 28C21.5 20.5 26.5 17 32 17C37.5 17 42.5 20.5 43 28C39.5 24 24.5 24 21 28Z" fill="#d7dcd6" />
          <circle cx="28" cy="29.5" r="1.15" fill="#2f3a31" />
          <circle cx="36" cy="29.5" r="1.15" fill="#2f3a31" />
          <path d="M28.8 33.8C30.8 35.2 33.2 35.2 35.2 33.8" stroke="#9e4d34" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}

      {presetId === 'be-trai' && (
        <>
          <path d="M18 59C19.8 48.5 25 44 32 44C39 44 44.2 48.5 46 59" fill="#2e7d52" />
          <path d="M26.5 44.5C28.5 47 35.5 47 37.5 44.5" stroke="#f2f4ec" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="30" r="10.5" fill="#f8d8c4" />
          <path d="M21.5 29C21.5 22 26 18 32.5 18C38.5 18 42.5 22 42.5 29C40 25.5 36.5 24 32 24.5C27.5 25 24 26 21.5 29Z" fill="#3b2f28" />
          <circle cx="25.5" cy="32" r="1.6" fill="rgba(217, 114, 54, 0.3)" />
          <circle cx="38.5" cy="32" r="1.6" fill="rgba(217, 114, 54, 0.3)" />
          <circle cx="28" cy="30" r="1.2" fill="#2f3a31" />
          <circle cx="36" cy="30" r="1.2" fill="#2f3a31" />
          <path d="M29 34C30.8 35.8 33.2 35.8 35 34" stroke="#a65239" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}

      {presetId === 'be-gai' && (
        <>
          <circle cx="19.5" cy="24" r="4.5" fill="#3d2f29" />
          <circle cx="44.5" cy="24" r="4.5" fill="#3d2f29" />
          <circle cx="22.5" cy="24" r="2" fill="#d97236" />
          <circle cx="41.5" cy="24" r="2" fill="#d97236" />
          <path d="M18 59C19.8 48.5 25 44 32 44C39 44 44.2 48.5 46 59" fill="#d97236" />
          <path d="M26.5 44.5C28.5 47 35.5 47 37.5 44.5" stroke="#fafaf7" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="30" r="10.4" fill="#f9dcc9" />
          <path d="M21.5 28.5C22.5 21.8 27 18.5 32 18.5C37 18.5 41.5 21.8 42.5 28.5C38.5 24.8 25.5 24.8 21.5 28.5Z" fill="#3d2f29" />
          <circle cx="25.5" cy="32" r="1.7" fill="rgba(217, 114, 54, 0.35)" />
          <circle cx="38.5" cy="32" r="1.7" fill="rgba(217, 114, 54, 0.35)" />
          <circle cx="28" cy="30" r="1.2" fill="#2f3a31" />
          <circle cx="36" cy="30" r="1.2" fill="#2f3a31" />
          <path d="M29.2 34C31 35.6 33 35.6 34.8 34" stroke="#a65239" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}

      {presetId === 'thanh-nien' && (
        <>
          <path d="M16.5 59C18.5 47 24.5 42.5 32 42.5C39.5 42.5 45.5 47 47.5 59" fill="#3b7f58" />
          <path d="M27 42.5L32 47L37 42.5" stroke="#d97236" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="29" r="10.6" fill="#f5d2bc" />
          <path d="M21.2 27.5C21.2 20 26 16 32.5 16C39 16 42.8 20.5 42.8 27.5C40 23.2 35.5 22 30 22.8C25.5 23.5 23 25 21.2 27.5Z" fill="#2b2725" />
          <circle cx="28" cy="29.5" r="1.2" fill="#2f3a31" />
          <circle cx="36" cy="29.5" r="1.2" fill="#2f3a31" />
          <path d="M29 33.8C30.8 35.2 33.2 35.2 35 33.8" stroke="#995039" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

export function MemberAvatar({ member, size = 40, className = '' }) {
  const presetId = inferAvatarPresetId(member)
  if (member?.avatarDataUrl) {
    return (
      <span className={`oft-avatar-wrap ${className}`} style={{ width: size, height: size }}>
        <img
          src={member.avatarDataUrl}
          alt={member.name || 'Thành viên'}
          className="oft-avatar-photo"
        />
      </span>
    )
  }

  return (
    <span className={`oft-avatar-wrap ${className}`} style={{ width: size, height: size }}>
      <AvatarSvgGraphic presetId={presetId} size={size} />
    </span>
  )
}

export function AvatarPresetPreview({ presetId, size = 38 }) {
  return <AvatarSvgGraphic presetId={presetId} size={size} />
}

/**
 * Biểu tượng ớt mini nét mảnh dùng trực quan hóa mức độ ăn cay.
 */
export function ChiliIcon({ size = 12, active = false }) {
  const bodyColor = active ? '#ffd8be' : '#d97236'
  const stemColor = active ? '#bde6cd' : '#2e7d52'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M11.6 4.4C12.2 3.2 13 2.5 14 2.2"
        stroke={stemColor}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M11.4 4.5C9.4 4.5 7.7 5.7 6.3 7.5C5 9.1 3.7 10.6 2.3 12.1C2 12.4 2.2 12.9 2.6 12.9C5.5 12.9 8.7 11.4 10.9 8.9C12.1 7.5 12.6 5.9 11.9 4.8C11.8 4.6 11.6 4.5 11.4 4.5Z"
        fill={bodyColor}
      />
    </svg>
  )
}

/**
 * Tranh minh họa nét mảnh mâm cơm Việt ấm cúng cho cột trái trang Gia đình.
 */
export function FamilyTableIllustration() {
  return (
    <figure className="oft-table-sketch">
      <svg
        viewBox="0 0 260 168"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="oft-table-sketch-svg"
        aria-hidden="true"
      >
        {/* Nền mâm tròn kem nhẹ */}
        <ellipse cx="130" cy="108" rx="94" ry="44" fill="#f2f4ec" stroke="#2e7d52" strokeOpacity="0.28" strokeWidth="1.4" />
        <ellipse cx="130" cy="108" rx="76" ry="33" stroke="#d97236" strokeOpacity="0.22" strokeWidth="1.1" strokeDasharray="4 4" />

        {/* Hơi ấm bốc lên từ nồi canh */}
        <path d="M116 44C113 36 119 30 116 22" stroke="#2e7d52" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M130 40C127 31 133 25 130 16" stroke="#d97236" strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M144 44C141 36 147 30 144 22" stroke="#2e7d52" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />

        {/* Nồi canh đất trung tâm */}
        <path d="M98 78C98 98 112 106 130 106C148 106 162 98 162 78H98Z" fill="#fafaf7" stroke="#d97236" strokeWidth="1.7" />
        <ellipse cx="130" cy="78" rx="32" ry="9" fill="#f7ebe2" stroke="#d97236" strokeWidth="1.6" />
        <path d="M93 79C89 79 87 82 90 85C92 87 96 86 98 85" stroke="#d97236" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M167 79C171 79 173 82 170 85C168 87 164 86 162 85" stroke="#d97236" strokeWidth="1.5" strokeLinecap="round" />

        {/* Nhành rau thơm trong nồi canh */}
        <path d="M124 77C121 72 124 68 128 72" stroke="#2e7d52" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M136 77C139 72 136 68 132 72" stroke="#2e7d52" strokeWidth="1.5" strokeLinecap="round" />

        {/* Đĩa món mặn bên trái */}
        <ellipse cx="76" cy="111" rx="22" ry="11" fill="#fafaf7" stroke="#2e7d52" strokeWidth="1.5" />
        <ellipse cx="76" cy="111" rx="14" ry="6" stroke="#d97236" strokeOpacity="0.45" strokeWidth="1.2" />

        {/* Bát cơm và đôi đũa bên phải */}
        <path d="M164 109C164 120 173 126 184 126C195 126 204 120 204 109H164Z" fill="#fafaf7" stroke="#2e7d52" strokeWidth="1.5" />
        <ellipse cx="184" cy="109" rx="20" ry="6" fill="#ffffff" stroke="#2e7d52" strokeWidth="1.5" />
        <path d="M174 96L212 103" stroke="#d97236" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M176 91L214 98" stroke="#d97236" strokeWidth="1.5" strokeLinecap="round" />

        {/* Chén nước chấm nhỏ phía trước */}
        <ellipse cx="130" cy="128" rx="13" ry="6" fill="#fafaf7" stroke="#2e7d52" strokeWidth="1.4" />
        <ellipse cx="130" cy="128" rx="7" ry="2.6" fill="#d97236" fillOpacity="0.28" />

        {/* Nhành lá trang trí góc dưới */}
        <path d="M40 134C48 128 54 128 58 134C50 138 44 138 40 134Z" fill="#2e7d52" fillOpacity="0.2" stroke="#2e7d52" strokeWidth="1.2" />
        <path d="M206 135C212 130 218 130 222 135C216 139 210 139 206 135Z" fill="#2e7d52" fillOpacity="0.2" stroke="#2e7d52" strokeWidth="1.2" />
      </svg>
      <figcaption className="oft-table-quote">
        &ldquo;Mỗi người một khẩu vị, trọn vẹn một mâm cơm.&rdquo;
      </figcaption>
    </figure>
  )
}
