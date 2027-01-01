/**
 * @file components/landing/EditorialDecorations.jsx
 * @description Bộ họa tiết SVG biên tập tinh gọn cho các tiêu đề nổi bật và thẻ thống kê trên Landing Page:
 *   - Nhành 3 lá nét mảnh (`BotanicalLeafSprig`) đặt góc trên phải cụm chữ nhấn xanh.
 *   - Nét gạch phấn cong đôi màu vàng ấm (`WarmDoubleBrushUnderline`) và nét cong đất nung (`TerracottaBrushUnderline`).
 *   - Họa tiết cành lá mờ (`StatBotanicalWatermark`) trang trí góc phải thẻ thống kê `2.500+`.
 */

/**
 * Họa tiết nhành 3 lá thảo mộc nét mảnh đặt nổi ở góc trên phải cụm từ nhấn.
 *
 * @param {Object} props
 * @param {string} [props.className=''] - Lớp CSS định vị tùy chọn.
 * @returns {JSX.Element} Biểu tượng SVG trang trí (`aria-hidden`).
 */
export function BotanicalLeafSprig({ className = '' }) {
  return (
    <svg
      className={`lp-leaf-sprig ${className}`.trim()}
      viewBox="0 0 38 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Lá trái đứng thanh mảnh */}
      <path
        d="M9.5 22C6.8 16.4 7.4 9.5 11.4 5.2C14.8 9.2 15.2 15.8 11.6 21.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M10.6 21.4L11 9.5" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" />

      {/* Lá giữa nghiêng phải lớn nhất */}
      <path
        d="M14.2 24.5C15.4 16.5 21.2 9.4 30.2 5.4C29.4 14.5 24 21.2 15.4 25.2"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M15 24.4L26.2 10.6" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" />

      {/* Lá nhỏ thấp phía phải */}
      <path
        d="M17.2 28.4C21.8 25.2 27.6 25 32.8 27.4C28.4 31.2 22.4 31.8 17.4 29.2"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M18.2 28.8L28.6 27.8" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Nét gạch phấn cong đôi màu vàng mật ong dùng dưới cụm từ nhấn (`với bạn`, `mọi bữa ăn`).
 *
 * @param {Object} props
 * @param {string} [props.className=''] - Lớp CSS căn chỉnh tùy chọn.
 * @returns {JSX.Element} SVG nét gạch cong đôi.
 */
export function WarmDoubleBrushUnderline({ className = '' }) {
  return (
    <svg
      className={`lp-brush-underline lp-brush-underline--warm ${className}`.trim()}
      viewBox="0 0 220 20"
      fill="none"
      preserveAspectRatio="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 11.5C68 3.5 152 3.2 214 8.2C162 9.6 112 12.2 66 15.4C106 14.2 146 14.6 176 17"
        stroke="currentColor"
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Nét gạch cong màu đất nung thanh mảnh dùng dưới cụm từ nhấn (`hàng nghìn món ngon`).
 *
 * @param {Object} props
 * @param {string} [props.className=''] - Lớp CSS căn chỉnh tùy chọn.
 * @returns {JSX.Element} SVG nét gạch cong đơn.
 */
export function TerracottaBrushUnderline({ className = '' }) {
  return (
    <svg
      className={`lp-brush-underline lp-brush-underline--terracotta ${className}`.trim()}
      viewBox="0 0 320 16"
      fill="none"
      preserveAspectRatio="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 12.5C94 3.5 224 3 316 9.5"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * Họa tiết cành lá mờ nền góc trên phải cho thẻ thống kê `2.500+ Món ăn đa dạng`.
 *
 * @returns {JSX.Element} SVG bóng lá thảo mộc trang trí nền thẻ xanh đậm.
 */
export function StatBotanicalWatermark() {
  return (
    <svg
      className="lp-bento-stat-leaves"
      viewBox="0 0 220 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Nhánh chính cong mềm từ góc trên phải */}
      <path
        d="M212 108C178 72 132 52 72 48"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M214 156C184 122 158 96 130 82"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Các phiến lá thuôn mềm */}
      <path
        d="M126 54C102 26 68 18 38 28C62 54 96 66 126 54Z"
        fill="currentColor"
      />
      <path
        d="M168 68C152 34 126 14 96 8C104 40 132 62 168 68Z"
        fill="currentColor"
      />
      <path
        d="M198 86C198 48 182 18 158 -2C152 34 168 66 198 86Z"
        fill="currentColor"
      />
      <path
        d="M150 96C116 82 82 88 58 108C92 120 126 116 150 96Z"
        fill="currentColor"
      />
      <path
        d="M180 124C148 116 118 128 98 154C132 162 162 148 180 124Z"
        fill="currentColor"
      />
      <path
        d="M196 164C168 158 144 170 132 192C160 198 184 186 196 164Z"
        fill="currentColor"
      />
    </svg>
  )
}
