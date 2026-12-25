/**
 * @file components/layout/Topbar.jsx
 * @description Thanh Header ngang phong cách Eldorado Stone (Logo trái · 7 mục điều hướng ngang ở giữa ·
 * Tìm kiếm, Thông báo & Tài khoản bên phải). Trên màn hình nhỏ, dải điều hướng tự chuyển gọn
 * thành hàng vuốt ngang ngay dưới Logo & Tài khoản (không dùng nút hamburger).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import BrandLogo from '@/components/common/BrandLogo'
import NotificationMenu from '@/components/layout/NotificationMenu'
import UserMenu from '@/components/layout/UserMenu'

const NAV_ITEMS = [
  { page: 'home',     label: 'Trang chủ',       shortLabel: 'Trang chủ' },
  { page: 'recipes',  label: 'Khám phá món ăn', shortLabel: 'Khám phá' },
  { page: 'plan',     label: 'Lên thực đơn',    shortLabel: 'Thực đơn' },
  { page: 'shopping', label: 'Đi chợ',          shortLabel: 'Đi chợ' },
  { page: 'cook',     label: 'Vào bếp',         shortLabel: 'Vào bếp' },
  { page: 'family',   label: 'Gia đình',        shortLabel: 'Gia đình' },
  { page: 'saved',    label: 'Món đã lưu',      shortLabel: 'Đã lưu' },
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
  profile:  ['TÀI KHOẢN',                'Hồ sơ cá nhân'],
  settings: ['TUỲ CHỈNH',                'Cài đặt'],
  guide:    ['TRỢ GIÚP',                 'Hướng dẫn sử dụng'],
  admin:    ['QUẢN TRỊ',                 'Quản trị hệ thống'],
}

const VI_SURNAMES = new Set([
  'nguyễn', 'trần', 'lê', 'phạm', 'hoàng', 'huỳnh', 'phan', 'vũ', 'võ',
  'đặng', 'bùi', 'đỗ', 'hồ', 'ngô', 'dương', 'lý', 'đinh', 'đoàn', 'trịnh',
  'lương', 'trương', 'đào', 'phùng', 'mai', 'tô', 'tạ', 'cao', 'châu',
])

function getFriendlyName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'bạn'
  if (parts.length === 1) return parts[0]
  const last = parts[parts.length - 1]
  if (VI_SURNAMES.has(last.toLowerCase())) {
    return parts[0]
  }
  return last
}

function getTodayLabel() {
  const d = new Date()
  const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  return `${weekdays[d.getDay()]}, ${day}/${month}`
}

function getGreeting() {
  const h = new Date().getHours()
  if (h >= 5 && h < 11) return { eyebrow: `Chào ngày mới · ${getTodayLabel()}`, text: 'Chào buổi sáng' }
  if (h >= 11 && h < 14) return { eyebrow: `Giờ cơm trưa · ${getTodayLabel()}`, text: 'Chào buổi trưa' }
  if (h >= 14 && h < 18) return { eyebrow: `Buổi chiều ấm áp · ${getTodayLabel()}`, text: 'Chào buổi chiều' }
  return { eyebrow: `Buổi tối sum vầy · ${getTodayLabel()}`, text: 'Chào buổi tối' }
}

/**
 * Hiển thị Header ngang toàn chiều rộng (Logo · 7 mục điều hướng · Tìm kiếm, Thông báo & Tài khoản)
 * và cụm tiêu đề / lời chào ngay bên dưới Header.
 */
