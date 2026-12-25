/**
 * @file components/layout/UserMenu.jsx
 * @description Menu thả xuống (Dropdown Menu) của tài khoản ở góc trên bên phải.
 * Cung cấp lối tắt tới Hồ sơ của tôi, Quản lý gia đình, Lịch sử mâm cơm, Hướng dẫn sử dụng,
 * Quản trị hệ thống (nếu có quyền), Đã lưu (ngay phía trên Cài đặt tài khoản), Cài đặt tài khoản (cuối danh sách) và Đăng xuất.
 */
import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  CircleUserRound,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getInitials } from '@/utils/user'

/** Các quyền cho phép hiển thị thêm lối tắt vào trang Quản trị hệ thống. */
const ADMIN_PERMS = ['user:manage', 'role:manage', 'permission:manage']

/**
 * Biểu tượng thiết kế riêng cho mục "Đã lưu": thẻ đánh dấu trang (bookmark) kết hợp trái tim nhỏ ở tâm,
 * đồng bộ nét vẽ mảnh và bảng màu xanh lá của toàn bộ menu tài khoản.
 *
 * @param {object} props
 * @param {number} [props.size=18] - Kích thước chiều rộng/cao (px).
 * @param {number} [props.strokeWidth=1.9] - Độ dày nét vẽ.
 * @returns {JSX.Element}
 */
function SavedCollectionIcon({ size = 18, strokeWidth = 1.9 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Khung thẻ đánh dấu trang bo mềm */}
      <path d="M5 4.8C5 3.81 5.81 3 6.8 3h10.4C18.19 3 19 3.81 19 4.8V21l-7-4.2L5 21V4.8Z" />
      {/* Trái tim nhỏ biểu trưng cho món ăn yêu thích đã lưu */}
      <path
        d="M12 13.15s-3.1-1.95-3.1-4.05a1.85 1.85 0 0 1 3.1-1.32 1.85 1.85 0 0 1 3.1 1.32c0 2.1-3.1 4.05-3.1 4.05Z"
        fill="currentColor"
        fillOpacity="0.16"
      />
    </svg>
  )
}

/**
 * Hiển thị nút mở menu tài khoản cá nhân và xử lý điều hướng nhanh + Đăng xuất.
 *
 * Đầu vào:
 *   props ({ onNavigate: (page: string) => void }): Hàm chuyển trang khi chọn mục trong menu.
 * Đầu ra:
 *   JSX.Element
 */
export default function UserMenu({ onNavigate }) {
  const { user, logout, hasPermission } = useAuth()
  const { members = [], saved } = useApp()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  const memberCount = Array.isArray(members) ? members.length : 0
  const savedCount = saved instanceof Set ? saved.size : Array.isArray(saved) ? saved.length : 0
  const isAdmin = ADMIN_PERMS.some(hasPermission)

  /**
   * Thứ tự menu chuẩn:
   * Hồ sơ của tôi -> Quản lý gia đình -> Lịch sử mâm cơm -> Hướng dẫn sử dụng -> [Quản trị hệ thống]
   * -> Đã lưu (ngay phía trên Cài đặt tài khoản) -> Cài đặt tài khoản (cuối danh sách).
   */
  const items = [
    { Icon: CircleUserRound, label: 'Hồ sơ của tôi', page: 'profile' },
    {
      Icon: Users,
      label: 'Quản lý gia đình',
      sub: `${memberCount} thành viên`,
      page: 'family',
    },
    { Icon: CalendarDays, label: 'Lịch sử mâm cơm', page: 'meal-history' },
    { Icon: BookOpen, label: 'Hướng dẫn sử dụng', page: 'guide' },
    ...(isAdmin ? [{ Icon: ShieldCheck, label: 'Quản trị hệ thống', page: 'admin' }] : []),
    {
      Icon: SavedCollectionIcon,
      label: 'Đã lưu',
      sub: `${savedCount} món ăn`,
      page: 'saved',
    },
    { Icon: Settings, label: 'Cài đặt tài khoản', page: 'settings' },
  ]

  // Tự động đóng menu khi người dùng bấm chuột ra ngoài vùng dropdown hoặc nhấn phím Escape
  useEffect(() => {
    if (!open) return
    const onDown = e => ref.current && !ref.current.contains(e.target) && setOpen(false)
    const onKey = e => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  /**
   * Đóng menu, gọi `logout()` xóa phiên đăng nhập, đưa về Trang chủ và hiện thông báo xác nhận.
   *
   * Đầu vào: Không có.
   * Đầu ra: Promise<void>
   */
  async function handleLogout() {
    setOpen(false)
    await logout()
    onNavigate('home')
    toast('Bạn đã đăng xuất')
  }

  /**
   * Xử lý sự kiện khi người dùng chọn một mục chức năng trong danh sách thả xuống.
   *
   * Đầu vào: item ({ page?: string, action?: string }) — Mục menu vừa được bấm.
   * Đầu ra: void
   */
  function handleItemClick(item) {
    setOpen(false)
    if (item.page) {
      onNavigate(item.page)
    }
  }

  const displayFirst = String(user?.fullName || '').trim().split(/\s+/).slice(-1)[0] || 'Tài khoản'

  return (
    <div className="user-menu" ref={ref}>
      <button
        id="btn-account"
        className="user-pill-btn"
        aria-label="Cài đặt & Tài khoản"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        title="Hồ sơ cá nhân & Cài đặt"
      >
        <span className="user-pill-avatar-wrap" aria-hidden="true">
          <span className="avatar user-pill-avatar">
            {user.avatarUrl ? <img src={user.avatarUrl} alt={user.fullName} className="avatar-img" /> : getInitials(user.fullName)}
          </span>
          <span className="user-avatar-dot" />
        </span>
        <span className="user-pill-name">{displayFirst}</span>
        <ChevronDown size={14} strokeWidth={2} className={`user-pill-chev${open ? ' is-open' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="user-dropdown" role="menu">
          <div className="ud-head" onClick={() => { setOpen(false); onNavigate('profile') }} style={{ cursor: 'pointer' }} title="Mở hồ sơ cá nhân">
            <div className="avatar">
              {user.avatarUrl ? <img src={user.avatarUrl} alt={user.fullName} className="avatar-img" /> : getInitials(user.fullName)}
            </div>
            <div>
              <div className="ud-name">{user.fullName}</div>
              <div className="ud-email">{user.email}</div>
            </div>
          </div>

          <div className="ud-list">
            {items.map((it, idx) => (
              <button
                key={it.page || it.action || idx}
                role="menuitem"
                className={`ud-item${it.sub ? ' ud-item--has-sub' : ''}`}
                onClick={() => handleItemClick(it)}
              >
                <span className="ud-ico"><it.Icon size={18} strokeWidth={1.9} /></span>
                <span className="ud-copy">
                  <span className="ud-text">{it.label}</span>
                  {it.sub && <span className="ud-sub">{it.sub}</span>}
                </span>
              </button>
            ))}
          </div>

          <button id="btn-logout" role="menuitem" className="ud-item ud-logout" onClick={handleLogout}>
            <span className="ud-ico" style={{ display: 'grid', placeItems: 'center' }}>
              <LogOut size={16} strokeWidth={2.2} />
            </span>
            <span className="ud-text">Đăng xuất</span>
          </button>
        </div>
      )}
    </div>
  )
}
