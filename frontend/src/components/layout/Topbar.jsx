/**
 * @file components/layout/Topbar.jsx
 * @description Thanh Header 1 tầng tinh gọn nền trắng đặc:
 *   - Bên trái: Logo DailyMeal
 *   - Ở giữa: Dải 5 tab điều hướng chính (Trang chủ, Khám phá món ăn, Lên thực đơn, Đi chợ, Vào bếp)
 *   - Bên phải: Tài khoản
 */
import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChefHat, Home, Search, ShoppingCart } from 'lucide-react'
import { useShopping } from '@/context/ShoppingContext'
import { useAuth } from '@/context/AuthContext'
import BrandLogo from '@/components/common/BrandLogo'
import UserMenu from '@/components/layout/UserMenu'

/** Danh sách 5 mục điều hướng chính trên Topbar (Quản lý gia đình đặt gọn trong menu Tài khoản). */
const NAV_ITEMS = [
  { page: 'home',     label: 'Trang chủ',       shortLabel: 'Trang chủ', Icon: Home },
  { page: 'recipes',  label: 'Khám phá món ăn', shortLabel: 'Khám phá',  Icon: Search },
  { page: 'plan',     label: 'Lên thực đơn',    shortLabel: 'Thực đơn',  Icon: CalendarDays },
  { page: 'shopping', label: 'Đi chợ',          shortLabel: 'Đi chợ',    Icon: ShoppingCart },
  { page: 'cook',     label: 'Vào bếp',         shortLabel: 'Vào bếp',   Icon: ChefHat },
]

/** Bảng tra cứu nhãn phụ (eyebrow) và tiêu đề chính (H1) tương ứng với từng mã trang. */
const PAGE_TITLES = {
  home:     ['BẾP NHÀ MÌNH',            'Hôm nay nhà mình ăn gì?'],
  recipes:  ['KHÁM PHÁ',                 'Khám phá món ăn'],
  plan:     ['KẾ HOẠCH BỮA ĂN',          'Lên thực đơn'],
  shopping: ['CHUẨN BỊ NGUYÊN LIỆU',    'Đi chợ thông minh'],
  cook:     ['CÔNG THỨC NẤU ĂN',         'Cùng vào bếp'],
  family:   ['NHỮNG NGƯỜI THƯƠNG',       'Gia đình mình'],
  saved:    ['BỘ SƯU TẬP CỦA BẠN',      'Món ăn đã lưu'],
  account:  ['CÁ NHÂN HÓA',             'Tài khoản & cài đặt'],
  profile:  ['TÀI KHOẢN',                'Hồ sơ của tôi'],
  'meal-history': ['NHẬT KÝ BẾP NHÀ',    'Lịch sử mâm cơm đã nấu'],
  settings: ['TÀI KHOẢN',                'Cài đặt tài khoản'],
  guide:    ['TRỢ GIÚP',                 'Hướng dẫn sử dụng'],
  admin:    ['QUẢN TRỊ',                 'Quản trị hệ thống'],
}

/** Danh sách các trang dùng thanh breadcrumb gọn thay cho tiêu đề lớn ở Topbar (vì tự hiển thị header riêng). */
const CRUMB_LABELS = {
  recipes: 'Khám phá món ăn',
  plan: 'Lên thực đơn',
  shopping: 'Đi chợ',
  cook: 'Vào bếp',
  family: 'Quản lý gia đình',
  saved: 'Đã lưu',
  profile: 'Hồ sơ của tôi',
  'meal-history': 'Lịch sử mâm cơm',
  settings: 'Cài đặt tài khoản',
}

/**
 * Hiển thị Header 1 tầng toàn chiều rộng (Logo · 5 tab điều hướng chính · Tài khoản)
 * và thanh breadcrumb gọn ở các trang con.
 */
