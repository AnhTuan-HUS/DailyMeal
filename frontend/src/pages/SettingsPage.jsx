/**
 * @file pages/SettingsPage.jsx
 * @description Trang Cài đặt tài khoản (Account Settings Page).
 * Gồm 3 khối chức năng rõ ràng:
 *   1. Đổi mật khẩu & Bảo mật tài khoản (tách riêng từ trang Hồ sơ cá nhân, giữ nguyên kiểm tra mật khẩu mạnh & luồng Quên mật khẩu OTP).
 *   2. Cài đặt thông báo (4 công tắc bật/tắt có dấu tích xanh theo thiết kế mới).
 *   3. Giao diện & Ngôn ngữ (Ngôn ngữ hiển thị, Chế độ hiển thị Sáng/Tối/Theo hệ thống, Đơn vị đo lường)
 *      cùng thanh nút hành động "Hủy" và "Lưu cài đặt".
 */
import { useEffect, useState } from 'react'
import { Check, ChevronDown, Eye, EyeOff, Lock } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { authApi, PASSWORD_HINT, validateStrongPassword } from '@/services/authApi'
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal'

/** Khóa lưu trữ cài đặt tài khoản (thông báo, giao diện & ngôn ngữ) trong `localStorage`. */
const SETTINGS_STORAGE_KEY = 'dm_account_settings_v2'

const DEFAULT_PREFS = {
  dailyMealSuggest: true,
  shoppingPrepRemind: true,
  weeklyRecipeNutrition: true,
  promoEmails: false,
  language: 'vi',
  themeMode: 'light',
  unitSystem: 'metric',
}

const NOTIFICATION_TOGGLES = [
  {
    key: 'dailyMealSuggest',
    label: 'Gợi ý mâm cơm hàng ngày (9:00 sáng & 4:30 chiều)',
  },
  {
    key: 'shoppingPrepRemind',
    label: 'Nhắc nhở danh sách đi chợ & chuẩn bị bữa ăn',
  },
  {
    key: 'weeklyRecipeNutrition',
    label: 'Thông báo cập nhật công thức mới & dinh dưỡng hàng tuần',
  },
  {
    key: 'promoEmails',
    label: 'Email tin tức & khuyến mãi từ Daily Meal',
  },
]

const THEME_OPTIONS = [
  { value: 'light', label: 'Sáng (Light Mode)' },
  { value: 'dark', label: 'Tối (Dark Mode)' },
  { value: 'system', label: 'Theo hệ thống' },
]

/** Đọc cài đặt tài khoản đã lưu từ `localStorage`. */
function loadAccountPrefs() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        return { ...DEFAULT_PREFS, ...parsed }
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return { ...DEFAULT_PREFS }
}

/** Đồng bộ thuộc tính `data-theme` trên thẻ gốc `<html>` theo lựa chọn chế độ hiển thị. */
function applyThemeMode(mode) {
  if (typeof document === 'undefined') return
  const resolved =
    mode === 'system'
      ? window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : mode
  document.documentElement.setAttribute('data-theme', resolved)
}

/**
 * Trang Cài đặt tài khoản: Đổi mật khẩu, Cài đặt thông báo, Giao diện & Ngôn ngữ và thanh nút Hủy / Lưu cài đặt.
 *
 * @param {object} props
 * @param {(page: string) => void} [props.onNavigate] - Hàm điều hướng trang sau khi đổi mật khẩu thành công.
 * @returns {JSX.Element}
 */
