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

const VI_SURNAMES = new Set([
  'nguyễn', 'trần', 'lê', 'phạm', 'hoàng', 'huỳnh', 'phan', 'vũ', 'võ',
  'đặng', 'bùi', 'đỗ', 'hồ', 'ngô', 'dương', 'lý', 'đinh', 'đoàn', 'trịnh',
  'lương', 'trương', 'đào', 'phùng', 'mai', 'tô', 'tạ', 'cao', 'châu',
])

/**
 * Trích xuất tên gọi thân mật từ họ tên đầy đủ (hỗ trợ cả thứ tự Việt "Phạm Tuấn" lẫn thứ tự Tây "Tuấn Nguyễn").
 */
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

/**
 * Định dạng ngày hiện tại tiếng Việt ngắn gọn.
 */
function getTodayLabel() {
  const d = new Date()
  const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  return `${weekdays[d.getDay()]}, ${day}/${month}`
}

/**
 * Xác định lời chào theo khung giờ thực tế trong ngày (Sáng / Trưa / Chiều / Tối).
 *
 * Đầu vào: Không có.
 * Đầu ra: { eyebrow: string, text: string }
 */
function getGreeting() {
  const h = new Date().getHours()
  if (h >= 5 && h < 11) return { eyebrow: `Chào ngày mới · ${getTodayLabel()}`, text: 'Chào buổi sáng' }
  if (h >= 11 && h < 14) return { eyebrow: `Giờ cơm trưa · ${getTodayLabel()}`, text: 'Chào buổi trưa' }
  if (h >= 14 && h < 18) return { eyebrow: `Buổi chiều ấm áp · ${getTodayLabel()}`, text: 'Chào buổi chiều' }
  return { eyebrow: `Buổi tối sum vầy · ${getTodayLabel()}`, text: 'Chào buổi tối' }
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

  // 1. Lấy tiêu đề mặc định hoặc cá nhân hóa lời chào theo khung giờ & tên thân mật tại Trang chủ
  let [eyebrow, title] = PAGE_TITLES[activePage] || PAGE_TITLES.home
  if (activePage === 'home') {
    const g = getGreeting()
    eyebrow = g.eyebrow
    if (isAuthenticated && user?.fullName) {
      title = `${g.text}, ${getFriendlyName(user.fullName)}!`
    }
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
