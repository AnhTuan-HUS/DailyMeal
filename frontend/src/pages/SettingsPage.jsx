/**
 * @file pages/SettingsPage.jsx
 * @description Trang Cài đặt tài khoản (Account Settings Page).
 * Tập trung 100% vào chức năng bảo mật hoạt động thật với Backend:
 * Đổi mật khẩu (kiểm tra mật khẩu mạnh) và luồng Quên mật khẩu qua OTP Email.
 */
import { useEffect, useState } from 'react'
import { Eye, EyeOff, Lock } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { authApi, PASSWORD_HINT, validateStrongPassword } from '@/services/authApi'
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal'

/**
 * Trang Cài đặt tài khoản: Đổi mật khẩu & Khôi phục mật khẩu OTP.
 *
 * @param {object} props
 * @param {(page: string) => void} [props.onNavigate] - Hàm điều hướng trang sau khi đổi mật khẩu thành công.
 * @returns {JSX.Element}
 */
export default function SettingsPage({ onNavigate }) {
  const { user, logout, openAuth } = useAuth()
  const toast = useToast()

  // Trạng thái Đổi mật khẩu
  const [pw, setPw] = useState({ oldPassword: '', newPassword: '', confirm: '' })
  const [showPw, setShowPw] = useState({ old: false, new: false, confirm: false })
  const [loadingPw, setLoadingPw] = useState(false)
  const [pwErr, setPwErr] = useState({ oldPassword: '', newPassword: '', confirm: '', form: '' })
  const [showForgotModal, setShowForgotModal] = useState(false)

  // Dọn thuộc tính data-theme cũ (nếu phiên trước từng lưu chế độ tối chưa hỗ trợ)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-theme')
    }
  }, [])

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

  return (
    <section id="page-settings" className="st-page">
      <header className="st-head">
        <h1 className="st-title">Cài đặt tài khoản</h1>
        <p className="st-subtitle">
          Quản lý đổi mật khẩu và bảo mật tài khoản của bạn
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
