/**
 * @file components/auth/AuthModal.jsx
 * @description Hộp thoại xác thực 2 cột toàn màn hình cho Đăng nhập và Đăng ký tài khoản DailyMeal.
 * Dùng chung bố cục `AuthSplitLayout` với logo chính thức của dự án và ảnh mâm cơm Việt Nam,
 * không sử dụng đăng nhập Google, và chuyển mượt sang `ForgotPasswordModal` không đè chồng modal.
 */
import { useEffect, useState } from 'react'
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, User } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { PASSWORD_HINT, validateStrongPassword } from '@/services/authApi'
import AuthSplitLayout from '@/components/auth/AuthSplitLayout'
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Hiển thị luồng Đăng nhập / Đăng ký hoặc thay thế trực tiếp bằng luồng Quên mật khẩu 3 bước.
 *
 * @returns {JSX.Element | null} Trả về `null` khi hộp thoại đang đóng.
 */
export default function AuthModal() {
  const { authModal, openAuth, closeAuth, login, register } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' })
  const [rememberMe, setRememberMe] = useState(true)
  const [agreeTerms, setAgreeTerms] = useState(true)
  const [showPw, setShowPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [pwFieldErr, setPwFieldErr] = useState({ password: '', confirm: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Khóa cuộn trang nền khi màn hình xác thực đang mở
  useEffect(() => {
    if (!authModal) return undefined
    document.documentElement.classList.add('modal-open')
    document.body.classList.add('modal-open')
    return () => {
      document.documentElement.classList.remove('modal-open')
      document.body.classList.remove('modal-open')
    }
  }, [authModal])

  if (!authModal) return null
  const isRegister = authModal === 'register'
  const isForgot = authModal === 'forgot'

  /** Chuyển đổi giữa chế độ Đăng nhập / Đăng ký / Quên mật khẩu và đồng bộ URL. */
  function switchTo(mode) {
    setError('')
    setPwFieldErr({ password: '', confirm: '' })
    setShowPw(false)
    setShowConfirmPw(false)
    openAuth(mode)
  }

  /** Đóng hoàn toàn hộp thoại xác thực và quay về Landing Page (`/`). */
  function handleCloseAll() {
    setError('')
    setPwFieldErr({ password: '', confirm: '' })
    closeAuth()
  }

  /** Kiểm tra tính hợp lệ dữ liệu đầu vào trước khi gửi API Đăng nhập / Đăng ký. */
  async function submit(e) {
    e.preventDefault()

    if (isRegister) {
      if (form.fullName.trim().length < 2) {
        setError('Vui lòng nhập họ và tên (tối thiểu 2 ký tự)')
        return
      }
      if (!EMAIL_RE.test(form.email.trim())) {
        setError('Địa chỉ email không hợp lệ')
        return
      }
      const rawPw = form.password
      const rawConfirm = form.confirm
      const strongErr = validateStrongPassword(rawPw)
      const confirmErr = !rawConfirm
        ? 'Vui lòng xác nhận mật khẩu'
        : rawPw !== rawConfirm
          ? 'Mật khẩu xác nhận không khớp'
          : ''
      if (strongErr || confirmErr) {
        setError('')
        setPwFieldErr({ password: strongErr, confirm: confirmErr })
        return
      }
      if (!agreeTerms) {
        setError('Vui lòng đồng ý với Điều khoản sử dụng & Chính sách bảo mật của DailyMeal')
        return
      }
    } else {
      if (!EMAIL_RE.test(form.email.trim())) {
        setError('Địa chỉ email không hợp lệ')
        return
      }
      if (!form.password) {
        setError('Vui lòng nhập mật khẩu')
        return
      }
    }

    setError('')
    setPwFieldErr({ password: '', confirm: '' })
    setLoading(true)
    try {
      const u = isRegister ? await register(form) : await login(form)
      toast((isRegister ? 'Đăng ký thành công! Xin chào ' : 'Chào mừng trở lại, ') + u.fullName)
      setForm({ fullName: '', email: '', password: '', confirm: '' })
      setPwFieldErr({ password: '', confirm: '' })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Khi đang ở route `/forgot-password`: hiển thị trực tiếp luồng Quên mật khẩu / OTP / Đặt mật khẩu mới
  if (isForgot) {
    return (
      <ForgotPasswordModal
        defaultEmail={form.email.trim()}
        onClose={handleCloseAll}
        onBackToLogin={returnedEmail => {
          if (returnedEmail) {
            setForm(f => ({ ...f, email: returnedEmail, password: '' }))
          }
          switchTo('login')
        }}
      />
    )
  }

  return (
    <AuthSplitLayout onClose={handleCloseAll} ariaLabelledBy="auth-modal-heading">
      <form
        className={`auth-split-form${isRegister ? '' : ' auth-split-form--login'}`}
        onSubmit={submit}
        noValidate
      >
        <div className="auth-split-heading">
          <h2 id="auth-modal-heading" className="auth-split-title">
            {isRegister ? 'Tạo tài khoản mới' : 'Chào mừng trở lại!'}
          </h2>
          <p className="auth-split-sub">
            {isRegister
              ? 'Bắt đầu hành trình nấu ăn ngon lành và cân bằng dinh dưỡng cho gia đình bạn'
              : 'Đăng nhập tài khoản của bạn để bắt đầu chuẩn bị bữa cơm gia đình'}
          </p>
        </div>

        {/* Họ và tên (chỉ hiển thị ở màn Đăng ký) */}
        {isRegister && (
          <div className="auth-sfield">
            <label htmlFor="auth-fullname">Họ và tên</label>
            <div className="auth-sinput-wrap">
              <User size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
              <input
                id="auth-fullname"
                type="text"
                value={form.fullName}
                onChange={e => {
                  setForm(f => ({ ...f, fullName: e.target.value }))
                  if (error) setError('')
                }}
                placeholder="Nhập họ và tên của bạn (ví dụ: Nguyễn Thu Hà)"
                autoComplete="name"
                autoFocus
              />
            </div>
          </div>
        )}

        {/* Địa chỉ Email */}
        <div className="auth-sfield">
          <label htmlFor="auth-email">Địa chỉ Email</label>
          <div className="auth-sinput-wrap">
            <Mail size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
            <input
              id="auth-email"
              type="email"
              value={form.email}
              onChange={e => {
                setForm(f => ({ ...f, email: e.target.value }))
                if (error) setError('')
              }}
              placeholder="Nhập email của bạn (ví dụ: thuha.nguyen@gmail.com)"
              autoComplete="email"
              autoFocus={!isRegister}
            />
          </div>
        </div>

        {/* Mật khẩu */}
        <div className="auth-sfield">
          <label htmlFor="auth-password">Mật khẩu</label>
          <div className="auth-sinput-wrap has-toggle">
            {isRegister ? (
              <Lock size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
            ) : (
              <KeyRound size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
            )}
            <input
              id="auth-password"
              type={showPw ? 'text' : 'password'}
              className={isRegister && pwFieldErr.password ? 'is-invalid' : ''}
              minLength={isRegister ? 8 : undefined}
              maxLength={isRegister ? 100 : undefined}
              value={form.password}
              onChange={e => {
                const val = e.target.value
                setForm(f => ({ ...f, password: val }))
                if (error) setError('')
                if (isRegister && pwFieldErr.password) {
                  setPwFieldErr(err => ({
                    ...err,
                    password: val ? validateStrongPassword(val) : '',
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
              placeholder={isRegister ? 'Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số & ký tự đặc biệt' : 'Nhập mật khẩu của bạn'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
            />
            <button
              type="button"
              className="auth-sinput-toggle"
              onClick={() => setShowPw(v => !v)}
              aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              title={showPw ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
            >
              {showPw ? <EyeOff size={18} strokeWidth={1.9} /> : <Eye size={18} strokeWidth={1.9} />}
            </button>
          </div>
          {isRegister && (
            <>
              <span className="auth-sfield-hint">{PASSWORD_HINT}</span>
              {pwFieldErr.password && (
                <span className="pf-field-error" role="alert">{pwFieldErr.password}</span>
              )}
            </>
          )}
        </div>

        {/* Xác nhận mật khẩu (chỉ ở Đăng ký) */}
        {isRegister && (
          <div className="auth-sfield">
            <label htmlFor="auth-confirm">Xác nhận mật khẩu</label>
            <div className="auth-sinput-wrap has-toggle">
              <Lock size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
              <input
                id="auth-confirm"
                type={showConfirmPw ? 'text' : 'password'}
                className={pwFieldErr.confirm ? 'is-invalid' : ''}
                minLength={8}
                maxLength={100}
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
                    const match = form.password === form.confirm
                    setPwFieldErr(err => ({
                      ...err,
                      confirm: match ? '' : 'Mật khẩu xác nhận không khớp',
                    }))
                  }
                }}
                placeholder="Nhập lại mật khẩu của bạn"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="auth-sinput-toggle"
                onClick={() => setShowConfirmPw(v => !v)}
                aria-label={showConfirmPw ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                title={showConfirmPw ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
              >
                {showConfirmPw ? <EyeOff size={18} strokeWidth={1.9} /> : <Eye size={18} strokeWidth={1.9} />}
              </button>
            </div>
            {pwFieldErr.confirm && (
              <span className="pf-field-error" role="alert">{pwFieldErr.confirm}</span>
            )}
          </div>
        )}

        {/* Hàng tiện ích: Ghi nhớ đăng nhập + Quên mật khẩu (Đăng nhập) hoặc Đồng ý điều khoản (Đăng ký) */}
        {!isRegister ? (
          <div className="auth-split-row">
            <label className="auth-check">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={e => setRememberMe(e.target.checked)}
              />
              <span>Ghi nhớ đăng nhập</span>
            </label>
            <button
              type="button"
              id="btn-auth-forgot-password"
              className="auth-text-link"
              onClick={() => switchTo('forgot')}
            >
              Quên mật khẩu?
            </button>
          </div>
        ) : (
          <label className="auth-check auth-check--terms">
            <input
              type="checkbox"
              checked={agreeTerms}
              onChange={e => {
                setAgreeTerms(e.target.checked)
                if (error) setError('')
              }}
            />
            <span>
              Tôi đồng ý với <strong>Điều khoản sử dụng</strong> &amp;{' '}
              <strong>Chính sách bảo mật</strong> của DailyMeal.
            </span>
          </label>
        )}

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <button id="auth-submit" type="submit" className="auth-split-submit" disabled={loading}>
          <span>{loading ? 'Đang xử lý…' : isRegister ? 'Đăng ký tài khoản' : 'Đăng nhập'}</span>
          {!loading && <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />}
        </button>

        <p className="auth-split-switch">
          {isRegister ? 'Bạn đã có tài khoản?' : 'Bạn chưa có tài khoản?'}{' '}
          <button type="button" onClick={() => switchTo(isRegister ? 'login' : 'register')}>
            {isRegister ? 'Đăng nhập ngay' : 'Đăng ký ngay'}
          </button>
        </p>

        {!isRegister && (
          <p className="auth-split-legal">
            Bằng việc tiếp tục, bạn đồng ý với <span>Điều khoản sử dụng</span> &amp;{' '}
            <span>Chính sách bảo mật</span> của DailyMeal.
          </p>
        )}
      </form>
    </AuthSplitLayout>
  )
}