export default function SettingsPage({ onNavigate }) {
  const { user, logout, openAuth } = useAuth()
  const toast = useToast()

  // Trạng thái Đổi mật khẩu (tách từ ProfilePage)
  const [pw, setPw] = useState({ oldPassword: '', newPassword: '', confirm: '' })
  const [showPw, setShowPw] = useState({ old: false, new: false, confirm: false })
  const [loadingPw, setLoadingPw] = useState(false)
  const [pwErr, setPwErr] = useState({ oldPassword: '', newPassword: '', confirm: '', form: '' })
  const [showForgotModal, setShowForgotModal] = useState(false)

  // Trạng thái Cài đặt thông báo + Giao diện & Ngôn ngữ
  const [savedPrefs, setSavedPrefs] = useState(() => loadAccountPrefs())
  const [prefs, setPrefs] = useState(() => loadAccountPrefs())

  useEffect(() => {
    applyThemeMode(savedPrefs.themeMode)
  }, [savedPrefs.themeMode])

  function handleNewPwChange(val) {
    setPw(p => ({ ...p, newPassword: val }))
    if (pwErr.newPassword || pwErr.form) {
      const msg = val ? validateStrongPassword(val) : ''
      setPwErr(x => ({ ...x, newPassword: msg, form: '' }))
    }
  }

  function handleNewPwBlur() {
    if (!pw.newPassword) return
    setPwErr(x => ({ ...x, newPassword: validateStrongPassword(pw.newPassword) }))
  }

  function handleConfirmBlur() {
    if (!pw.confirm) return
    setPwErr(x => ({
      ...x,
      confirm: pw.newPassword !== pw.confirm ? 'Mật khẩu xác nhận không khớp' : '',
    }))
  }

  /** Xử lý gửi yêu cầu đổi mật khẩu lên Backend và đăng xuất yêu cầu đăng nhập lại. */
  async function handleSavePassword(e) {
    e.preventDefault()
    const rawOld = pw.oldPassword
    const rawNew = pw.newPassword
    const rawConfirm = pw.confirm

    const nextErr = { oldPassword: '', newPassword: '', confirm: '', form: '' }
    if (!rawOld) {
      nextErr.oldPassword = 'Vui lòng nhập mật khẩu hiện tại'
    }

    const strongErr = validateStrongPassword(rawNew)
    if (strongErr) {
      nextErr.newPassword = strongErr
    } else if (rawOld && rawNew === rawOld) {
      nextErr.newPassword = 'Mật khẩu mới không được trùng với mật khẩu cũ!'
    }

    if (!rawConfirm) {
      nextErr.confirm = 'Vui lòng nhập lại mật khẩu mới để xác nhận'
    } else if (rawNew !== rawConfirm) {
      nextErr.confirm = 'Mật khẩu xác nhận không khớp'
    }

    if (nextErr.oldPassword || nextErr.newPassword || nextErr.confirm) {
      setPwErr(nextErr)
      return
    }

    setLoadingPw(true)
    try {
      await authApi.changePassword(user.id, {
        oldPassword: rawOld,
        newPassword: rawNew,
      })
      setPw({ oldPassword: '', newPassword: '', confirm: '' })
      setPwErr({ oldPassword: '', newPassword: '', confirm: '', form: '' })
      onNavigate?.('home')
      await logout()
      openAuth('login')
      toast('Đã đổi mật khẩu thành công! Vui lòng đăng nhập lại.')
    } catch (ex) {
      const message = ex.message || 'Không thể đổi mật khẩu'
      if (message.includes('hiện tại') || message.includes('không chính xác')) {
        setPwErr(x => ({ ...x, oldPassword: message, form: '' }))
      } else if (message.includes('trùng với mật khẩu cũ')) {
        setPwErr(x => ({ ...x, newPassword: message, form: '' }))
      } else {
        setPwErr(x => ({ ...x, form: message }))
      }
    } finally {
      setLoadingPw(false)
    }
  }

  function toggleNotification(key) {
    setPrefs(prev => ({ ...prev, [key]: !prev[key] }))
  }

  /** Khôi phục lại cấu hình Cài đặt thông báo & Giao diện đã lưu gần nhất. */
  function handleCancelPrefs() {
    setPrefs(savedPrefs)
    applyThemeMode(savedPrefs.themeMode)
    toast('Đã hủy các thay đổi chưa lưu')
  }

  /** Lưu cấu hình Cài đặt thông báo + Giao diện & Ngôn ngữ xuống `localStorage`. */
  function handleSavePrefs() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      // Bỏ qua lỗi lưu trữ
    }
    setSavedPrefs(prefs)
    applyThemeMode(prefs.themeMode)
    toast('Đã lưu cài đặt tài khoản thành công!')
  }

  return (
    <section id="page-settings" className="st-page">
      <header className="st-head">
        <h1 className="st-title">Cài đặt tài khoản</h1>
        <p className="st-subtitle">
          Quản lý bảo mật mật khẩu, tùy chọn thông báo, giao diện và ngôn ngữ hiển thị
        </p>
      </header>

      {/* Khối 1: Đổi mật khẩu (tách riêng từ trang Hồ sơ cá nhân) */}
      <form className="st-card" onSubmit={handleSavePassword} noValidate>
        <div className="st-card-head">
          <div className="st-card-head-left">
            <span className="st-card-icon" aria-hidden="true">
              <Lock size={18} strokeWidth={2.1} />
            </span>
            <div>
              <h2 className="st-card-title">Đổi mật khẩu</h2>
              <p className="st-card-desc">
                Cập nhật mật khẩu định kỳ để bảo vệ tài khoản và dữ liệu bữa ăn gia đình
              </p>
            </div>
          </div>

          <button
            type="button"
            id="btn-forgot-password"
            className="st-forgot-link"
            onClick={() => setShowForgotModal(true)}
          >
            Quên mật khẩu hiện tại?
          </button>
        </div>

        <div className="st-pw-grid">
          <div className="pf2-field st-pw-full">
            <label htmlFor="pf-oldPassword">Mật khẩu hiện tại</label>
            <div className="pf-pw-input-wrap">
              <input
                id="pf-oldPassword"
                type={showPw.old ? 'text' : 'password'}
                className={pwErr.oldPassword ? 'is-invalid' : ''}
                placeholder="Nhập mật khẩu hiện tại"
                value={pw.oldPassword}
                onChange={e => {
                  setPw(p => ({ ...p, oldPassword: e.target.value }))
                  if (pwErr.oldPassword) setPwErr(x => ({ ...x, oldPassword: '' }))
                }}
              />
              <button
                type="button"
                className="pf-pw-toggle"
                onClick={() => setShowPw(s => ({ ...s, old: !s.old }))}
                aria-label={showPw.old ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
              >
                {showPw.old ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
              </button>
            </div>
            {pwErr.oldPassword && (
              <span className="pf-field-error" role="alert">{pwErr.oldPassword}</span>
            )}
          </div>

          <div className="pf2-field">
            <label htmlFor="pf-newPassword">Mật khẩu mới</label>
            <div className="pf-pw-input-wrap">
              <input
                id="pf-newPassword"
                type={showPw.new ? 'text' : 'password'}
                className={pwErr.newPassword ? 'is-invalid' : ''}
                placeholder="Nhập mật khẩu mới"
                minLength={8}
                maxLength={100}
                value={pw.newPassword}
                onChange={e => handleNewPwChange(e.target.value)}
                onBlur={handleNewPwBlur}
                aria-describedby="pf-newPassword-hint"
              />
              <button
                type="button"
                className="pf-pw-toggle"
                onClick={() => setShowPw(s => ({ ...s, new: !s.new }))}
                aria-label={showPw.new ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
              >
                {showPw.new ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
              </button>
            </div>
            <span id="pf-newPassword-hint" className="pf-hint">{PASSWORD_HINT}</span>
            {pwErr.newPassword && (
              <span className="pf-field-error" role="alert">{pwErr.newPassword}</span>
            )}
          </div>

          <div className="pf2-field">
            <label htmlFor="pf-confirm">Xác nhận mật khẩu mới</label>
            <div className="pf-pw-input-wrap">
              <input
                id="pf-confirm"
                type={showPw.confirm ? 'text' : 'password'}
                className={pwErr.confirm ? 'is-invalid' : ''}
                placeholder="Nhập lại mật khẩu mới"
                minLength={8}
                maxLength={100}
                value={pw.confirm}
                onChange={e => {
                  setPw(p => ({ ...p, confirm: e.target.value }))
                  if (pwErr.confirm) setPwErr(x => ({ ...x, confirm: '' }))
                }}
                onBlur={handleConfirmBlur}
              />
              <button
                type="button"
                className="pf-pw-toggle"
                onClick={() => setShowPw(s => ({ ...s, confirm: !s.confirm }))}
                aria-label={showPw.confirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
              >
                {showPw.confirm ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
              </button>
            </div>
            {pwErr.confirm && (
              <span className="pf-field-error" role="alert">{pwErr.confirm}</span>
            )}
          </div>
        </div>

        {pwErr.form && <div className="auth-error" role="alert" style={{ marginTop: 12 }}>{pwErr.form}</div>}

        <div className="st-pw-footer">
          <button id="pf-change-pw" type="submit" className="st-btn-save" disabled={loadingPw}>
            {loadingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </button>
        </div>
      </form>

      {/* Khối 2: Cài đặt thông báo (đúng thiết kế Hình 4) */}
      <section className="st-card" aria-labelledby="st-notif-heading">
        <h2 id="st-notif-heading" className="st-card-title st-card-title--solo">
          Cài đặt thông báo
        </h2>

        <div className="st-toggle-list">
          {NOTIFICATION_TOGGLES.map(item => {
            const isOn = Boolean(prefs[item.key])
            return (
              <div key={item.key} className="st-toggle-row">
                <button
                  id={`set-${item.key}`}
                  type="button"
                  role="switch"
                  aria-checked={isOn}
                  aria-label={item.label}
                  className={`st-switch${isOn ? ' is-on' : ''}`}
                  onClick={() => toggleNotification(item.key)}
                >
                  <span className="st-switch-check" aria-hidden="true">
                    {isOn && <Check size={11} strokeWidth={3.2} />}
                  </span>
                  <span className="st-switch-thumb" aria-hidden="true" />
                </button>
                <label htmlFor={`set-${item.key}`} className="st-toggle-label">
                  {item.label}
                </label>
              </div>
            )
          })}
        </div>
      </section>

      {/* Khối 3: Giao diện & Ngôn ngữ (đúng thiết kế Hình 4) */}
      <section className="st-card" aria-labelledby="st-appearance-heading">
        <h2 id="st-appearance-heading" className="st-card-title st-card-title--solo">
          Giao diện &amp; Ngôn ngữ
        </h2>

        <div className="st-pref-rows">
          <div className="st-pref-row">
            <label htmlFor="st-language" className="st-pref-label">Ngôn ngữ hiển thị</label>
            <div className="st-select-wrap">
              <select
                id="st-language"
                value={prefs.language}
                onChange={e => setPrefs(prev => ({ ...prev, language: e.target.value }))}
              >
                <option value="vi">Tiếng Việt (Mặc định)</option>
                <option value="en">English</option>
              </select>
              <ChevronDown size={15} strokeWidth={2} className="st-select-chev" aria-hidden="true" />
            </div>
          </div>

          <div className="st-pref-row">
            <span className="st-pref-label">Chế độ hiển thị</span>
            <div className="st-radio-group" role="radiogroup" aria-label="Chế độ hiển thị">
              {THEME_OPTIONS.map(opt => (
                <label
                  key={opt.value}
                  className={`pf2-radio-opt${prefs.themeMode === opt.value ? ' is-checked' : ''}`}
                >
                  <input
                    type="radio"
                    name="st-theme-mode"
                    value={opt.value}
                    checked={prefs.themeMode === opt.value}
                    onChange={() => setPrefs(prev => ({ ...prev, themeMode: opt.value }))}
                  />
                  <span className="pf2-radio-dot" aria-hidden="true" />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="st-pref-row">
            <label htmlFor="st-units" className="st-pref-label">Đơn vị đo lường</label>
            <div className="st-select-wrap">
              <select
                id="st-units"
                value={prefs.unitSystem}
                onChange={e => setPrefs(prev => ({ ...prev, unitSystem: e.target.value }))}
              >
                <option value="metric">Gram, Mililit, Kcal</option>
                <option value="imperial">Ounce, Cup, Kcal</option>
              </select>
              <ChevronDown size={15} strokeWidth={2} className="st-select-chev" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      {/* Thanh nút hành động cuối trang (đúng Hình 5: Hủy · Lưu cài đặt) */}
      <div className="st-actions-bar">
        <button
          type="button"
          className="st-btn-cancel"
          onClick={handleCancelPrefs}
        >
          Hủy
        </button>
        <button
          type="button"
          id="st-save-prefs"
          className="st-btn-save"
          onClick={handleSavePrefs}
        >
          Lưu cài đặt
        </button>
      </div>

      {/* Modal Khôi phục mật khẩu (3 bước: Email -> OTP -> Đặt lại mật khẩu) */}
      {showForgotModal && (
        <ForgotPasswordModal
          defaultEmail={user?.email || ''}
          onClose={() => setShowForgotModal(false)}
        />
      )}
    </section>
  )
}