export default function Topbar({ activePage, onNavigate }) {
  const { isAuthenticated, openAuth } = useAuth()
  const { ingredients, checked } = useShopping()
  const [scrolled, setScrolled] = useState(() =>
    typeof window !== 'undefined' ? window.scrollY > 10 : false
  )

  const unboughtGroceryCount = useMemo(() => {
    if (!Array.isArray(ingredients) || ingredients.length === 0) return 0
    const seen = new Set()
    let count = 0
    ingredients.forEach((item, idx) => {
      if (checked?.has(idx)) return
      const key = String(item?.[0] || '').trim().toLowerCase()
      if (!key) return
      if (!seen.has(key)) {
        seen.add(key)
        count += 1
      }
    })
    return count
  }, [ingredients, checked])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const handleScroll = () => {
      setScrolled(window.scrollY > 10)
    }
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const [eyebrow, title] = PAGE_TITLES[activePage] || PAGE_TITLES.home

  return (
    <>
      <header
        className={`topbar-sticky${scrolled ? ' is-scrolled' : ''}`}
        aria-label="Điều hướng chính DailyMeal"
      >
        {/* Header 1 tầng: Logo trái · 5 tab điều hướng chính ở giữa · Tài khoản phải */}
        <div className="topbar-bar">
          {/* Bên trái: Logo DailyMeal đồng bộ kích thước chuẩn với Landing Page */}
          <button
            type="button"
            className="topbar-brand-btn group"
            aria-label="DailyMeal — Về Trang chủ"
            onClick={() => onNavigate('home')}
          >
            <BrandLogo size="header" className="topbar-logo" />
          </button>

          {/* Ở giữa: 5 tab điều hướng chính của hệ thống (thay thế vị trí thanh tìm kiếm cũ) */}
          <div className="topbar-center-slot">
            <nav className="topbar-nav" aria-label="Menu điều hướng chính">
              {NAV_ITEMS.map(item => {
                const isActive = activePage === item.page
                const showShopBadge = item.page === 'shopping' && unboughtGroceryCount > 0
                const TabIcon = item.Icon
                return (
                  <button
                    key={item.page}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    className={`topbar-nav-link${isActive ? ' is-active' : ''}`}
                    onClick={() => onNavigate(item.page)}
                  >
                    <TabIcon size={18} strokeWidth={1.9} className="topbar-nav-ico" aria-hidden="true" />
                    <span className="nav-label-full">{item.label}</span>
                    <span className="nav-label-short">{item.shortLabel}</span>
                    {showShopBadge && (
                      <span
                        className="topbar-nav-badge"
                        title={`Còn ${unboughtGroceryCount} nguyên liệu chưa mua`}
                      >
                        {unboughtGroceryCount > 99 ? '99+' : unboughtGroceryCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>
          </div>

          {/* Bên phải: Tài khoản */}
          <div className="top-actions">
            {isAuthenticated ? (
              <UserMenu onNavigate={onNavigate} />
            ) : (
              <>
                <button id="btn-open-register" className="btn-auth-outline" onClick={() => openAuth('register')}>Đăng ký</button>
                <button id="btn-open-login" className="btn-auth-solid" onClick={() => openAuth('login')}>Đăng nhập</button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Cụm breadcrumb gọn đồng bộ cho Trang chủ và các trang con */}
      {activePage === 'home' ? (
        <div className="topbar-intro-wrap topbar-intro-wrap--crumb">
          <nav className="topbar-crumb" aria-label="Breadcrumb">
            <button
              type="button"
              aria-current="page"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              Trang chủ
            </button>
          </nav>
        </div>
      ) : CRUMB_LABELS[activePage] ? (
        <div className="topbar-intro-wrap topbar-intro-wrap--crumb">
          <nav className="topbar-crumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => onNavigate('home')}>Trang chủ</button>
            <span aria-hidden="true">/</span>
            <span>{CRUMB_LABELS[activePage]}</span>
          </nav>
        </div>
      ) : (
        <div className="topbar-intro-wrap">
          <div className="topbar-intro">
            <div className="eyebrow">{eyebrow}</div>
            <h1 className="page-title">{title}</h1>
          </div>
        </div>
      )}
    </>
  )
}
