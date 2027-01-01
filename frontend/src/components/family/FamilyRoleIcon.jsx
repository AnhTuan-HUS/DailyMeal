/**
 * @file components/family/FamilyRoleIcon.jsx
 * @description Bộ 8 biểu tượng nét mảnh (vector SVG) minh họa chân dung từng vai trò trong gia đình:
 *   Bản thân · Bố · Mẹ · Con trai · Con gái · Ông · Bà · Khác.
 *   Tự động kế thừa màu `currentColor` và biến CSS `--role-ico-bg` cho trạng thái chọn / chưa chọn.
 */

/**
 * Hiển thị biểu tượng vector tương ứng với mã vai trò thành viên gia đình.
 *
 * @param {{
 *   roleId: 'ban-than' | 'bo' | 'me' | 'con-trai' | 'con-gai' | 'ong' | 'ba' | 'khac',
 *   size?: number,
 *   className?: string,
 * }} props
 */
export default function FamilyRoleIcon({ roleId, size = 22, className = '' }) {
  const commonProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.65,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': true,
  }

  switch (roleId) {
    case 'ban-than':
      return (
        <svg {...commonProps}>
          {/* Đầu và vai người dùng */}
          <circle cx="10.2" cy="8.1" r="3.1" />
          <path d="M4.6 18.8c.55-2.85 2.6-4.4 5.6-4.4.9 0 1.75.15 2.5.45" />
          {/* Huy hiệu dấu tích tròn góc phải dưới nổi bật trên cả nền sáng lẫn nền xanh chọn */}
          <circle cx="16.4" cy="16.2" r="3.5" fill="currentColor" stroke="none" />
          <path
            d="M14.95 16.2l1 1.05 2-2.1"
            stroke="var(--role-ico-bg, #f1f6f2)"
            strokeWidth="1.75"
          />
        </svg>
      )

    case 'bo':
      return (
        <svg {...commonProps}>
          {/* Tóc rẽ ngôi gọn gàng + khuôn mặt nam */}
          <path d="M8.1 9.2c-.15-2.75 1.6-4.7 3.9-4.7s4.05 1.95 3.9 4.7" />
          <path d="M8.3 8.8c1.45-.8 3.05-1.1 4.75-.6.9.25 1.85.4 2.75.25" />
          <path d="M8.4 9.1v1.25c0 2.05 1.6 3.7 3.6 3.7s3.6-1.65 3.6-3.7V9.1" />
          {/* Cổ áo sơ mi & cà vạt nhỏ */}
          <path d="M5.5 19.4c.45-2.85 2.8-4.4 6.5-4.4s6.05 1.55 6.5 4.4" />
          <path d="M9.6 15.15L12 17.6l2.4-2.45" />
          <path d="M12 17.6v1.8" />
        </svg>
      )

    case 'me':
      return (
        <svg {...commonProps}>
          {/* Mái tóc nữ uốn ôm mặt dài ngang vai */}
          <path d="M7.3 14.3c-.6-1.15-.8-2.7-.6-4.4.3-3.1 2.4-5.2 5.3-5.2s5 2.1 5.3 5.2c.2 1.7 0 3.25-.6 4.4" />
          <path d="M8.5 9.3c1.25-.45 2.4-1.2 3.5-2.1 1.1.9 2.25 1.65 3.5 2.1" />
          <path d="M8.7 9.4v.95c0 1.9 1.5 3.45 3.3 3.45s3.3-1.55 3.3-3.45V9.4" />
          {/* Vai áo & hạt ngọc cổ áo */}
          <path d="M5.9 19.4c.55-2.55 2.75-4.05 6.1-4.05s5.55 1.5 6.1 4.05" />
          <circle cx="12" cy="15.8" r="1.15" />
        </svg>
      )

    case 'con-trai':
      return (
        <svg {...commonProps}>
          {/* Tóc bé trai năng động & khuôn mặt tròn */}
          <path d="M8.4 9.4c-.15-2.65 1.5-4.65 3.6-4.65 2.1 0 3.75 2 3.6 4.65" />
          <path d="M8.6 9.1c1-.9 2.15-1.3 3.4-.9 1.25.38 2.35.28 3.4-.3" />
          <path d="M8.7 9.4v.95c0 1.9 1.5 3.45 3.3 3.45s3.3-1.55 3.3-3.45V9.4" />
          {/* Áo thun cổ tròn */}
          <path d="M6.1 19.4c.5-2.65 2.65-4.2 5.9-4.2s5.4 1.55 5.9 4.2" />
          <path d="M10.1 15.45c.55.85 1.2 1.25 1.9 1.25s1.35-.4 1.9-1.25" />
        </svg>
      )

    case 'con-gai':
      return (
        <svg {...commonProps}>
          {/* Tóc bé gái mái rẽ kèm nơ nhỏ hai bên */}
          <path d="M7.5 13.9c-.45-1.1-.55-2.4-.35-3.8.3-2.95 2.2-5 4.85-5s4.55 2.05 4.85 5c.2 1.4.1 2.7-.35 3.8" />
          <path d="M8.7 9.6c1.05-.75 2.15-1.15 3.3-1.15s2.25.4 3.3 1.15" />
          <path d="M7.6 8.3l1.25.7" />
          <path d="M16.4 8.3l-1.25.7" />
          <path d="M8.85 9.7v.75c0 1.8 1.4 3.3 3.15 3.3s3.15-1.5 3.15-3.3v-.75" />
          {/* Vai áo & cổ sen bé gái */}
          <path d="M6.1 19.4c.55-2.55 2.7-4.05 5.9-4.05s5.35 1.5 5.9 4.05" />
          <path d="M9.8 15.65c.65.85 1.45 1.15 2.2.75.75.4 1.55.1 2.2-.75" />
        </svg>
      )

    case 'ong':
      return (
        <svg {...commonProps}>
          {/* Mái tóc thưa hai bên thái dương & khuôn mặt ông */}
          <path d="M8.7 7.9c.45-1.95 1.75-3.2 3.3-3.2s2.85 1.25 3.3 3.2" />
          <path d="M8.5 7.9c-1.05.25-1.6 1.1-1.4 2.15.15.7.65 1.15 1.35 1.25" />
          <path d="M15.5 7.9c1.05.25 1.6 1.1 1.4 2.15-.15.7-.65 1.15-1.35 1.25" />
          <path d="M8.6 9.3v1.25c0 2 1.55 3.6 3.4 3.6s3.4-1.6 3.4-3.6V9.3" />
          {/* Kính tròn & nụ cười hiền */}
          <circle cx="10.4" cy="9.9" r="1.2" />
          <circle cx="13.6" cy="9.9" r="1.2" />
          <path d="M11.6 9.9h.8" />
          <path d="M10.7 12.2c.4.3.85.45 1.3.45s.9-.15 1.3-.45" />
          {/* Cổ áo sơ mi */}
          <path d="M5.6 19.4c.5-2.7 2.8-4.2 6.4-4.2s5.9 1.5 6.4 4.2" />
          <path d="M10 15.35l2 2.05 2-2.05" />
        </svg>
      )

    case 'ba':
      return (
        <svg {...commonProps}>
          {/* Búi tóc đỉnh đầu & mái tóc gọn của bà */}
          <path d="M10.15 6.1a1.95 1.95 0 1 1 3.7 0" />
          <path d="M8.2 11.4c-.5-.8-.6-1.95-.3-3.05.45-1.6 2-2.6 4.1-2.6s3.65 1 4.1 2.6c.3 1.1.2 2.25-.3 3.05" />
          <path d="M8.7 9.2v1.35c0 1.9 1.5 3.5 3.3 3.5s3.3-1.6 3.3-3.5V9.2" />
          {/* Kính tròn & nụ cười ấm áp */}
          <circle cx="10.45" cy="9.95" r="1.15" />
          <circle cx="13.55" cy="9.95" r="1.15" />
          <path d="M11.6 9.95h.8" />
          <path d="M10.95 12.25c.32.28.68.4 1.05.4s.73-.12 1.05-.4" />
          {/* Cổ áo tròn cổ điển */}
          <path d="M5.8 19.4c.5-2.6 2.75-4.1 6.2-4.1s5.7 1.5 6.2 4.1" />
          <path d="M9.6 15.55c.7.9 1.5 1.3 2.4 1.3s1.7-.4 2.4-1.3" />
        </svg>
      )

    case 'khac':
    default:
      return (
        <svg {...commonProps}>
          {/* Biểu tượng thêm người (nhân vật + dấu cộng) */}
          <circle cx="9.8" cy="8.2" r="3.1" />
          <path d="M4.5 19c.55-2.85 2.55-4.45 5.3-4.45s4.75 1.6 5.3 4.45" />
          <path d="M17.5 8.6v4.8" />
          <path d="M15.1 11h4.8" />
        </svg>
      )
  }
}
