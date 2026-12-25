/**
 * @file pages/ProfilePage.jsx
 * @description Trang Hồ sơ của tôi (Personal Profile Page).
 * Cho phép cập nhật ảnh đại diện, họ và tên (đồng bộ trực tiếp với Backend API) cùng các trường
 * thông tin cá nhân và thông tin nấu ăn bổ sung (số điện thoại, ngày sinh, giới tính, nghề nghiệp,
 * khu vực, địa chỉ chi tiết, vai trò nấu ăn, thời gian rảnh).
 * Chức năng Đổi mật khẩu đã được tách riêng sang trang Cài đặt tài khoản (`SettingsPage`).
 */
import { useRef, useState } from 'react'
import { Camera, CheckCircle2, ChevronDown } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { authApi } from '@/services/authApi'
import { getInitials } from '@/utils/user'

const COOKING_ROLE_OPTIONS = [
  'Nấu chính trong gia đình',
  'Cùng nấu với gia đình',
  'Chuẩn bị bữa ăn cá nhân',
  'Mới học nấu ăn',
]

const COOKING_TIME_OPTIONS = [
  'Dưới 30 phút / bữa',
  '30 - 45 phút / bữa',
  '45 - 60 phút / bữa',
  'Trên 60 phút / bữa',
]

/** Trả về khóa lưu trữ thông tin cá nhân mở rộng theo từng tài khoản trong `localStorage`. */
function getProfileStorageKey(userId) {
  return `dm_profile_extra_v1_${userId || 'guest'}`
}

/** Định dạng ngày tham gia `DD/MM/YYYY` từ chuỗi ISO/Date của tài khoản. */
function formatJoinDate(rawDate) {
  const parsed = rawDate ? new Date(rawDate) : new Date()
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed
  const dd = String(safe.getDate()).padStart(2, '0')
  const mm = String(safe.getMonth() + 1).padStart(2, '0')
  const yyyy = safe.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

/** Đọc dữ liệu hồ sơ mở rộng đã lưu của người dùng từ `localStorage`. */
function loadSavedExtra(user) {
  const defaults = {
    phone: '',
    birthDate: '',
    gender: 'FEMALE',
    occupation: '',
    city: '',
    address: '',
    cookingRole: COOKING_ROLE_OPTIONS[0],
    cookingTime: COOKING_TIME_OPTIONS[1],
    localAvatar: '',
    joinedDate: formatJoinDate(user?.createdAt || user?.created_at),
  }
  try {
    const raw = localStorage.getItem(getProfileStorageKey(user?.id))
    if (!raw) return defaults
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      return { ...defaults, ...parsed }
    }
  } catch {
    // Bỏ qua nếu dữ liệu lưu cũ không hợp lệ
  }
  return defaults
}

/** Kiểm tra số điện thoại Việt Nam cơ bản (9–11 chữ số). */
function isValidPhone(value) {
  const digits = String(value || '').replace(/\D/g, '')
  return digits.length >= 9 && digits.length <= 11
}

/**
 * Hiển thị trang Hồ sơ của tôi với biểu mẫu 2 cột hiện đại (đã bỏ huy hiệu Premium,
 * bỏ nhãn Chủ hộ / Người nấu chính và tách chức năng Đổi mật khẩu sang Cài đặt tài khoản).
 *
 * @returns {JSX.Element}
 */
