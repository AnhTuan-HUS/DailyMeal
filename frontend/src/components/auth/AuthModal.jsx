/**
 * @file components/auth/AuthModal.jsx
 * @description Hộp thoại xác thực toàn màn hình (Authentication Modal) cho Đăng nhập và Đăng ký tài khoản.
 * Xử lý kiểm tra định dạng đầu vào, kiểm tra độ mạnh mật khẩu an toàn (`validateStrongPassword`) khi Đăng ký,
 * ẩn/hiện mật khẩu, gọi `useAuth()` để xác thực và liên kết tới `ForgotPasswordModal`.
 */
import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { PASSWORD_HINT, validateStrongPassword } from '@/services/authApi'
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal'
import authBg from '@/assets/auth-bg.jpg'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Hiển thị biểu mẫu Đăng nhập hoặc Đăng ký dựa trên trạng thái `authModal` từ `AuthContext`.
 *
 * Đầu vào: Không có (tự động đọc `authModal`, `login`, `register` qua hook `useAuth()`).
 * Đầu ra: JSX.Element | null — Trả về `null` khi hộp thoại đang đóng.
 */
export default function AuthModal() {
  const { authModal, openAuth, closeAuth, login, register } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' })
  const [showPw, setShowPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [showForgotModal, setShowForgotModal] = useState(false)
  const [pwFieldErr, setPwFieldErr] = useState({ password: '', confirm: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Khóa cuộn trang nền khi popup xác thực đang mở
  useEffect(() => {
    if (!authModal) return
    document.documentElement.classList.add('modal-open')
    document.body.classList.add('modal-open')
    return () => {
      document.documentElement.classList.remove('modal-open')
      document.body.classList.remove('modal-open')
    }
  }, [authModal])

  if (!authModal) return null
  const isRegister = authModal === 'register'

  function switchTo(mode) {
    setError('')
    setPwFieldErr({ password: '', confirm: '' })
    setShowPw(false)
    setShowConfirmPw(false)
    openAuth(mode)
  }

  /**
   * Kiểm tra tính hợp lệ của họ tên, định dạng email và độ mạnh mật khẩu trước khi gửi biểu mẫu.
   * - Chế độ Đăng ký: bắt buộc mật khẩu mạnh (8–32 ký tự, chữ hoa, chữ thường, số, ký tự đặc biệt) giống Quên mật khẩu.
   * - Chế độ Đăng nhập: chỉ kiểm tra không để trống mật khẩu.
   *
   * Đầu vào: Không có (đọc trực tiếp state `form` và cờ `isRegister`).
   * Đầu ra: string — Chuỗi rỗng `""` nếu hợp lệ, hoặc thông báo lỗi tiếng Việt.
   */
  function validate() {
    if (isRegister && form.fullName.trim().length < 2) return 'Vui lòng nhập họ tên (tối thiểu 2 ký tự)'
    if (!EMAIL_RE.test(form.email.trim())) return 'Email không hợp lệ'

    if (!isRegister) {
      if (!form.password.trim()) return 'Vui lòng nhập mật khẩu'
      return ''
    }

    const cleanedPw = form.password.trim()
    const cleanedConfirm = form.confirm.trim()
    const strongErr = validateStrongPassword(cleanedPw)
    const confirmErr = !cleanedConfirm
      ? 'Vui lòng xác nhận mật khẩu'
      : cleanedPw !== cleanedConfirm
        ? 'Mật khẩu xác nhận không khớp'
        : ''

    if (strongErr || confirmErr) {
      setPwFieldErr({ password: strongErr, confirm: confirmErr })
      return strongErr || confirmErr
    }

    return ''
  }

  /**
   * Xử lý sự kiện gửi biểu mẫu Đăng nhập / Đăng ký và thông báo kết quả qua Toast.
   *
   * Đầu vào: e (React.FormEvent) — Sự kiện submit của form.
   * Đầu ra: Promise<void>
   */
  async function submit(e) {
    e.preventDefault()
    if (isRegister) {
      if (form.fullName.trim().length < 2) {
        setError('Vui lòng nhập họ tên (tối thiểu 2 ký tự)')
        return
      }
      if (!EMAIL_RE.test(form.email.trim())) {
        setError('Email không hợp lệ')
        return
      }
      const cleanedPw = form.password.trim()
      const cleanedConfirm = form.confirm.trim()
      const strongErr = validateStrongPassword(cleanedPw)
      const confirmErr = !cleanedConfirm
        ? 'Vui lòng xác nhận mật khẩu'
        : cleanedPw !== cleanedConfirm
          ? 'Mật khẩu xác nhận không khớp'
          : ''
      if (strongErr || confirmErr) {
        setError('')
        setPwFieldErr({ password: strongErr, confirm: confirmErr })
        return
      }
    } else {
      const msg = validate()
      if (msg) {
        setError(msg)
        return
      }
    }
    setError('')
    setPwFieldErr({ password: '', confirm: '' })
    setLoading(true)
    try {
      const payload = isRegister ? { ...form, password: form.password.trim() } : form
      const u = isRegister ? await register(payload) : await login(payload)
      toast((isRegister ? 'Đăng ký thành công! Xin chào ' : 'Chào mừng trở lại, ') + u.fullName)
      setForm({ fullName: '', email: '', password: '', confirm: '' })
      setPwFieldErr({ password: '', confirm: '' })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-overlay">
      <div className="auth-bg" style={{ backgroundImage: `url(${authBg})` }} />

      <form className="auth-modal" onSubmit={submit} noValidate>
        <button type="button" className="auth-close" aria-label="Đóng" onClick={closeAuth}>×</button>
        <h2 className="auth-title">{isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}</h2>
        <p className="auth-sub">{isRegister ? 'Bắt đầu lên thực đơn cho gia đình bạn' : 'Chào mừng bạn quay lại DailyMeal'}</p>

        {isRegister && (
          <label className="auth-field">Họ và tên
            <input
              id="auth-fullname"
              value={form.fullName}
              onChange={e => {
                setForm(f => ({ ...f, fullName: e.target.value }))
                if (error) setError('')
              }}
              placeholder="Nguyễn Văn An"
              autoComplete="name"
            />
          </label>
        )}
        <label className="auth-field">Email
          <input
            id="auth-email"
            type="email"
            value={form.email}
            onChange={e => {
              setForm(f => ({ ...f, email: e.target.value }))
              if (error) setError('')
            }}
            placeholder="ban@example.com"
            autoComplete="email"
          />
        </label>
        <div className="auth-field">
          <label htmlFor="auth-password">Mật khẩu</label>
          <div className="pf-pw-input-wrap">
            <input
              id="auth-password"
              type={showPw ? 'text' : 'password'}
              className={isRegister && pwFieldErr.password ? 'is-invalid' : ''}
              minLength={isRegister ? 8 : undefined}
              maxLength={isRegister ? 32 : undefined}
              value={form.password}
              onChange={e => {
                const val = e.target.value
                setForm(f => ({ ...f, password: val }))
                if (error) setError('')
                if (isRegister && pwFieldErr.password) {
                  setPwFieldErr(err => ({
                    ...err,
                    password: val.trim() ? validateStrongPassword(val) : '',
                  }))
                }
              }}
              onBlur={() => {
                if (isRegister && form.password) {
                  setPwFieldErr(err => ({
                    ...err,
                    password: validateStrongPassword(form.password),
                  }))
                }
              }}
              placeholder={isRegister ? 'Nhập mật khẩu mới' : '••••••'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
            />
            <button
              type="button"
              className="pf-pw-toggle"
              onClick={() => setShowPw(v => !v)}
              aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              title={showPw ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
            >
              {showPw ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
            </button>
          </div>
          {isRegister && (
            <>
              <span className="pf-hint" style={{ display: 'block', marginTop: 5, fontWeight: 400 }}>{PASSWORD_HINT}</span>
              {pwFieldErr.password && (
                <span className="pf-field-error" role="alert">{pwFieldErr.password}</span>
              )}
            </>
          )}
          {!isRegister && (
            <div className="auth-forgot-wrap">
              <button
                type="button"
                id="btn-auth-forgot-password"
                className="fp-forgot-link"
                onClick={() => setShowForgotModal(true)}
              >
                Quên mật khẩu?
              </button>
            </div>
          )}
        </div>
        {isRegister && (
          <div className="auth-field">
            <label htmlFor="auth-confirm">Xác nhận mật khẩu</label>
            <div className="pf-pw-input-wrap">
              <input
                id="auth-confirm"
                type={showConfirmPw ? 'text' : 'password'}
                className={pwFieldErr.confirm ? 'is-invalid' : ''}
                minLength={8}
                maxLength={32}
                value={form.confirm}
                onChange={e => {
                  const val = e.target.value
                  setForm(f => ({ ...f, confirm: val }))
                  if (error) setError('')
                  if (pwFieldErr.confirm) {
                    setPwFieldErr(err => ({ ...err, confirm: '' }))
                  }
                }}
                onBlur={() => {
                  if (form.confirm) {
                    const match = form.password.trim() === form.confirm.trim()
                    setPwFieldErr(err => ({
                      ...err,
                      confirm: match ? '' : 'Mật khẩu xác nhận không khớp',
                    }))
                  }
                }}
                placeholder="Nhập lại mật khẩu"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="pf-pw-toggle"
                onClick={() => setShowConfirmPw(v => !v)}
                aria-label={showConfirmPw ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                title={showConfirmPw ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
              >
                {showConfirmPw ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
              </button>
            </div>
            {pwFieldErr.confirm && (
              <span className="pf-field-error" role="alert">{pwFieldErr.confirm}</span>
            )}
          </div>
        )}

        {error && <div className="auth-error" role="alert">{error}</div>}

        <button id="auth-submit" className="auth-submit" disabled={loading}>
          {loading ? 'Đang xử lý…' : isRegister ? 'Đăng ký' : 'Đăng nhập'}
        </button>

        <p className="auth-switch">
          {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <button type="button" onClick={() => switchTo(isRegister ? 'login' : 'register')}>
            {isRegister ? 'Đăng nhập' : 'Đăng ký'}
          </button>
        </p>
      </form>

      {/* Modal Khôi phục mật khẩu 3 bước mở từ màn hình Đăng nhập */}
      {showForgotModal && (
        <ForgotPasswordModal
          defaultEmail={form.email.trim()}
          onClose={() => {
            setShowForgotModal(false)
            setError('')
          }}
        />
      )}
    </div>
  )
}
