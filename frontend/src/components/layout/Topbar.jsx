/**
 * @file components/layout/Topbar.jsx
 * @description Thanh Header 2 tầng nền trắng đặc (không trong suốt, không làm mờ nội dung cuộn bên dưới):
 *   - Tầng 1: Logo DailyMeal bên trái · Thanh tìm kiếm luôn hiển thị cố định ở đúng chính giữa ·
 *     Thông báo & Tài khoản bên phải.
 *   - Tầng 2: Dải 5 tab điều hướng chính có kích thước đều nhau (`5 cột 1fr`) kéo dài từ đầu đến cuối
 *     kèm biểu tượng trực quan và trạng thái đang chọn xanh lá trẻ trung.
 */
import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChefHat, Home, Search, ShoppingCart } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import BrandLogo from '@/components/common/BrandLogo'
import HeaderSearchBox from '@/components/layout/HeaderSearchBox'
import NotificationMenu from '@/components/layout/NotificationMenu'
import UserMenu from '@/components/layout/UserMenu'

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

  let [eyebrow, title] = PAGE_TITLES[activePage] || PAGE_TITLES.home
  if (activePage === 'home') {
    const g = getGreeting()
    eyebrow = g.eyebrow
    if (isAuthenticated && user?.fullName) {
      title = `${g.text}, ${getFriendlyName(user.fullName)}!`
    }
  }

  return (
    <>
      <header
        className={`topbar-sticky${scrolled ? ' is-scrolled' : ''}`}
        aria-label="Điều hướng chính DailyMeal"
      >
        {/* TẦNG 1: Logo trái · Thanh tìm kiếm luôn hiển thị cố định ở chính giữa · Thông báo & Tài khoản phải */}
        <div className="topbar-bar">
          {/* Bên trái: Logo DailyMeal đồng bộ kích thước lớn chuẩn với Landing Page */}
          <button
            type="button"
            className="topbar-brand-btn group"
            aria-label="DailyMeal — Về Trang chủ"
            onClick={() => onNavigate('home')}
          >
            <BrandLogo size="header" className="topbar-logo" />
          </button>

          {/* Ở chính giữa: Thanh tìm kiếm thông minh cố định (lịch sử 10 món + gợi ý món & ảnh thật + nút tìm kiếm bên phải) */}
          <div className="topbar-center-slot">
            <HeaderSearchBox
              activeQuery={activeQuery}
              activePage={activePage}
              onNavigate={onNavigate}
            />
          </div>

          {/* Bên phải: Thông báo · Tài khoản (đã bỏ nút kính lúp bật/tắt tìm kiếm) */}
          <div className="top-actions">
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

        {/* TẦNG 2: Dải 5 tab điều hướng đều nhau kéo dài trọn chiều rộng khung */}
        <div className="topbar-subnav-wrap">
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
      </header>

      {/* Cụm breadcrumb gọn cho các trang có tiêu đề riêng, dòng chào 1 hàng cho Trang chủ, hoặc tiêu đề mặc định */}
      {CRUMB_LABELS[activePage] ? (
        <div className="topbar-intro-wrap topbar-intro-wrap--crumb">
          <nav className="topbar-crumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => onNavigate('home')}>Trang chủ</button>
            <span aria-hidden="true">/</span>
            <span>{CRUMB_LABELS[activePage]}</span>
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