export default function ProfilePage() {
  const { user, refreshUser } = useAuth()
  const toast = useToast()
  const fileInputRef = useRef(null)

  const userSyncKey = `${user?.id ?? ''}:${user?.fullName ?? ''}:${user?.avatarUrl ?? ''}`
  const [prevUserSyncKey, setPrevUserSyncKey] = useState(userSyncKey)
  const [savedSnapshot, setSavedSnapshot] = useState(() => ({
    fullName: user?.fullName || '',
    ...loadSavedExtra(user),
  }))
  const [form, setForm] = useState(() => ({
    fullName: user?.fullName || '',
    ...loadSavedExtra(user),
  }))
  const [loadingSave, setLoadingSave] = useState(false)
  const [loadingAvatar, setLoadingAvatar] = useState(false)
  const [errors, setErrors] = useState({ fullName: '', phone: '' })

  // Đồng bộ lại state khi chuyển tài khoản hoặc sau khi refreshUser
  if (userSyncKey !== prevUserSyncKey) {
    setPrevUserSyncKey(userSyncKey)
    const next = {
      fullName: user?.fullName || '',
      ...loadSavedExtra(user),
    }
    setSavedSnapshot(next)
    setForm(next)
  }

  const displayAvatar = user?.avatarUrl || form.localAvatar || ''
  const phoneVerified = isValidPhone(form.phone)

  function updateField(key, value) {
    setForm(prev => ({ ...prev, [key]: value }))
    if (errors[key]) {
      setErrors(prev => ({ ...prev, [key]: '' }))
    }
  }

  function triggerAvatarUpload() {
    if (!loadingAvatar) fileInputRef.current?.click()
  }

  /** Xử lý tải ảnh đại diện mới (ưu tiên API backend, dự phòng hiển thị cục bộ nếu server chưa hỗ trợ upload file). */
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
      await authApi.uploadAvatar(file)
      await refreshUser()
      toast('Đã cập nhật ảnh đại diện thành công!')
    } catch {
      // Dự phòng đọc ảnh cục bộ để người dùng vẫn đổi được ảnh xem trước ngay lập tức
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : ''
        if (!dataUrl) return
        setForm(prev => {
          const updated = { ...prev, localAvatar: dataUrl }
          try {
            localStorage.setItem(getProfileStorageKey(user?.id), JSON.stringify(updated))
          } catch {
            // Bỏ qua nếu vượt quota storage
          }
          setSavedSnapshot(updated)
          return updated
        })
        toast('Đã cập nhật ảnh đại diện trên thiết bị!')
      }
      reader.readAsDataURL(file)
    } finally {
      setLoadingAvatar(false)
      e.target.value = ''
    }
  }

  /** Khôi phục biểu mẫu về trạng thái đã lưu gần nhất. */
  function handleCancelChanges() {
    setForm(savedSnapshot)
    setErrors({ fullName: '', phone: '' })
    toast('Đã hủy các thay đổi chưa lưu')
  }

  /** Kiểm tra hợp lệ, cập nhật họ tên lên Backend API và lưu toàn bộ thông tin cá nhân. */
  async function handleSaveProfile(e) {
    e.preventDefault()
    const cleanedName = form.fullName.trim()
    const cleanedPhone = form.phone.trim()

    const nextErr = { fullName: '', phone: '' }
    if (!cleanedName || cleanedName.length < 2) {
      nextErr.fullName = 'Họ và tên phải có ít nhất 2 ký tự'
    }
    if (cleanedPhone && !isValidPhone(cleanedPhone)) {
      nextErr.phone = 'Số điện thoại cần từ 9 đến 11 chữ số'
    }

    if (nextErr.fullName || nextErr.phone) {
      setErrors(nextErr)
      return
    }

    setLoadingSave(true)
    try {
      // Cập nhật họ tên lên Backend nếu tài khoản có ID và tên thay đổi
      if (user?.id && cleanedName !== user.fullName) {
        await authApi.updateProfile(user.id, { fullName: cleanedName })
        await refreshUser()
      }

      const persisted = {
        ...form,
        fullName: cleanedName,
        phone: cleanedPhone,
        occupation: form.occupation.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
      }
      localStorage.setItem(getProfileStorageKey(user?.id), JSON.stringify(persisted))
      setForm(persisted)
      setSavedSnapshot(persisted)
      setErrors({ fullName: '', phone: '' })
      toast('Đã lưu thông tin hồ sơ thành công!')
    } catch (ex) {
      toast(ex.message || 'Không thể lưu thông tin hồ sơ')
    } finally {
      setLoadingSave(false)
    }
  }

  return (
    <section id="page-profile" className="pf2-page">
      {/* Tiêu đề trang (đã bỏ huy hiệu Thành viên Premium) */}
      <header className="pf2-head">
        <h1 className="pf2-title">Hồ sơ của tôi</h1>
        <p className="pf2-subtitle">Quản lý thông tin cá nhân và tài khoản của bạn</p>
      </header>

      <form className="pf2-card" onSubmit={handleSaveProfile} noValidate>
        {/* Hàng đại diện người dùng (đã bỏ nhãn Chủ hộ / Người nấu chính) */}
        <div className="pf2-avatar-bar">
          <div className="pf2-avatar-wrap">
            <div
              className="avatar pf2-avatar-circle"
              onClick={triggerAvatarUpload}
              title="Bấm để thay đổi ảnh đại diện"
            >
              {displayAvatar ? (
                <img src={displayAvatar} alt={form.fullName || user?.fullName} className="avatar-img" />
              ) : (
                getInitials(form.fullName || user?.fullName || 'U')
              )}
            </div>
            <button
              type="button"
              className="pf2-avatar-cam"
              onClick={triggerAvatarUpload}
              aria-label="Thay đổi ảnh đại diện"
              title="Thay đổi ảnh đại diện"
            >
              <Camera size={14} strokeWidth={2.2} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="pf-avatar-file-input"
              onChange={handleAvatarFileChange}
            />
          </div>

          <div className="pf2-identity">
            <strong className="pf2-identity-name">{form.fullName || user?.fullName || 'Người dùng DailyMeal'}</strong>
            <span className="pf2-identity-joined">Tham gia từ: {form.joinedDate}</span>
            <button
              type="button"
              id="btn-upload-avatar"
              className="pf2-change-photo-btn"
              onClick={triggerAvatarUpload}
              disabled={loadingAvatar}
            >
              {loadingAvatar ? 'Đang tải ảnh...' : 'Thay đổi ảnh'}
            </button>
          </div>
        </div>

        {/* Lưới 2 cột thông tin cá nhân */}
        <div className="pf2-grid">
          <div className="pf2-field">
            <label htmlFor="pf2-fullname">Họ và tên</label>
            <input
              id="pf2-fullname"
              type="text"
              className={errors.fullName ? 'is-invalid' : ''}
              value={form.fullName}
              onChange={e => updateField('fullName', e.target.value)}
              placeholder="Nhập họ và tên của bạn"
              maxLength={60}
              required
            />
            {errors.fullName && (
              <span className="pf-field-error" role="alert">{errors.fullName}</span>
            )}
          </div>

          <div className="pf2-field">
            <label htmlFor="pf2-phone">Số điện thoại</label>
            <div className="pf2-input-icon-wrap">
              <input
                id="pf2-phone"
                type="tel"
                className={errors.phone ? 'is-invalid' : ''}
                value={form.phone}
                onChange={e => updateField('phone', e.target.value)}
                placeholder="VD: 0987 654 321"
                maxLength={15}
              />
              {phoneVerified && (
                <CheckCircle2
                  size={18}
                  strokeWidth={2.2}
                  className="pf2-verified-ico"
                  aria-label="Số điện thoại hợp lệ"
                />
              )}
            </div>
            {errors.phone && (
              <span className="pf-field-error" role="alert">{errors.phone}</span>
            )}
          </div>

          <div className="pf2-field">
            <label htmlFor="pf2-email">Địa chỉ Email</label>
            <div className="pf2-input-icon-wrap">
              <input
                id="pf2-email"
                type="email"
                className="is-readonly"
                value={user?.email || ''}
                readOnly
                disabled
                title="Email dùng để đăng nhập và nhận mã OTP"
              />
              <CheckCircle2
                size={18}
                strokeWidth={2.2}
                className="pf2-verified-ico"
                aria-label="Email đã xác thực"
              />
            </div>
          </div>

          <div className="pf2-field">
            <label htmlFor="pf2-birthdate">Ngày sinh</label>
            <input
              id="pf2-birthdate"
              type="date"
              value={form.birthDate}
              onChange={e => updateField('birthDate', e.target.value)}
            />
          </div>

          <div className="pf2-field">
            <span className="pf2-field-label">Giới tính</span>
            <div className="pf2-radio-group" role="radiogroup" aria-label="Giới tính">
              {[
                { value: 'MALE', label: 'Nam' },
                { value: 'FEMALE', label: 'Nữ' },
              ].map(opt => (
                <label
                  key={opt.value}
                  className={`pf2-radio-opt${form.gender === opt.value ? ' is-checked' : ''}`}
                >
                  <input
                    type="radio"
                    name="pf2-gender"
                    value={opt.value}
                    checked={form.gender === opt.value}
                    onChange={() => updateField('gender', opt.value)}
                  />
                  <span className="pf2-radio-dot" aria-hidden="true" />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="pf2-field">
            <label htmlFor="pf2-occupation">Nghề nghiệp</label>
            <input
              id="pf2-occupation"
              type="text"
              value={form.occupation}
              onChange={e => updateField('occupation', e.target.value)}
              placeholder="VD: Nhân viên văn phòng"
              maxLength={80}
            />
          </div>

          <div className="pf2-field">
            <label htmlFor="pf2-city">Thành phố / Khu vực</label>
            <input
              id="pf2-city"
              type="text"
              value={form.city}
              onChange={e => updateField('city', e.target.value)}
              placeholder="VD: Cầu Giấy, Hà Nội"
              maxLength={80}
            />
          </div>

          <div className="pf2-field">
            <label htmlFor="pf2-address">Địa chỉ chi tiết</label>
            <input
              id="pf2-address"
              type="text"
              value={form.address}
              onChange={e => updateField('address', e.target.value)}
              placeholder="Số nhà, ngõ, đường, phường/xã..."
              maxLength={140}
            />
          </div>
        </div>

        {/* Mục Thông tin bổ sung */}
        <div className="pf2-section-divider">
          <h2 className="pf2-section-title">Thông tin bổ sung</h2>
          <div className="pf2-grid">
            <div className="pf2-field">
              <label htmlFor="pf2-cooking-role">Vai trò nấu ăn</label>
              <div className="pf2-select-wrap">
                <select
                  id="pf2-cooking-role"
                  value={form.cookingRole}
                  onChange={e => updateField('cookingRole', e.target.value)}
                >
                  {COOKING_ROLE_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
                <ChevronDown size={16} strokeWidth={2} className="pf2-select-chev" aria-hidden="true" />
              </div>
            </div>

            <div className="pf2-field">
              <label htmlFor="pf2-cooking-time">Thời gian rảnh để nấu</label>
              <div className="pf2-select-wrap">
                <select
                  id="pf2-cooking-time"
                  value={form.cookingTime}
                  onChange={e => updateField('cookingTime', e.target.value)}
                >
                  {COOKING_TIME_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
                <ChevronDown size={16} strokeWidth={2} className="pf2-select-chev" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>

        {/* Thanh hành động cuối thẻ: Hủy thay đổi + Lưu thông tin */}
        <div className="pf2-footer">
          <button
            type="button"
            className="pf2-btn-cancel"
            onClick={handleCancelChanges}
            disabled={loadingSave}
          >
            Hủy thay đổi
          </button>
          <button
            id="pf-save"
            type="submit"
            className="pf2-btn-save"
            disabled={loadingSave}
          >
            {loadingSave ? 'Đang lưu...' : 'Lưu thông tin'}
          </button>
        </div>
      </form>
    </section>
  )
}
