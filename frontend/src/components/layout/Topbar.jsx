/**
 * @file components/layout/Topbar.jsx
 * @description Thanh tiêu đề trên cùng (Top Header Bar) của khu vực nội dung chính.
 * Tự động đổi tiêu đề theo trang hiện hành (hoặc lời chào cá nhân hóa theo khung giờ tại Trang chủ),
 * đồng thời hiển thị Chuông thông báo & Menu cài đặt khi người dùng đã đăng nhập.
 */
import { useAuth } from '@/context/AuthContext'
import NotificationMenu from '@/components/layout/NotificationMenu'
import UserMenu from '@/components/layout/UserMenu'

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

/**
 * Xác định lời chào và biểu tượng thời tiết theo giờ hệ thống hiện tại (Sáng / Chiều / Tối).
 *
 * Đầu vào: Không có.
 * Đầu ra: { eyebrow: string, text: string, icon: string }
 */
function getGreeting() {
  const h = new Date().getHours()
  if (h < 11) return { eyebrow: 'CHÀO NGÀY MỚI', text: 'Chào buổi sáng', icon: '🌞' }
  if (h < 18) return { eyebrow: 'BUỔI CHIỀU VUI VẺ', text: 'Chào buổi chiều', icon: '🌤️' }
  return { eyebrow: 'CHÀO BUỔI TỐI', text: 'Chào buổi tối', icon: '🌙' }
}

/**
 * Hiển thị thanh Topbar gồm cụm tiêu đề bên trái và cụm nút tác vụ tài khoản bên phải.
 *
 * Đầu vào:
 *   props ({ activePage: string, onNavigate: (page: string) => void }): Trang đang mở và hàm điều hướng.
 * Đầu ra:
 *   JSX.Element: Phần tử `<header className="topbar">`.
 */
export default function Topbar({ activePage, onNavigate }) {
  const { user, isAuthenticated, openAuth } = useAuth()

  // 1. Lấy tiêu đề mặc định hoặc cá nhân hóa lời chào theo tên riêng khi ở Trang chủ
  let [eyebrow, title] = PAGE_TITLES[activePage] || PAGE_TITLES.home
  if (activePage === 'home' && isAuthenticated) {
    const g = getGreeting()
    const firstName = user.fullName.trim().split(/\s+/).pop()
    eyebrow = g.eyebrow
    title = `${g.text}, ${firstName}! ${g.icon}`
  }

  // 2. Chỉ hiển thị Chuông thông báo & UserMenu khi đã đăng nhập; ngược lại hiện nút Đăng ký / Đăng nhập
  return (
    <header className="topbar">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="page-title">{title}</h1>
      </div>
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
    </header>
  )
}
