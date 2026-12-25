/**
 * @file components/layout/MobileNav.jsx
 * @description Thanh điều hướng đáy màn hình (Bottom Navigation Bar) dành riêng cho thiết bị di động.
 */

import { CalendarDays, Home, Search, ShoppingCart, Users } from 'lucide-react'

const MOBILE_ITEMS = [
  { page: 'home',     Icon: Home,         label: 'Trang chủ' },
  { page: 'recipes',  Icon: Search,       label: 'Món ăn' },
  { page: 'plan',     Icon: CalendarDays, label: 'Thực đơn' },
  { page: 'shopping', Icon: ShoppingCart, label: 'Đi chợ' },
  { page: 'family',   Icon: Users,        label: 'Gia đình' },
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
      {MOBILE_ITEMS.map(({ page, Icon, label }) => (
        <button
          key={page}
          className={activePage === page ? 'active' : ''}
          onClick={() => onNavigate(page)}
        >
          <span aria-hidden="true"><Icon size={19} strokeWidth={2} /></span>
          {label}
        </button>
      ))}
    </nav>
  )
}
