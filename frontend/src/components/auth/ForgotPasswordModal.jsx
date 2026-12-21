/**
 * @file components/auth/ForgotPasswordModal.jsx
 * @description Luồng Khôi phục mật khẩu 3 bước theo giao diện 2 cột đồng bộ `AuthSplitLayout`:
 *   - Bước 1 (Quên mật khẩu): Thiết kế đồng bộ màn Đăng nhập / Đăng ký, nhập Email có icon.
 *   - Bước 2 (Xác thực mã OTP): Biểu tượng phong bì khiên bảo mật xanh ở tâm, 6 ô nhập OTP lớn sắc nét,
 *     đồng hồ đếm ngược 60 giây gửi lại mã (đồng bộ chống spam 60s ở Backend) và nút "Xác nhận & Tiếp tục →".
 *   - Bước 3 (Thiết lập mật khẩu mới): Thiết kế đồng bộ màn Đăng ký với 2 ô mật khẩu có icon ổ khóa và mắt xem.
 */
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { authApi, PASSWORD_HINT, validateStrongPassword } from '@/services/authApi'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import AuthSplitLayout from '@/components/auth/AuthSplitLayout'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OTP_RESEND_SECONDS = 60

/** Định dạng số giây đếm ngược sang chuỗi `MM:SS` (VD: `01:00`, `00:45`). */
function formatCountdown(seconds) {
  const safe = Math.max(0, Number(seconds) || 0)
  const mins = String(Math.floor(safe / 60)).padStart(2, '0')
  const secs = String(safe % 60).padStart(2, '0')
  return `${mins}:${secs}`
}

/**
 * Biểu tượng Phong bì có ký hiệu `@` kèm khiên tích xanh bảo mật (cho bước Xác thực mã OTP).
 */
function OtpMailShieldIcon() {
  return (
    <svg
      className="auth-otp-emblem"
      width="68"
      height="68"
      viewBox="0 0 68 68"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Nền phong bì mở xanh dịu */}
      <path
        d="M11 26L34 11L57 26V50C57 53.3 54.3 56 51 56H17C13.7 56 11 53.3 11 50V26Z"
        fill="#ebf7ee"
        stroke="#277942"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Tờ thư chứa ký hiệu @ bên trong */}
      <rect
        x="19"
        y="14"
        width="30"
        height="26"
        rx="4"
        fill="#ffffff"
        stroke="#277942"
        strokeWidth="2.4"
      />
      {/* Ký hiệu @ xanh DailyMeal */}
      <circle cx="34" cy="26.5" r="4.2" stroke="#277942" strokeWidth="2.1" />
      <path
        d="M38.2 26.5V28.2C38.2 29.8 39.4 30.8 40.7 30.2C42.1 29.5 42.6 27.6 42.3 25.5C41.8 21.7 38.3 19.2 34.1 19.2C29.4 19.2 25.8 22.8 25.8 27.4C25.8 32 29.4 35.4 34.4 35.4C36.4 35.4 38.1 34.8 39.4 33.9"
        stroke="#277942"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Nếp gấp thân phong bì */}
      <path d="M12 27L34 42L56 27" stroke="#277942" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M13 54L26 42" stroke="#277942" strokeWidth="2.1" strokeLinecap="round" opacity="0.65" />
      {/* Khiên tích xanh bảo mật ở góc dưới phải */}
      <path
        d="M50 37L59 40.5V47.5C59 53.4 55.2 57.7 50 60C44.8 57.7 41 53.4 41 47.5V40.5L50 37Z"
        fill="#2e8549"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M46.4 48.2L49 50.8L54 45.4"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Hiển thị quy trình khôi phục mật khẩu 3 bước trong khung 2 cột `AuthSplitLayout`.
 *
 * @param {object} props
 * @param {boolean} [props.open=true] - Trạng thái hiển thị.
 * @param {boolean} [props.embedded=false] - `true` khi hiển thị thay thế trực tiếp bên trong `.auth-overlay` của `AuthModal`.
 * @param {string} [props.defaultEmail=''] - Email điền sẵn nếu mở từ màn Đăng nhập.
 * @param {() => void} props.onClose - Đóng hoàn toàn màn hình xác thực.
 * @param {(email?: string) => void} [props.onBackToLogin] - Quay về màn hình Đăng nhập.
 * @returns {JSX.Element | null}
 */
