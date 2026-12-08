/**
 * @file components/layout/MobileNav.jsx
 * @description Thanh điều hướng đáy màn hình (Bottom Navigation Bar) dành riêng cho thiết bị di động.
 */

const MOBILE_ITEMS = [
  { page: 'home',     ico: '⌂', label: 'Trang chủ' },
  { page: 'recipes',  ico: '⌕', label: 'Món ăn' },
  { page: 'plan',     ico: '▤', label: 'Thực đơn' },
  { page: 'shopping', ico: '🛒', label: 'Đi chợ' },
  { page: 'family',   ico: '♧', label: 'Gia đình' },
]

/**
 * Hiển thị thanh chuyển trang nhanh gồm 5 phân hệ cốt lõi trên màn hình nhỏ (< 800px).
 *
 * Đầu vào:
 *   props ({ activePage: string, onNavigate: (page: string) => void }): Trang hiện hành và hàm chuyển trang.
 * Đầu ra:
 *   JSX.Element: Phần tử `<nav className="mobile-nav">`.
 */
export default function MobileNav({ activePage, onNavigate }) {
  return (
    <nav className="mobile-nav" aria-label="Điều hướng di động">
      {MOBILE_ITEMS.map(item => (
        <button
          key={item.page}
          className={activePage === item.page ? 'active' : ''}
          onClick={() => onNavigate(item.page)}
        >
          <span>{item.ico}</span>
          {item.label}
        </button>
      ))}
    </nav>
  )
}
