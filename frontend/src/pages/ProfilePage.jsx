/**
 * @file pages/ProfilePage.jsx
 * @description Trang Hồ sơ của tôi (Personal Profile Page).
 * Cho phép cập nhật ảnh đại diện, họ và tên (đồng bộ `PUT /api/v1/users/{id}`),
 * khối Thông tin tính nhu cầu dinh dưỡng (Năm sinh, Giới tính, Mức độ vận động, Mục tiêu dinh dưỡng,
 * Dị ứng / kiêng — đồng bộ trực tiếp với hồ sơ ăn uống `eating_profile` của bản thân để tính RDA
 * và gợi ý thực đơn giống hệt Quản lý gia đình) cùng thông tin nấu ăn bổ sung.
 */
import { useRef, useState } from 'react'
import {
  Activity,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Target,
  User,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useFamilyPlan } from '@/context/FamilyPlanContext'
import { useToast } from '@/context/ToastContext'
import { authApi } from '@/services/authApi'
import {
  ACTIVITY_LEVEL_OPTIONS,
  DEFAULT_ACTIVITY_LEVEL,
  MIN_BIRTH_YEAR,
  SEX_OPTIONS,
  computeAgeFromBirthYear,
  getCurrentYear,
  isSelfProfile,
  validateNutritionFields,
} from '@/services/eatingProfilesApi'
import TagInput from '@/components/family/TagInput'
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

const GOAL_SUGGESTIONS = [
  'Duy trì cân nặng, ăn lành mạnh',
  'Năng lượng cao, đủ đạm, tăng cơ',
  'Phát triển chiều cao, bổ sung Canxi',
  'Thanh đạm, ít dầu mỡ, tốt cho tim mạch',
  'Giảm cân lành mạnh, nhiều rau xanh',
]

const ALLERGY_SUGGESTIONS = ['Hải sản có vỏ', 'Đậu phộng', 'Sữa', 'Trứng', 'Gluten']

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

/** Trích xuất năm sinh từ chuỗi `YYYY-MM-DD` (nếu có dữ liệu cũ) hoặc số năm sinh. */
function extractBirthYearStr(rawYear, fallbackBirthDate) {
  if (Number.isInteger(Number(rawYear)) && Number(rawYear) >= MIN_BIRTH_YEAR) {
    return String(Number(rawYear))
  }
  const m = /^(\d{4})-\d{2}-\d{2}$/.exec(String(fallbackBirthDate || '').trim())
  if (m && Number(m[1]) >= MIN_BIRTH_YEAR) return m[1]
  return ''
}

/**
 * Tạo trạng thái biểu mẫu hồ sơ cá nhân kết hợp giữa dữ liệu Backend (`user`, `selfMember` từ `eating_profile`)
 * và dữ liệu phụ trợ cục bộ (`cookingRole`, `cookingTime`, `localAvatar`).
 */
function buildProfileState(user, selfMember) {
  const defaults = {
    fullName: user?.fullName || '',
    birth_year: '',
    sex: '',
    activity_level: DEFAULT_ACTIVITY_LEVEL,
    goal: '',
    allergies: [],
    cookingRole: COOKING_ROLE_OPTIONS[0],
    cookingTime: COOKING_TIME_OPTIONS[1],
    localAvatar: '',
    joinedDate: formatJoinDate(user?.createdAt || user?.created_at),
  }

  let savedLocal = {}
  try {
    const raw = localStorage.getItem(getProfileStorageKey(user?.id))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') savedLocal = parsed
    }
  } catch {
    // Bỏ qua nếu dữ liệu lưu cũ không hợp lệ
  }

  // Ưu tiên dữ liệu dinh dưỡng thật từ hồ sơ ăn uống `eating_profile` của bản thân (nếu đã có trên DB)
  const birthYearStr = extractBirthYearStr(
    selfMember?.birth_year ?? savedLocal.birth_year,
    savedLocal.birthDate
  )
  const resolvedSex = selfMember?.sex || savedLocal.sex || ''
  const resolvedActivity =
    selfMember?.activity_level || savedLocal.activity_level || DEFAULT_ACTIVITY_LEVEL
  const resolvedGoal =
    typeof selfMember?.goal === 'string' && selfMember.goal.trim()
      ? selfMember.goal
      : savedLocal.goal || ''
  const resolvedAllergies = Array.isArray(selfMember?.allergies) && selfMember.allergies.length > 0
    ? selfMember.allergies
    : Array.isArray(savedLocal.allergies)
      ? savedLocal.allergies
      : []

  return {
    ...defaults,
    birth_year: birthYearStr,
    sex: resolvedSex,
    activity_level: resolvedActivity,
    goal: resolvedGoal,
    allergies: resolvedAllergies,
    cookingRole: savedLocal.cookingRole || defaults.cookingRole,
    cookingTime: savedLocal.cookingTime || defaults.cookingTime,
    localAvatar: savedLocal.localAvatar || defaults.localAvatar,
    joinedDate: savedLocal.joinedDate || defaults.joinedDate,
  }
}