export default function Topbar({ activePage, onNavigate, activeQuery = '' }) {
  const { user, isAuthenticated, openAuth } = useAuth()
  const { ingredients, checked } = useApp()
  const [prevActiveQuery, setPrevActiveQuery] = useState(activeQuery)
  const [searchText, setSearchText] = useState(activeQuery)
  const [searchOpen, setSearchOpen] = useState(false)
  const [scrolled, setScrolled] = useState(() =>
    typeof window !== 'undefined' ? window.scrollY > 10 : false
  )
  const searchInputRef = useRef(null)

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

  if (activeQuery !== prevActiveQuery) {
    setPrevActiveQuery(activeQuery)
    setSearchText(activeQuery)
  }

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus()
    }
  }, [searchOpen])

  useEffect(() => {
    if (!searchOpen) return undefined
    function handleKeyDown(e) {
      if (e.key === 'Escape') setSearchOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [searchOpen])

  let [eyebrow, title] = PAGE_TITLES[activePage] || PAGE_TITLES.home
  if (activePage === 'home') {
    const g = getGreeting()
    eyebrow = g.eyebrow
    if (isAuthenticated && user?.fullName) {
      title = `${g.text}, ${getFriendlyName(user.fullName)}!`
    }
  }

  function handleSearchSubmit(e) {
    e.preventDefault()
    onNavigate('recipes', searchText.trim())
    setSearchOpen(false)
  }

  function handleClearSearch() {
    setSearchText('')
    if (activePage === 'recipes' && activeQuery) {
      onNavigate('recipes', '')
    }
  }

  return (
    <>
      <header
        className={`topbar-sticky${scrolled ? ' is-scrolled' : ''}`}
        aria-label="Điều hướng chính DailyMeal"
      >
        <div className="topbar-bar">
          {/* Bên trái: Logo DailyMeal */}
          <button
            type="button"
            className="topbar-brand-btn group"
            aria-label="DailyMeal — Về Trang chủ"
            onClick={() => onNavigate('home')}
          >
            <BrandLogo size="preview" className="topbar-logo" />
          </button>

          {/* Ở giữa: 7 mục điều hướng ngang */}
          <nav className="topbar-nav" aria-label="Menu điều hướng chính">
            {NAV_ITEMS.map(item => {
              const isActive = activePage === item.page
              const showShopBadge = item.page === 'shopping' && unboughtGroceryCount > 0
              return (
                <button
                  key={item.page}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  className={`topbar-nav-link${isActive ? ' is-active' : ''}`}
                  onClick={() => onNavigate(item.page)}
                >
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

          {/* Bên phải: Tìm kiếm · Thông báo · Tài khoản */}
          <div className="top-actions">
            <button
              type="button"
              className={`icon-btn topbar-action-search${searchOpen ? ' is-active' : ''}`}
              aria-label="Tìm kiếm món ăn"
              aria-expanded={searchOpen}
              title="Tìm kiếm món ăn"
              onClick={() => setSearchOpen(o => !o)}
            >
              {searchOpen ? <X size={17} strokeWidth={2} /> : <Search size={17} strokeWidth={2} />}
              {!searchOpen && activeQuery && <span className="dot" aria-hidden="true" />}
            </button>

            {isAuthenticated ? (
              <>
                <NotificationMenu onNavigate={onNavigate} />
                <UserMenu onNavigate={onNavigate} />
              </>
            ) : (
              <>
                <button id="btn-open-register" className="btn-auth-outline" onClick={() => openAuth('register')}>Đăng ký</button>
                <button id="btn-open-login" className="btn-auth-solid" onClick={() => openAuth('login')}>Đăng nhập</button>
              </>
            )}
          </div>
        </div>

        {/* Thanh tìm kiếm mở rộng tinh tế ngay dưới Header bar */}
        {searchOpen && (
          <div className="topbar-search-drawer">
            <form
              className="topbar-search-form"
              role="search"
              aria-label="Tìm kiếm món ăn toàn trang"
              onSubmit={handleSearchSubmit}
            >
              <Search size={16} strokeWidth={2} className="topbar-search-ico" aria-hidden="true" />
              <input
                ref={searchInputRef}
                id="headerSearchInput"
                type="text"
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                placeholder="Bạn muốn tìm món gì hôm nay?"
                aria-label="Bạn muốn tìm món gì hôm nay?"
              />
              {searchText && (
                <button
                  type="button"
                  className="topbar-search-clear"
                  aria-label="Xóa từ khóa"
                  onClick={handleClearSearch}
                >
                  <X size={14} strokeWidth={2.2} />
                </button>
              )}
              <button type="submit" className="topbar-search-go">
                Tìm món
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Cụm breadcrumb gọn cho Khám phá / Thực đơn / Đi chợ / Vào bếp / Gia đình / Đã lưu, dòng chào 1 hàng cho Trang chủ, hoặc tiêu đề cho các trang còn lại */}
      {activePage === 'recipes' || activePage === 'plan' || activePage === 'shopping' || activePage === 'cook' || activePage === 'family' || activePage === 'saved' ? (
        <div className="topbar-intro-wrap topbar-intro-wrap--crumb">
          <nav className="topbar-crumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => onNavigate('home')}>Trang chủ</button>
            <span aria-hidden="true">/</span>
            <span>
              {activePage === 'recipes'
                ? 'Khám phá món ăn'
                : activePage === 'plan'
                  ? 'Lên thực đơn'
                  : activePage === 'shopping'
                    ? 'Đi chợ'
                    : activePage === 'cook'
                      ? 'Vào bếp'
                      : activePage === 'family'
                        ? 'Gia đình'
                        : 'Món đã lưu'}
            </span>
          </nav>
        </div>
      ) : activePage === 'home' ? (
        <div className="topbar-intro-wrap topbar-intro-wrap--home">
          <div className="topbar-intro topbar-intro--home">
            <h1 className="page-title">{title}</h1>
            <span className="topbar-home-sep" aria-hidden="true">·</span>
            <span className="topbar-home-date">{getTodayLabel()}</span>
          </div>
        </div>
      ) : activePage === 'profile' || activePage === 'settings' || activePage === 'meal-history' ? null : (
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
