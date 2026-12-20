/**
 * @file components/layout/UserMenu.jsx
 * @description Menu thả xuống (Dropdown Menu) tại biểu tượng bánh răng cài đặt ở góc trên bên phải.
 * Cung cấp lối tắt tới Hồ sơ cá nhân, Cài đặt tài khoản, Hướng dẫn sử dụng, Quản trị hệ thống (nếu có quyền) và Đăng xuất.
 */
import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronDown, LifeBuoy, LogOut, ShieldCheck, SlidersHorizontal, User } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { getInitials } from '@/utils/user'

/** Danh sách các mục cơ bản trong menu tài khoản của mọi người dùng đã đăng nhập. */
const BASE_ITEMS = [
  { Icon: User, label: 'Hồ sơ cá nhân', page: 'profile' },
  { Icon: SlidersHorizontal, label: 'Cài đặt tài khoản', page: 'settings' },
  { Icon: BookOpen, label: 'Hướng dẫn sử dụng', page: 'guide' },
  { Icon: LifeBuoy, label: 'Hỗ trợ & Liên hệ', action: 'contact' },
]

/** Các quyền cho phép hiển thị thêm lối tắt vào trang Quản trị hệ thống. */
const ADMIN_PERMS = ['user:manage', 'role:manage', 'permission:manage']

/**
 * Hiển thị nút bánh răng mở menu tài khoản cá nhân và xử lý luồng Đăng xuất.
 *
 * Đầu vào:
 *   props ({ onNavigate: (page: string) => void }): Hàm chuyển trang khi chọn mục trong menu.
 * Đầu ra:
 *   JSX.Element
 */
export default function UserMenu({ onNavigate }) {
  const { user, logout, hasPermission } = useAuth()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  const items = ADMIN_PERMS.some(hasPermission)
    ? [...BASE_ITEMS.slice(0, 3), { Icon: ShieldCheck, label: 'Quản trị hệ thống', page: 'admin' }, ...BASE_ITEMS.slice(3)]
    : BASE_ITEMS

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
    if (item.action === 'contact') {
      toast('Hotline hỗ trợ: 1900 8888 • Email: hotro@dailymeal.vn')
      return
    }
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
                className="ud-item"
                onClick={() => handleItemClick(it)}
              >
                <span className="ud-ico"><it.Icon size={17} strokeWidth={2} /></span>
                <span className="ud-text">{it.label}</span>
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
