/**
 * @file components/auth/AuthSplitLayout.jsx
 * @description Khung giao diện xác thực 2 cột dùng chung cho tất cả các màn hình:
 *   Đăng nhập, Đăng ký, Quên mật khẩu, Xác thực mã OTP và Đặt lại mật khẩu mới.
 *
 * - Cột trái: Nền xanh lá dịu điểm cành lá màu nước góc trên phải (`auth-botanical-leaves.png`),
 *   logo chính thức của dự án (`<BrandLogo />`), thông điệp thương hiệu, 3 nhãn giá trị cốt lõi
 *   và tranh minh họa 4 đầu bếp DailyMeal cùng nấu ăn (`auth-chefs-kitchen.jpg`).
 * - Cột phải: Thanh nhận diện `<BrandLogo />` và nút đóng căn thẳng hàng với biểu mẫu chính.
 */
import { CalendarDays, Flame, Sprout, X } from 'lucide-react'
import BrandLogo from '@/components/common/BrandLogo'
import authBotanicalLeaves from '@/assets/auth-botanical-leaves.png'
import authChefsKitchen from '@/assets/auth-chefs-kitchen.jpg'

const FEATURE_PILLS = [
  { icon: Sprout, label: 'Gợi ý mâm cơm 30 giây' },
  { icon: CalendarDays, label: 'Kế hoạch tuần tiện lợi' },
  { icon: Flame, label: 'Cân bằng dinh dưỡng' },
]

/**
 * Khung thẻ xác thực 2 cột thống nhất cho toàn bộ quy trình Đăng nhập / Đăng ký / Quên mật khẩu / OTP.
 *
 * @param {object} props
 * @param {React.ReactNode} props.children - Nội dung biểu mẫu ở cột bên phải.
 * @param {() => void} props.onClose - Hàm đóng hộp thoại xác thực.
 * @param {string} [props.ariaLabelledBy] - ID tiêu đề dùng cho thuộc tính `aria-labelledby`.
 * @param {boolean} [props.embedded=false] - Nếu `true`, chỉ render phần thẻ `.auth-split-card` (không bọc `.auth-overlay`).
 * @param {boolean} [props.lockScroll=false] - Nếu `true`, khóa cuộn dọc ở cột phải để giữ gọn trọn 1 màn hình (VD: trang nhập OTP).
 * @returns {JSX.Element}
 */
export default function AuthSplitLayout({
  children,
  onClose,
  ariaLabelledBy,
  embedded = false,
  lockScroll = false,
}) {
  const card = (
    <div
      className="auth-split-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
    >
      {/* CỘT TRÁI: Không gian giới thiệu thương hiệu + Cành lá màu nước góc trên phải + 3 giá trị cốt lõi + Tranh 4 đầu bếp nấu ăn */}
      <aside className="auth-split-left" aria-label="Giới thiệu DailyMeal">
        <img
          className="auth-split-leaves"
          src={authBotanicalLeaves}
          alt=""
          aria-hidden="true"
          draggable={false}
        />

        <div className="auth-split-left-top">
          <div className="auth-split-brand">
            <BrandLogo size="header" />
          </div>

          <h2 className="auth-split-hero">
            Ăn ngon mỗi ngày
            <span>Cùng DailyMeal</span>
          </h2>

          <p className="auth-split-desc">
            Trợ lý bữa ăn thông minh giúp bạn lên thực đơn, chuẩn bị nguyên liệu và cân bằng dinh dưỡng cho cả gia đình.
          </p>

          <div className="auth-split-pills">
            {FEATURE_PILLS.map(({ icon: Icon, label }) => (
              <span key={label} className="auth-split-pill">
                <Icon size={13} strokeWidth={2.1} aria-hidden="true" />
                <span>{label}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Tranh minh họa 4 đầu bếp DailyMeal cùng nhau nấu ăn trong gian bếp ấm cúng */}
        <div className="auth-split-media">
          <img
            src={authChefsKitchen}
            alt="Minh họa đội ngũ đầu bếp DailyMeal cùng nhau nấu bữa cơm gia đình ấm cúng"
          />
        </div>
      </aside>

      {/* CỘT PHẢI: Thanh nhận diện thẳng hàng với form + nút đóng + biểu mẫu tương tác */}
      <div className={`auth-split-right${lockScroll ? ' auth-split-right--locked' : ''}`}>
        <div className="auth-split-right-head">
          <div className="auth-split-right-brand">
            <BrandLogo size="header" />
          </div>

          <button
            type="button"
            className="auth-split-close"
            aria-label="Đóng"
            onClick={onClose}
          >
            <X size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        <div className="auth-split-body">{children}</div>
      </div>
    </div>
  )

  if (embedded) return card

  return <div className="auth-overlay auth-overlay--split">{card}</div>
}
