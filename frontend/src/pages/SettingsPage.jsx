/**
 * @file pages/SettingsPage.jsx
 * @description Trang Cài đặt thông báo & Hiển thị (Notification & Display Preferences Page).
 * Lưu trữ cấu hình bật/tắt các nhóm nhắc việc bếp nhà vào `localStorage` (`dm_settings`)
 * và hỗ trợ bắn thử thông báo kiểm tra lên chuông `NotificationMenu`.
 */
import { useState } from 'react'
import { CookingPot, ShoppingCart, Snowflake, HeartPulse, Rows3, Send } from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import { useApp } from '@/context/AppContext'

/** Khóa lưu trữ cấu hình cài đặt người dùng trong `localStorage`. */
const KEY = 'dm_settings'

const DEFAULTS = {
  notifyMeal: true,
  notifyShopping: true,
  notifyFridge: true,
  notifyFamily: true,
  compact: false,
}

const ROWS = [
  ['notifyMeal', CookingPot, 'rust', 'Nhắc giờ nấu ăn', 'Thông báo khi đến giờ vào bếp theo thực đơn trong ngày'],
  ['notifyShopping', ShoppingCart, 'amber', 'Nhắc đi chợ', 'Thông báo danh sách nguyên liệu còn thiếu cần mua'],
  ['notifyFridge', Snowflake, 'sky', 'Cảnh báo thực phẩm tủ lạnh', 'Nhắc giải cứu nguyên liệu sắp hết hạn trong 24h'],
  ['notifyFamily', HeartPulse, 'plum', 'Lưu ý khẩu vị & dị ứng gia đình', 'Cảnh báo khi món ăn có nguyên liệu trùng dị ứng thành viên'],
  ['compact', Rows3, 'olive', 'Giao diện gọn', 'Giảm khoảng cách giữa các thành phần'],
]

/**
 * Hiển thị danh sách công tắc (Switch) cài đặt thông báo/hiển thị và nút gửi thông báo thử nghiệm.
 *
 * Đầu vào: Không có.
 * Đầu ra: JSX.Element
 */
export default function SettingsPage() {
  const toast = useToast()
  const { pushNotification } = useApp()
  const [s, setS] = useState(() => ({ ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }))

  /**
   * Đảo trạng thái bật/tắt của khóa cài đặt `k` và lưu ngay xuống `localStorage`.
   *
   * Đầu vào: k (string) — Mã cài đặt (VD: `'notifyMeal'`, `'compact'`).
   * Đầu ra: void
   */
  function toggle(k) {
    const next = { ...s, [k]: !s[k] }
    setS(next)
    localStorage.setItem(KEY, JSON.stringify(next))
    toast('Đã lưu cài đặt')
  }

  /**
   * Tạo và đẩy một thông báo mẫu lên chuông `NotificationMenu` để người dùng kiểm tra hoạt động thông báo.
   *
   * Đầu vào: Không có.
   * Đầu ra: void
   */
  function handleSendTestNotification() {
    pushNotification({
      category: 'meal',
      title: 'Nhắc nhở từ Bếp DailyMeal',
      message: 'Đã đến giờ chuẩn bị bữa cơm gia đình! Bấm vào đây để mở chế độ Vào bếp rảnh tay.',
      targetPage: 'cook',
      actionLabel: 'Vào bếp ngay',
    })
    toast('Đã gửi 1 thông báo thử nghiệm lên chuông thông báo!')
  }

  return (
    <section id="page-settings">
      <div className="page-intro-row">
        <p className="page-intro">Tuỳ chỉnh các thông báo nhắc việc bếp nhà và trải nghiệm DailyMeal.</p>
        <button
          type="button"
          className="btn-plan-outline"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
          onClick={handleSendTestNotification}
        >
          <Send size={14} strokeWidth={2.2} />
          <span>Gửi thông báo thử nghiệm</span>
        </button>
      </div>

      <div className="account-list">
        {ROWS.map(([k, Icon, tone, t, d]) => (
          <div key={k} className="account-row is-static">
            <span className={'icon-chip tone-' + tone}><Icon size={19} strokeWidth={2} /></span>
            <span className="row-text">
              <strong>{t}</strong>
              <small className="pf-muted">{d}</small>
            </span>
            <button
              id={'set-' + k}
              role="switch"
              aria-checked={s[k]}
              className={'switch' + (s[k] ? ' on' : '')}
              onClick={() => toggle(k)}
            >
              <i />
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