/**
 * Hiển thị trang Hồ sơ của tôi tích hợp đầy đủ khối tính nhu cầu dinh dưỡng cá nhân
 * (Năm sinh, Giới tính, Mức độ vận động, Mục tiêu dinh dưỡng, Dị ứng / kiêng) đồng bộ 2 chiều
 * với hồ sơ ăn uống "Bản thân" trong Quản lý gia đình.
 *
 * @returns {JSX.Element}
 */
export default function ProfilePage() {
  const { user, refreshUser } = useAuth()
  const { members, addMember, updateMember } = useFamilyPlan()
  const toast = useToast()
  const fileInputRef = useRef(null)
  const currentYear = getCurrentYear()

  // Tìm hồ sơ ăn uống của chính bản thân trong danh sách gia đình để đồng bộ tính toán dinh dưỡng RDA
  const selfMember = members.find(m => isSelfProfile(m, user?.fullName)) || null
  const syncSignature = [
    user?.id ?? 'guest',
    user?.fullName ?? '',
    selfMember?.id ?? 'none',
    selfMember?.birth_year ?? '',
    selfMember?.sex ?? '',
    selfMember?.activity_level ?? '',
    selfMember?.goal ?? '',
    Array.isArray(selfMember?.allergies) ? selfMember.allergies.join(',') : '',
  ].join('|')

  const [prevSyncSignature, setPrevSyncSignature] = useState(syncSignature)
  const [savedSnapshot, setSavedSnapshot] = useState(() => buildProfileState(user, selfMember))
  const [form, setForm] = useState(() => buildProfileState(user, selfMember))
  const [loadingSave, setLoadingSave] = useState(false)
  const [loadingAvatar, setLoadingAvatar] = useState(false)
  const [errors, setErrors] = useState({ fullName: '', birth_year: '', sex: '', activity_level: '' })

  // Đồng bộ lại biểu mẫu ngay trong lúc render khi chuyển tài khoản hoặc hồ sơ bản thân vừa nạp từ Backend
  if (syncSignature !== prevSyncSignature) {
    setPrevSyncSignature(syncSignature)
    const next = buildProfileState(user, selfMember)
    setSavedSnapshot(next)
    setForm(next)
  }

  const displayAvatar = user?.avatarUrl || form.localAvatar || ''
  const previewAge = computeAgeFromBirthYear(form.birth_year)

  function updateField(key, value) {
    setForm(prev => ({ ...prev, [key]: value }))
    if (errors[key]) {
      setErrors(prev => ({ ...prev, [key]: '' }))
    }
  }

  function triggerAvatarUpload() {
    if (!loadingAvatar) fileInputRef.current?.click()
  }

  /** Đọc và lưu ảnh đại diện mới cục bộ trên trình duyệt (Backend chưa mở endpoint upload file nhị phân). */
  function handleAvatarFileChange(e) {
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
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (dataUrl) {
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
        toast('Đã cập nhật ảnh đại diện trên trình duyệt này.')
      }
      setLoadingAvatar(false)
      e.target.value = ''
    }
    reader.onerror = () => {
      toast('Không thể đọc tệp hình ảnh đã chọn.')
      setLoadingAvatar(false)
      e.target.value = ''
    }
    reader.readAsDataURL(file)
  }

  /** Khôi phục biểu mẫu về trạng thái đã lưu gần nhất. */
  function handleCancelChanges() {
    setForm(savedSnapshot)
    setErrors({ fullName: '', birth_year: '', sex: '', activity_level: '' })
    toast('Đã hủy các thay đổi chưa lưu')
  }

  /**
   * Kiểm tra hợp lệ, cập nhật họ tên lên Backend (`PUT /api/v1/users/{id}`),
   * đồng bộ thông tin dinh dưỡng cá nhân sang bảng `eating_profile` (hồ sơ "Bản thân")
   * để hệ thống tính toán RDA & gợi ý thực đơn giống như trong Quản lý gia đình.
   */
  async function handleSaveProfile(e) {
    e.preventDefault()
    const cleanedName = form.fullName.trim()
    const nextErr = { fullName: '', birth_year: '', sex: '', activity_level: '' }

    if (!cleanedName || cleanedName.length < 2) {
      nextErr.fullName = 'Họ và tên phải có ít nhất 2 ký tự'
    }

    const parsedYear = form.birth_year === '' ? null : Number(form.birth_year)
    const hasAnyNutritionInput = Boolean(
      form.birth_year ||
        form.sex ||
        form.goal.trim() ||
        form.allergies.length > 0 ||
        selfMember
    )

    if (hasAnyNutritionInput) {
      const validation = validateNutritionFields({
        birth_year: parsedYear,
        sex: form.sex,
        activity_level: form.activity_level || DEFAULT_ACTIVITY_LEVEL,
      })
      nextErr.birth_year = validation.errors.birth_year
      nextErr.sex = validation.errors.sex
      nextErr.activity_level = validation.errors.activity_level
    }

    if (nextErr.fullName || nextErr.birth_year || nextErr.sex || nextErr.activity_level) {
      setErrors(nextErr)
      return
    }

    setLoadingSave(true)
    try {
      // 1. Cập nhật họ tên tài khoản lên Backend nếu có thay đổi
      const nameChangedOnServer = Boolean(user?.id && cleanedName !== user.fullName)
      if (nameChangedOnServer) {
        await authApi.updateProfile(user.id, { fullName: cleanedName })
        await refreshUser()
      }

      // 2. Đồng bộ trực tiếp sang hồ sơ ăn uống "Bản thân" (`eating_profile`) để tính nhu cầu dinh dưỡng thật
      let syncedNutritionProfile = false
      if (hasAnyNutritionInput && parsedYear !== null && form.sex) {
        const computedAge = computeAgeFromBirthYear(parsedYear)
        const isChild = typeof computedAge === 'number' ? computedAge < 12 : false
        const isElderly = typeof computedAge === 'number' ? !isChild && computedAge >= 60 : false
        const nutritionPayload = {
          name: selfMember?.name || cleanedName || 'Bản thân',
          role: 'ban-than',
          relationLabel: 'Bản thân',
          birth_year: parsedYear,
          age: computedAge,
          sex: form.sex,
          activity_level: form.activity_level || DEFAULT_ACTIVITY_LEVEL,
          goal: form.goal.trim(),
          isChild,
          isElderly,
          spiceLevel: Number.isFinite(Number(selfMember?.spiceLevel)) ? Number(selfMember.spiceLevel) : 2,
          likes: Array.isArray(selfMember?.likes) ? selfMember.likes : [],
          allergies: form.allergies,
          cannotEat: Array.isArray(selfMember?.cannotEat) ? selfMember.cannotEat : [],
          dislikes: Array.isArray(selfMember?.dislikes) ? selfMember.dislikes : [],
        }

        if (selfMember?.id) {
          updateMember(selfMember.id, nutritionPayload)
        } else {
          addMember(nutritionPayload)
        }
        syncedNutritionProfile = true
      }

      const persisted = {
        ...form,
        fullName: cleanedName,
        goal: form.goal.trim(),
      }
      localStorage.setItem(getProfileStorageKey(user?.id), JSON.stringify(persisted))
      setForm(persisted)
      setSavedSnapshot(persisted)
      setErrors({ fullName: '', birth_year: '', sex: '', activity_level: '' })
      toast(
        syncedNutritionProfile
          ? 'Đã lưu hồ sơ cá nhân và cập nhật thông tin tính nhu cầu dinh dưỡng!'
          : nameChangedOnServer
            ? 'Đã cập nhật họ tên và lưu thông tin hồ sơ!'
            : 'Đã lưu thông tin hồ sơ cá nhân.'
      )
    } catch (ex) {
      toast(ex.message || 'Không thể lưu thông tin hồ sơ')
    } finally {
      setLoadingSave(false)
    }
  }

  return (
    <section id="page-profile" className="pf2-page">
      {/* Tiêu đề trang */}
      <header className="pf2-head">
        <h1 className="pf2-title">Hồ sơ của tôi</h1>
        <p className="pf2-subtitle">Quản lý thông tin cá nhân và nhu cầu dinh dưỡng của bạn</p>
      </header>

      <form
        className="pf2-card"
        onSubmit={handleSaveProfile}
        onKeyDown={e => {
          // Tránh bấm Enter trong ô Dị ứng hoặc Năm sinh làm gửi biểu mẫu ngoài ý muốn
          if (e.key === 'Enter' && e.target?.tagName === 'INPUT') {
            e.preventDefault()
          }
        }}
        noValidate
      >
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

        {/* Lưới 2 cột thông tin tài khoản: Họ tên · Email */}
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
        </div>

        {/* Khối Thông tin tính nhu cầu dinh dưỡng, Mục tiêu & Dị ứng (đồng bộ trực tiếp Quản lý gia đình) */}
        <div className="pf2-nutrition-stack">
          {/* Hình 1: Năm sinh, Giới tính, Mức độ vận động */}
          <div className="fm-rda-card">
            <div className="fm-rda-head">
              <strong>Thông tin tính nhu cầu dinh dưỡng</strong>
            </div>

            <div className="fm-rda-row">
              <label className="fm-field">
                <span className="fm-label-ico">
                  <Calendar size={14} strokeWidth={2.1} aria-hidden="true" />
                  <span>Năm sinh <em>*</em></span>
                  {previewAge !== null && <strong className="fm-age-hint">({previewAge} tuổi)</strong>}
                </span>
                <input
                  id="pf2-birth-year"
                  type="text"
                  inputMode="numeric"
                  className="fm-input-lg"
                  value={form.birth_year}
                  onChange={e => {
                    const clean = e.target.value.replace(/[^\d]/g, '').slice(0, 4)
                    updateField('birth_year', clean)
                  }}
                  placeholder={`VD: 1994 (${MIN_BIRTH_YEAR}–${currentYear})`}
                />
                {errors.birth_year ? (
                  <small className="fm-field-err">{errors.birth_year}</small>
                ) : (
                  <small className="fm-field-help">
                    Nhập năm sinh từ {MIN_BIRTH_YEAR} đến {currentYear} để hệ thống tự tính tuổi.
                  </small>
                )}
              </label>

              <div className="fm-field">
                <span className="fm-label-ico">
                  <User size={14} strokeWidth={2.1} aria-hidden="true" />
                  <span>Giới tính <em>*</em></span>
                </span>
                <div className="fm-sex-group" role="radiogroup" aria-label="Giới tính">
                  {SEX_OPTIONS.map(opt => {
                    const active = form.sex === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`fm-sex-btn${active ? ' is-active' : ''}`}
                        onClick={() => updateField('sex', opt.value)}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
                {errors.sex && <small className="fm-field-err">{errors.sex}</small>}
              </div>
            </div>

            <div className="fm-field">
              <span className="fm-label-ico">
                <Activity size={14} strokeWidth={2.1} aria-hidden="true" />
                <span>Mức độ vận động</span>
              </span>
              <div className="fm-act-grid" role="radiogroup" aria-label="Mức độ vận động">
                {ACTIVITY_LEVEL_OPTIONS.map(card => {
                  const active = (form.activity_level || DEFAULT_ACTIVITY_LEVEL) === card.value
                  return (
                    <button
                      key={card.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`fm-act-card${active ? ' is-active' : ''}`}
                      onClick={() => updateField('activity_level', card.value)}
                    >
                      <div className="fm-act-top">
                        <strong>{card.label}</strong>
                        <span className={`fm-act-radio${active ? ' is-active' : ''}`} aria-hidden="true">
                          {active && <Check size={12} strokeWidth={3} />}
                        </span>
                      </div>
                      <small>{card.desc}</small>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Hình 2: Mục tiêu dinh dưỡng */}
          <div className="fm-field">
            <span className="fm-label-ico">
              <Target size={14} strokeWidth={2.1} aria-hidden="true" />
              <span>Mục tiêu dinh dưỡng</span>
            </span>
            <input
              id="pf2-goal"
              type="text"
              className="fm-input-lg"
              value={form.goal}
              onChange={e => updateField('goal', e.target.value)}
              placeholder="VD: Duy trì cân nặng, tăng cơ, ăn thanh đạm..."
              maxLength={160}
            />
            <div className="fm-goal-pills">
              {GOAL_SUGGESTIONS.map(sug => {
                const isActive = form.goal.trim().toLowerCase() === sug.toLowerCase()
                return (
                  <button
                    key={sug}
                    type="button"
                    className={`fm-goal-pill${isActive ? ' is-active' : ''}`}
                    onClick={() => updateField('goal', isActive ? '' : sug)}
                  >
                    {sug}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Hình 3: Dị ứng / kiêng (tra cứu từ danh mục nguyên liệu thật trong DB) */}
          <div className="fm-field fm-field--tag">
            <span>Dị ứng / kiêng</span>
            <TagInput
              id="pf2-allergies"
              value={form.allergies}
              onChange={v => updateField('allergies', v)}
              placeholder="Không có thì để trống"
              suggestions={ALLERGY_SUGGESTIONS}
              tone="danger"
              ingredientLookup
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
