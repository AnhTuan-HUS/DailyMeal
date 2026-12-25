/**
 * @file pages/AccountPage.jsx
 * @description Trang tổng quan Tài khoản & Cài đặt (Account Hub Page).
 * Hiển thị thẻ tóm tắt hồ sơ người dùng và danh sách lối tắt tới Hồ sơ của tôi, Quản lý gia đình,
 * Lịch sử mâm cơm, Cài đặt tài khoản (đổi mật khẩu, thông báo, giao diện) và Hướng dẫn sử dụng.
 */
import { BookOpen, Bookmark, CalendarDays, ChevronRight, CircleUserRound, Settings, Users } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useApp } from '@/context/AppContext'
import { getInitials } from '@/utils/user'

/**
 * Hiển thị trang Tài khoản & Cài đặt (yêu cầu đã đăng nhập, nếu chưa sẽ hiện lời nhắc mở hộp thoại Đăng nhập).
 *
 * Đầu vào:
 *   props ({ onNavigate?: (page: string) => void }): Hàm chuyển sang trang con tương ứng.
 * Đầu ra:
 *   JSX.Element
 */
export default function AccountPage({ onNavigate }) {
  const { user, isAuthenticated, openAuth } = useAuth()
  const { members = [], saved } = useApp()

  if (!isAuthenticated) {
    return (
      <div className="panel" style={{ padding: '24px', textAlign: 'center' }}>
        Vui lòng <button className="link-btn" onClick={() => openAuth('login')}>đăng nhập</button> để xem tài khoản.
      </div>
    )
  }

  const memberCount = Array.isArray(members) ? members.length : 0
  const savedCount = saved instanceof Set ? saved.size : Array.isArray(saved) ? saved.length : 0

  const rows = [
    { Icon: CircleUserRound, tone: 'wine', label: 'Hồ sơ của tôi', desc: 'Quản lý thông tin cá nhân, ảnh đại diện và thông tin bổ sung', action: () => onNavigate && onNavigate('profile') },
    { Icon: Users, tone: 'olive', label: 'Quản lý gia đình', desc: `${memberCount} thành viên · Khẩu vị, dị ứng và thông tin dinh dưỡng`, action: () => onNavigate && onNavigate('family') },
    { Icon: CalendarDays, tone: 'amber', label: 'Lịch sử mâm cơm', desc: 'Xem lại các mâm cơm gia đình đã thực hiện và nấu lại nhanh', action: () => onNavigate && onNavigate('meal-history') },
    { Icon: BookOpen, tone: 'plum', label: 'Hướng dẫn sử dụng ứng dụng', desc: '5 bước để có bữa cơm ngon mỗi ngày', action: () => onNavigate && onNavigate('guide') },
    { Icon: Bookmark, tone: 'rust', label: 'Đã lưu', desc: `${savedCount} món ăn yêu thích bạn đã lưu lại`, action: () => onNavigate && onNavigate('saved') },
    { Icon: Settings, tone: 'sky', label: 'Cài đặt tài khoản', desc: 'Đổi mật khẩu, cài đặt thông báo, giao diện và ngôn ngữ', action: () => onNavigate && onNavigate('settings') },
  ]

  return (
    <section id="page-account">
      <p className="page-intro">Quản lý thông tin và trải nghiệm DailyMeal của bạn.</p>

      {/* 1. Thẻ đại diện tóm tắt người dùng */}
      <div
        className="panel account-profile"
        onClick={() => onNavigate && onNavigate('profile')}
        title="Bấm để chỉnh sửa hồ sơ cá nhân"
      >
        <div className="avatar" style={{ width: 56, height: 56, fontSize: 18 }}>
          {user.avatarUrl ? <img src={user.avatarUrl} alt={user.fullName} className="avatar-img" /> : getInitials(user.fullName)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ fontSize: 16 }}>{user.fullName}</strong>
          <div className="pf-muted">{user.email}</div>
        </div>
        <ChevronRight size={18} strokeWidth={2.2} className="arrow-ico" />
      </div>

      {/* 2. Danh sách các mục điều hướng cài đặt & trợ giúp */}
      <div className="account-list">
        {rows.map(({ Icon, tone, label, desc, action }) => (
          <button type="button" key={label} className="account-row" onClick={action}>
            <span className={'icon-chip tone-' + tone}><Icon size={19} strokeWidth={2} /></span>
            <span className="row-text">
              <strong>{label}</strong>
              <small className="pf-muted">{desc}</small>
            </span>
            <ChevronRight size={18} strokeWidth={2.2} className="arrow-ico" />
          </button>
        ))}
      </div>
    </section>
  )
}
