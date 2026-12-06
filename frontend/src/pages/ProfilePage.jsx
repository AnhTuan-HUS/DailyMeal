/**
 * @file pages/ProfilePage.jsx
 * @description Trang Hồ sơ cá nhân & Bảo mật mật khẩu (User Profile & Password Page).
 * Cho phép tải ảnh đại diện mới (kiểm tra định dạng ảnh & dung lượng <= 3MB), cập nhật họ tên hiển thị,
 * đổi mật khẩu có kiểm tra độ mạnh (`validateStrongPassword`) và mở luồng Quên mật khẩu OTP.
 */
import { useRef, useState } from 'react'
import { Camera, Check, Eye, EyeOff, Lock, User } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { authApi, PASSWORD_HINT, validateStrongPassword } from '@/services/authApi'
import { getInitials } from '@/utils/user'
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal'

/**
 * Hiển thị thẻ Hero thông tin người dùng và lưới 2 biểu mẫu: Thông tin cơ bản & Đổi mật khẩu.
 *
 * Đầu vào: Không có (lấy `user` và `refreshUser` trực tiếp từ `useAuth()`).
 * Đầu ra: JSX.Element
 */
export default function ProfilePage({ onNavigate }) {
  const { user, refreshUser, logout, openAuth } = useAuth()
  const toast = useToast()
  const fileInputRef = useRef(null)

  const [name, setName] = useState(user.fullName)
  const [avatarUrlInput, setAvatarUrlInput] = useState(user.avatarUrl || '')
  const [pw, setPw] = useState({ oldPassword: '', newPassword: '', confirm: '' })
  const [showPw, setShowPw] = useState({ old: false, new: false, confirm: false })
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [loadingAvatar, setLoadingAvatar] = useState(false)
  const [loadingPw, setLoadingPw] = useState(false)
  const [err, setErr] = useState({ profile: '', avatarUrl: '', oldPassword: '', newPassword: '', confirm: '', pwForm: '' })
  const [showForgotModal, setShowForgotModal] = useState(false)

  function triggerAvatarUpload() {
    if (!loadingAvatar) fileInputRef.current?.click()
  }

  async function handleAvatarFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return

    const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP)')
      e.target.value = ''
      return
    }
    if (file.size > 3 * 1024 * 1024) {
      toast('Kích thước ảnh tối đa là 3MB')
      e.target.value = ''
      return
    }

    setLoadingAvatar(true)
    try {
      const updated = await authApi.uploadAvatar(file)
      if (updated?.avatarUrl) setAvatarUrlInput(updated.avatarUrl)
      await refreshUser()
      toast('Đã cập nhật ảnh đại diện thành công!')
    } catch (ex) {
      const msg = ex.message || ''
      if (msg.includes('http://') || msg.includes('https://')) {
        toast('Máy chủ hiện yêu cầu đường dẫn ảnh http/https — bạn có thể dán URL ảnh ở ô bên dưới!')
      } else {
        toast(msg || 'Không thể tải ảnh đại diện lên máy chủ')
      }
    } finally {
      setLoadingAvatar(false)
      e.target.value = ''
    }
  }

  async function saveProfile(e) {
    e.preventDefault()
    const cleanedName = name.trim()
    const cleanedAvatar = avatarUrlInput.trim()

    if (!cleanedName || cleanedName.length < 2) {
      setErr(x => ({ ...x, profile: 'Họ và tên phải có ít nhất 2 ký tự (không tính khoảng trắng)' }))
      return
    }
    if (cleanedAvatar && !/^https?:\/\/\S+$/i.test(cleanedAvatar)) {
      setErr(x => ({ ...x, avatarUrl: 'Đường dẫn ảnh đại diện phải bắt đầu bằng http:// hoặc https://' }))
      return
    }

    setLoadingProfile(true)
    try {
      const payload = { fullName: cleanedName }
      if (cleanedAvatar) {
        payload.avatarUrl = cleanedAvatar
      } else if (user.avatarUrl && !cleanedAvatar) {
        payload.avatarUrl = null
      }
      await authApi.updateProfile(user.id, payload)
      setName(cleanedName)
      setAvatarUrlInput(cleanedAvatar)
      await refreshUser()
      setErr(x => ({ ...x, profile: '', avatarUrl: '' }))
      toast('Đã cập nhật thông tin cá nhân thành công!')
    } catch (ex) {
      setErr(x => ({ ...x, profile: ex.message || 'Không thể cập nhật hồ sơ' }))
    } finally {
      setLoadingProfile(false)
    }
  }

  function handleNewPwChange(val) {
    setPw(p => ({ ...p, newPassword: val }))
    if (err.newPassword || err.pwForm) {
      const msg = val ? validateStrongPassword(val) : ''
      setErr(x => ({ ...x, newPassword: msg, pwForm: '' }))
    }
  }

  function handleNewPwBlur() {
    if (!pw.newPassword) return
    const msg = validateStrongPassword(pw.newPassword)
    setErr(x => ({ ...x, newPassword: msg }))
  }

  function handleConfirmBlur() {
    if (!pw.confirm) return
    setErr(x => ({
      ...x,
      confirm: pw.newPassword !== pw.confirm ? 'Mật khẩu xác nhận không khớp' : '',
    }))
  }

  async function savePassword(e) {
    e.preventDefault()
    const rawOld = pw.oldPassword
    const rawNew = pw.newPassword
    const rawConfirm = pw.confirm

    const nextErr = { oldPassword: '', newPassword: '', confirm: '', pwForm: '' }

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
      setErr(x => ({ ...x, ...nextErr }))
      return
    }

    setLoadingPw(true)
    try {
      await authApi.changePassword(user.id, {
        oldPassword: rawOld,
        newPassword: rawNew,
      })
      setPw({ oldPassword: '', newPassword: '', confirm: '' })
      setErr(x => ({ ...x, oldPassword: '', newPassword: '', confirm: '', pwForm: '' }))
      onNavigate?.('home')
      await logout()
      openAuth('login')
      toast('Đã đổi mật khẩu thành công! Vui lòng đăng nhập lại.')
    } catch (ex) {
      const message = ex.message || 'Không thể đổi mật khẩu'
      if (message.includes('hiện tại') || message.includes('không chính xác')) {
        setErr(x => ({ ...x, oldPassword: message, pwForm: '' }))
      } else if (message.includes('trùng với mật khẩu cũ')) {
        setErr(x => ({ ...x, newPassword: message, pwForm: '' }))
      } else {
        setErr(x => ({ ...x, pwForm: message }))
      }
    } finally {
      setLoadingPw(false)
    }
  }

  return (
    <section id="page-profile" className="pf-page">
      {/* ── Thẻ đại diện người dùng (Hero Profile Card - Hình 3) ── */}
      <div className="pf-hero">
        <div className="pf-hero-main">
          <div className="pf-avatar-wrap">
            <div className="avatar pf-avatar-large" onClick={triggerAvatarUpload} title="Bấm để đổi ảnh đại diện">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="avatar-img" />
              ) : (
                getInitials(user.fullName)
              )}
            </div>
            <button
              type="button"
              className="pf-avatar-cam-btn"
              onClick={triggerAvatarUpload}
              aria-label="Đổi ảnh đại diện"
              title="Đổi ảnh đại diện"
            >
              <Camera size={14} strokeWidth={2.2} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="pf-avatar-file-input"
              onChange={handleAvatarFileChange}
            />
          </div>

          <div className="pf-hero-info">
            <h3>{user.fullName}</h3>
            <div className="pf-hero-email-row">
              <span className="pf-hero-email">{user.email}</span>
              <span className="badge-verified">
                <Check size={13} strokeWidth={2.6} />
                Đã xác thực
              </span>
            </div>
          </div>
        </div>

        <div className="pf-hero-actions">
          <button
            type="button"
            id="btn-upload-avatar"
            className="pf-upload-btn"
            onClick={triggerAvatarUpload}
            disabled={loadingAvatar}
          >
            {loadingAvatar ? 'Đang tải...' : 'Tải ảnh lên'}
          </button>
        </div>
      </div>

      {/* ── Lưới 2 cột biểu mẫu cập nhật thông tin & mật khẩu cân đối ── */}
      <div className="pf-grid">
        {/* Cột 1: Thông tin cơ bản (Hình 1 - không có nút Đổi email) */}
        <form className="pf-card-form" onSubmit={saveProfile} noValidate>
          <div className="pf-header">
            <div className="pf-header-icon" aria-hidden="true">
              <User size={20} strokeWidth={2} />
            </div>
            <div>
              <h4>Thông tin cơ bản</h4>
            </div>
          </div>

          <div className="pf-card-body">
            <div className="pf-field">
              <label htmlFor="pf-name">Họ và tên hiển thị</label>
              <input
                id="pf-name"
                type="text"
                className={err.profile ? 'is-invalid' : ''}
                value={name}
                onChange={e => {
                  setName(e.target.value)
                  if (err.profile) setErr(x => ({ ...x, profile: '' }))
                }}
                placeholder="Nhập họ và tên đầy đủ"
                maxLength={60}
                required
              />
              {err.profile ? (
                <span className="pf-field-error" role="alert">{err.profile}</span>
              ) : (
                <span className="pf-hint">Hiển thị trên thanh điều hướng và trong không gian gia đình.</span>
              )}
            </div>

            <div className="pf-field">
              <label htmlFor="pf-avatar-url">Đường dẫn ảnh đại diện (URL tùy chọn)</label>
              <input
                id="pf-avatar-url"
                type="url"
                className={err.avatarUrl ? 'is-invalid' : ''}
                value={avatarUrlInput}
                onChange={e => {
                  setAvatarUrlInput(e.target.value)
                  if (err.avatarUrl) setErr(x => ({ ...x, avatarUrl: '' }))
                }}
                placeholder="https://example.com/avatar.jpg"
              />
              {err.avatarUrl ? (
                <span className="pf-field-error" role="alert">{err.avatarUrl}</span>
              ) : (
                <span className="pf-hint">Hỗ trợ cập nhật trực tiếp ảnh đại diện qua liên kết http:// hoặc https://.</span>
              )}
            </div>

            <div className="pf-field">
              <label htmlFor="pf-email">Email đăng nhập</label>
              <div className="pf-pw-input-wrap">
                <input
                  id="pf-email"
                  type="email"
                  value={user.email}
                  disabled
                  title="Email dùng để đăng nhập và nhận mã OTP"
                />
                <span className="pf-input-lock-ico" aria-hidden="true">
                  <Lock size={17} strokeWidth={1.9} />
                </span>
              </div>
              <span className="pf-hint">Dùng để đăng nhập và nhận mã OTP.</span>
            </div>
          </div>

          <div className="pf-card-footer">
            <button id="pf-save" type="submit" className="pf-submit-btn" disabled={loadingProfile}>
              {loadingProfile ? 'Đang lưu...' : 'Lưu thông tin'}
            </button>
          </div>
        </form>

        {/* Cột 2: Đổi mật khẩu (Hình 2 - có icon mắt cho cả 3 ô mật khẩu) */}
        <form className="pf-card-form" onSubmit={savePassword} noValidate>
          <div className="pf-header">
            <div className="pf-header-icon" aria-hidden="true">
              <Lock size={20} strokeWidth={2} />
            </div>
            <div>
              <h4>Đổi mật khẩu</h4>
            </div>
          </div>

          <div className="pf-card-body">
            <div className="pf-field">
              <div className="pf-label-row">
                <label htmlFor="pf-oldPassword">Mật khẩu hiện tại</label>
              </div>
              <div className="pf-pw-input-wrap">
                <input
                  id="pf-oldPassword"
                  type={showPw.old ? 'text' : 'password'}
                  className={err.oldPassword ? 'is-invalid' : ''}
                  placeholder="Nhập mật khẩu hiện tại"
                  value={pw.oldPassword}
                  onChange={e => {
                    setPw(p => ({ ...p, oldPassword: e.target.value }))
                    if (err.oldPassword) setErr(x => ({ ...x, oldPassword: '' }))
                  }}
                />
                <button
                  type="button"
                  className="pf-pw-toggle"
                  onClick={() => setShowPw(s => ({ ...s, old: !s.old }))}
                  aria-label={showPw.old ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                  title={showPw.old ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
                >
                  {showPw.old ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                </button>
              </div>
              {err.oldPassword && (
                <span className="pf-field-error" role="alert">{err.oldPassword}</span>
              )}
              <div className="pf-forgot-wrap">
                <button
                  type="button"
                  id="btn-forgot-password"
                  className="fp-forgot-link"
                  onClick={() => setShowForgotModal(true)}
                >
                  Quên mật khẩu hiện tại?
                </button>
              </div>
            </div>

            <div className="pf-field">
              <label htmlFor="pf-newPassword">Mật khẩu mới</label>
              <div className="pf-pw-input-wrap">
                <input
                  id="pf-newPassword"
                  type={showPw.new ? 'text' : 'password'}
                  className={err.newPassword ? 'is-invalid' : ''}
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
                  title={showPw.new ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
                >
                  {showPw.new ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                </button>
              </div>
              <span id="pf-newPassword-hint" className="pf-hint">
                {PASSWORD_HINT}
              </span>
              {err.newPassword && (
                <span className="pf-field-error" role="alert">{err.newPassword}</span>
              )}
            </div>

            <div className="pf-field">
              <label htmlFor="pf-confirm">Xác nhận mật khẩu mới</label>
              <div className="pf-pw-input-wrap">
                <input
                  id="pf-confirm"
                  type={showPw.confirm ? 'text' : 'password'}
                  className={err.confirm ? 'is-invalid' : ''}
                  placeholder="Nhập lại mật khẩu mới"
                  minLength={8}
                  maxLength={100}
                  value={pw.confirm}
                  onChange={e => {
                    setPw(p => ({ ...p, confirm: e.target.value }))
                    if (err.confirm) setErr(x => ({ ...x, confirm: '' }))
                  }}
                  onBlur={handleConfirmBlur}
                />
                <button
                  type="button"
                  className="pf-pw-toggle"
                  onClick={() => setShowPw(s => ({ ...s, confirm: !s.confirm }))}
                  aria-label={showPw.confirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  title={showPw.confirm ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
                >
                  {showPw.confirm ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                </button>
              </div>
              {err.confirm && (
                <span className="pf-field-error" role="alert">{err.confirm}</span>
              )}
            </div>

            {err.pwForm && <div className="auth-error" role="alert">{err.pwForm}</div>}
          </div>

          <div className="pf-card-footer">
            <button id="pf-change-pw" type="submit" className="pf-submit-btn" disabled={loadingPw}>
              {loadingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
            </button>
          </div>
        </form>
      </div>

      {/* Modal Khôi phục mật khẩu (3 bước: Email -> OTP -> Đặt lại mật khẩu) */}
      {showForgotModal && (
        <ForgotPasswordModal
          defaultEmail=""
          onClose={() => setShowForgotModal(false)}
        />
      )}
    </section>
  )
}