export default function ForgotPasswordModal({
  open = true,
  embedded = false,
  defaultEmail = '',
  onClose,
  onBackToLogin,
}) {
  const toast = useToast()
  const { isAuthenticated, logout, openAuth } = useAuth()
  const [step, setStep] = useState(1) // 1: Nhập Email | 2: Xác thực OTP | 3: Đặt mật khẩu mới
  const [email, setEmail] = useState(defaultEmail)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [resendTimer, setResendTimer] = useState(0)
  const [passwords, setPasswords] = useState({ newPassword: '', confirmPassword: '' })
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [pwFieldErr, setPwFieldErr] = useState({ newPassword: '', confirmPassword: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const otpRefs = useRef([])

  // Khóa cuộn trang nền khi mở ở chế độ độc lập (từ ProfilePage)
  useEffect(() => {
    if (!open || embedded) return undefined
    document.documentElement.classList.add('modal-open')
    document.body.classList.add('modal-open')
    return () => {
      document.documentElement.classList.remove('modal-open')
      document.body.classList.remove('modal-open')
    }
  }, [open, embedded])

  // Đồng hồ đếm ngược gửi lại mã OTP (đồng bộ giới hạn chống spam 60 giây của Backend)
  useEffect(() => {
    if (step !== 2 || resendTimer <= 0) return undefined
    const id = setInterval(() => {
      setResendTimer(prev => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(id)
  }, [step, resendTimer])

  if (!open) return null

  const otpValue = otpDigits.join('')

  // Bước 1: Gửi mã OTP 6 chữ số tới Email đã đăng ký
  async function handleSendOtp(e) {
    e.preventDefault()
    const trimmed = email.trim()
    if (!trimmed) {
      return setError('Vui lòng nhập địa chỉ email')
    }
    if (!EMAIL_RE.test(trimmed)) {
      return setError('Định dạng email không hợp lệ')
    }

    setError('')
    setLoading(true)
    try {
      const res = await authApi.requestPasswordReset(trimmed)
      setEmail(res.email || trimmed)
      setOtpDigits(['', '', '', '', '', ''])
      setResendTimer(OTP_RESEND_SECONDS)
      setStep(2)
      toast(`Đã gửi mã OTP (6 số) đến hộp thư ${res.email}`)
      setTimeout(() => otpRefs.current[0]?.focus(), 60)
    } catch (ex) {
      setError(ex.message || 'Không thể gửi mã OTP tới email này')
    } finally {
      setLoading(false)
    }
  }

  // Nhập từng chữ số vào 6 ô OTP
  function handleOtpChange(index, val) {
    const digit = val.replace(/\D/g, '').slice(-1)
    const next = [...otpDigits]
    next[index] = digit
    setOtpDigits(next)
    setError('')

    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  function handleOtpKeyDown(index, e) {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  function handleOtpPaste(e) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    e.preventDefault()
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i]
    }
    setOtpDigits(next)
    setError('')
    const focusIdx = Math.min(pasted.length, 5)
    otpRefs.current[focusIdx]?.focus()
  }

  // Bước 2: Xác thực mã OTP 6 chữ số
  async function handleVerifyOtp(e) {
    e.preventDefault()
    if (otpValue.length < 6) {
      return setError('Vui lòng nhập đủ 6 chữ số OTP')
    }
    setError('')
    setLoading(true)
    try {
      await authApi.verifyResetOtp(email, otpValue)
      setStep(3)
    } catch (ex) {
      setError(ex.message || 'Mã OTP không chính xác hoặc đã hết hạn')
    } finally {
      setLoading(false)
    }
  }

  // Gửi lại mã OTP mới sau khi hết đếm ngược
  async function handleResendOtp() {
    if (resendTimer > 0 || loading) return
    setError('')
    setLoading(true)
    try {
      const res = await authApi.requestPasswordReset(email)
      setOtpDigits(['', '', '', '', '', ''])
      setResendTimer(OTP_RESEND_SECONDS)
      toast(`Đã gửi lại mã OTP mới đến hộp thư ${res.email}`)
      setTimeout(() => otpRefs.current[0]?.focus(), 60)
    } catch (ex) {
      setError(ex.message || 'Không thể gửi lại mã OTP')
    } finally {
      setLoading(false)
    }
  }

  // Bước 3: Đặt mật khẩu mới và quay lại màn Đăng nhập
  async function handleResetPassword(e) {
    e.preventDefault()
    const rawNew = passwords.newPassword
    const rawConfirm = passwords.confirmPassword

    const strongErr = validateStrongPassword(rawNew)
    const confirmErr = !rawConfirm
      ? 'Vui lòng xác nhận mật khẩu mới'
      : rawNew !== rawConfirm
        ? 'Mật khẩu xác nhận không khớp'
        : ''

    if (strongErr || confirmErr) {
      setPwFieldErr({ newPassword: strongErr, confirmPassword: confirmErr })
      return
    }

    setPwFieldErr({ newPassword: '', confirmPassword: '' })
    setError('')
    setLoading(true)
    try {
      await authApi.resetPasswordWithOtp(email, otpValue, rawNew)
      if (isAuthenticated) {
        await logout()
        onClose()
        openAuth('login')
        toast('Khôi phục mật khẩu thành công! Vui lòng đăng nhập lại.')
      } else {
        toast('Khôi phục mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.')
        if (onBackToLogin) {
          onBackToLogin(email.trim())
        } else {
          onClose()
        }
      }
    } catch (ex) {
      const msg = ex.message || 'Không thể đặt lại mật khẩu'
      setError(msg)
      if (msg.includes('xác thực mã OTP')) {
        setStep(1)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthSplitLayout
      embedded={embedded}
      onClose={onClose}
      ariaLabelledBy="fp-modal-title"
      lockScroll={step === 2}
    >
      {/* BƯỚC 1: QUÊN MẬT KHẨU — NHẬP EMAIL (đồng bộ giao diện Đăng nhập / Đăng ký) */}
      {step === 1 && (
        <form className="auth-split-form auth-split-form--forgot" onSubmit={handleSendOtp} noValidate>
          {onBackToLogin && (
            <button
              type="button"
              className="auth-back-link"
              onClick={() => onBackToLogin(email.trim())}
            >
              <ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" />
              <span>Quay lại đăng nhập</span>
            </button>
          )}

          <div className="auth-split-heading">
            <h2 id="fp-modal-title" className="auth-split-title">Quên mật khẩu?</h2>
            <p className="auth-split-sub">
              Nhập địa chỉ email đã đăng ký tài khoản DailyMeal để nhận mã xác thực OTP gồm 6 chữ số.
            </p>
          </div>

          <div className="auth-sfield">
            <label htmlFor="fp-email">Địa chỉ Email</label>
            <div className="auth-sinput-wrap">
              <Mail size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
              <input
                id="fp-email"
                type="email"
                className={error ? 'is-invalid' : ''}
                value={email}
                onChange={e => {
                  setEmail(e.target.value)
                  if (error) setError('')
                }}
                placeholder="Nhập email của bạn (ví dụ: thuha.nguyen@gmail.com)"
                autoComplete="email"
                autoFocus
                required
              />
            </div>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button id="fp-send-otp" type="submit" className="auth-split-submit" disabled={loading}>
            <span>{loading ? 'Đang gửi mã…' : 'Gửi mã xác nhận'}</span>
            {!loading && <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />}
          </button>

          <p className="auth-split-switch">
            {onBackToLogin ? (
              <>
                Bạn đã nhớ mật khẩu?{' '}
                <button type="button" onClick={() => onBackToLogin(email.trim())}>
                  Đăng nhập ngay
                </button>
              </>
            ) : (
              <button type="button" onClick={onClose}>
                Hủy bỏ
              </button>
            )}
          </p>
        </form>
      )}

      {/* BƯỚC 2: XÁC THỰC MÃ OTP (đúng bố cục trung tâm + biểu tượng phong bì khiên xanh + đếm ngược) */}
      {step === 2 && (
        <form className="auth-split-form auth-otp-form" onSubmit={handleVerifyOtp} noValidate>
          <button
            type="button"
            className="auth-back-link"
            onClick={() => {
              setError('')
              setStep(1)
            }}
          >
            <ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>Quay lại nhập email</span>
          </button>

          <div className="auth-otp-header">
            <OtpMailShieldIcon />
            <h2 id="fp-modal-title" className="auth-otp-title">Xác thực mã OTP</h2>
            <p className="auth-otp-desc">
              Chúng tôi đã gửi mã xác thực gồm 6 chữ số đến địa chỉ email:
              <strong>{email}</strong>
            </p>
            <p className="auth-otp-subnote">
              Vui lòng kiểm tra hộp thư đến và nhập mã vào ô bên dưới.
            </p>
          </div>

          <div className="auth-otp-grid" onPaste={handleOtpPaste}>
            {otpDigits.map((digit, idx) => (
              <input
                key={idx}
                ref={el => { otpRefs.current[idx] = el }}
                id={`fp-otp-${idx}`}
                type="text"
                inputMode="numeric"
                maxLength={1}
                className={`auth-otp-box${error ? ' is-invalid' : ''}${digit ? ' is-filled' : ''}`}
                value={digit}
                onChange={e => handleOtpChange(idx, e.target.value)}
                onKeyDown={e => handleOtpKeyDown(idx, e)}
                aria-label={`Chữ số OTP thứ ${idx + 1}`}
              />
            ))}
          </div>

          <div className="auth-otp-resend">
            <p>
              Không nhận được mã?{' '}
              {resendTimer > 0 ? (
                <>
                  Gửi lại mã sau <strong>{formatCountdown(resendTimer)}</strong>
                </>
              ) : (
                <span>Bạn có thể yêu cầu gửi lại ngay</span>
              )}
            </p>
            <button
              type="button"
              className="auth-otp-resend-btn"
              onClick={handleResendOtp}
              disabled={resendTimer > 0 || loading}
            >
              <span>Gửi lại mã</span>
              {resendTimer > 0 && <small> ({formatCountdown(resendTimer)})</small>}
            </button>
          </div>

          {error && (
            <div className="auth-error" role="alert" style={{ textAlign: 'center' }}>
              {error}
            </div>
          )}

          <button id="fp-verify-otp" type="submit" className="auth-split-submit" disabled={loading}>
            <span>{loading ? 'Đang xác thực…' : 'Xác nhận & Tiếp tục'}</span>
            {!loading && <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />}
          </button>

          <p className="auth-split-switch">
            Nhập nhầm địa chỉ email?{' '}
            <button
              type="button"
              onClick={() => {
                setError('')
                setStep(1)
              }}
            >
              Đổi email khác
            </button>
          </p>
        </form>
      )}

      {/* BƯỚC 3: ĐẶT MẬT KHẨU MỚI (đồng bộ giao diện Đăng nhập / Đăng ký) */}
      {step === 3 && (
        <form className="auth-split-form auth-split-form--reset" onSubmit={handleResetPassword} noValidate>
          <button
            type="button"
            className="auth-back-link"
            onClick={() => {
              setError('')
              setStep(2)
            }}
          >
            <ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>Quay lại nhập mã OTP</span>
          </button>

          <div className="auth-split-heading">
            <h2 id="fp-modal-title" className="auth-split-title">Đặt mật khẩu mới</h2>
            <p className="auth-split-sub">
              Thiết lập mật khẩu mới an toàn cho tài khoản <strong>{email}</strong>
            </p>
          </div>

          <div className="auth-sfield">
            <label htmlFor="fp-new-password">Mật khẩu mới</label>
            <div className="auth-sinput-wrap has-toggle">
              <Lock size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
              <input
                id="fp-new-password"
                type={showNewPw ? 'text' : 'password'}
                className={pwFieldErr.newPassword ? 'is-invalid' : ''}
                placeholder="Nhập mật khẩu mới của bạn"
                minLength={8}
                maxLength={100}
                value={passwords.newPassword}
                onChange={e => {
                  const val = e.target.value
                  setPasswords(p => ({ ...p, newPassword: val }))
                  if (error) setError('')
                  if (pwFieldErr.newPassword) {
                    setPwFieldErr(err => ({
                      ...err,
                      newPassword: val ? validateStrongPassword(val) : '',
                    }))
                  }
                }}
                onBlur={() => {
                  if (passwords.newPassword) {
                    setPwFieldErr(err => ({
                      ...err,
                      newPassword: validateStrongPassword(passwords.newPassword),
                    }))
                  }
                }}
                autoComplete="new-password"
                autoFocus
                required
              />
              <button
                type="button"
                className="auth-sinput-toggle"
                onClick={() => setShowNewPw(v => !v)}
                aria-label={showNewPw ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                title={showNewPw ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
              >
                {showNewPw ? <EyeOff size={18} strokeWidth={1.9} /> : <Eye size={18} strokeWidth={1.9} />}
              </button>
            </div>
            <span className="auth-sfield-hint">{PASSWORD_HINT}</span>
            {pwFieldErr.newPassword && (
              <span className="pf-field-error" role="alert">
                {pwFieldErr.newPassword}
              </span>
            )}
          </div>

          <div className="auth-sfield">
            <label htmlFor="fp-confirm-password">Xác nhận mật khẩu mới</label>
            <div className="auth-sinput-wrap has-toggle">
              <Lock size={17} strokeWidth={1.9} className="auth-sinput-ico" aria-hidden="true" />
              <input
                id="fp-confirm-password"
                type={showConfirmPw ? 'text' : 'password'}
                className={pwFieldErr.confirmPassword ? 'is-invalid' : ''}
                placeholder="Nhập lại mật khẩu mới"
                minLength={8}
                maxLength={100}
                value={passwords.confirmPassword}
                onChange={e => {
                  const val = e.target.value
                  setPasswords(p => ({ ...p, confirmPassword: val }))
                  if (error) setError('')
                  if (pwFieldErr.confirmPassword) {
                    setPwFieldErr(err => ({ ...err, confirmPassword: '' }))
                  }
                }}
                onBlur={() => {
                  if (passwords.confirmPassword) {
                    const match = passwords.newPassword === passwords.confirmPassword
                    setPwFieldErr(err => ({
                      ...err,
                      confirmPassword: match ? '' : 'Mật khẩu xác nhận không khớp',
                    }))
                  }
                }}
                autoComplete="new-password"
                required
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
            {pwFieldErr.confirmPassword && (
              <span className="pf-field-error" role="alert">
                {pwFieldErr.confirmPassword}
              </span>
            )}
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button id="fp-reset-submit" type="submit" className="auth-split-submit" disabled={loading}>
            <span>{loading ? 'Đang lưu…' : 'Đặt lại mật khẩu'}</span>
            {!loading && <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />}
          </button>

          {onBackToLogin && (
            <p className="auth-split-switch">
              Quay về trang{' '}
              <button type="button" onClick={() => onBackToLogin(email.trim())}>
                Đăng nhập ngay
              </button>
            </p>
          )}
        </form>
      )}
    </AuthSplitLayout>
  )
}
