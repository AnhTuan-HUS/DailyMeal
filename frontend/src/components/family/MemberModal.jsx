/**
 * @file components/family/MemberModal.jsx
 * @description Modal tạo mới / chỉnh sửa hồ sơ ăn uống (`eating_profile`) của thành viên gia đình.
 * Thu thập đầy đủ 3 trường dinh dưỡng bắt buộc theo đặc tả Issue #56:
 *   - `birth_year`: Năm sinh (số nguyên `1900..năm hiện tại`, hiển thị tuổi & nhóm tuổi kèm theo theo thời gian thực)
 *   - `sex`: Giới tính (`MALE` | `FEMALE`, bắt buộc)
 *   - `activity_level`: Mức độ vận động (`LIGHT` | `MODERATE` | `HEAVY`, mặc định `LIGHT`)
 */
import { useState, useEffect, useMemo, useRef } from 'react'
import { Activity, AlertTriangle, Calendar, Check, User, X } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { memberRoles } from '../../data/dishes'
import { roleOf, ageGroup } from '../../utils/family'
import {
  ACTIVITY_LEVEL_OPTIONS,
  DEFAULT_ACTIVITY_LEVEL,
  MIN_BIRTH_YEAR,
  SEX_OPTIONS,
  computeAgeFromBirthYear,
  getCurrentYear,
  getMissingNutritionLabels,
  isProfileMissingNutrition,
  validateNutritionFields,
} from '@/services/eatingProfilesApi'
import TagInput from './TagInput'

const LIKE_SUGGESTIONS = ['Thịt', 'Cá', 'Rau xanh', 'Trứng', 'Canh', 'Súp', 'Trái cây', 'Đậu phụ']
const ALLERGY_SUGGESTIONS = ['Hải sản có vỏ', 'Đậu phộng', 'Sữa', 'Trứng', 'Gluten']

/** Ánh xạ vai trò gia đình sang gợi ý giới tính mặc định khi tạo hồ sơ mới. */
const ROLE_TO_SUGGESTED_SEX = {
  bo: 'MALE',
  'con-trai': 'MALE',
  ong: 'MALE',
  me: 'FEMALE',
  'con-gai': 'FEMALE',
  ba: 'FEMALE',
}

/**
 * Biểu mẫu modal thêm / sửa hồ sơ ăn uống thành viên kèm kiểm tra dữ liệu đầu vào thời gian thực.
 *
 * Đầu vào:
 *   member (object | null): Hồ sơ cần chỉnh sửa (`null` nếu tạo mới).
 *   defaultRole (string, optional): Vai trò mặc định khi tạo mới (VD: `'ban-than'` hoặc `'khac'`).
 *   onClose (Function): Hàm đóng modal.
 *   onSave (Function): Hàm bất đồng bộ lưu dữ liệu hồ sơ (`Promise<any>`).
 * Đầu ra:
 *   JSX.Element
 */
export default function MemberModal({ member, defaultRole = 'khac', onClose, onSave }) {
  const { user } = useAuth()
  const isEdit = Boolean(member)
  const initialRole = member ? member.role : defaultRole
  const selfDisplayName = (user?.fullName || '').trim() || 'Bản thân'
  const maxBirthYear = getCurrentYear()
  const isLegacyIncomplete = isEdit && isProfileMissingNutrition(member)
  const missingFieldsText = isLegacyIncomplete ? getMissingNutritionLabels(member).join(' và ') : ''

  const [role, setRole] = useState(initialRole)
  const [name, setName] = useState(
    member ? member.name : initialRole === 'ban-than' ? selfDisplayName : ''
  )
  const [birthYear, setBirthYear] = useState(
    member && Number.isInteger(member.birth_year) ? String(member.birth_year) : ''
  )
  const [sex, setSex] = useState(member?.sex || '')
  const [sexTouched, setSexTouched] = useState(Boolean(member?.sex))
  const [activityLevel, setActivityLevel] = useState(
    member?.activity_level || DEFAULT_ACTIVITY_LEVEL
  )
  const [likes, setLikes] = useState(Array.isArray(member?.likes) ? member.likes : [])
  const [allergies, setAllergies] = useState(Array.isArray(member?.allergies) ? member.allergies : [])

  const [fieldErrors, setFieldErrors] = useState({
    name: '',
    birth_year: '',
    sex: '',
    activity_level: '',
  })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const birthYearInputRef = useRef(null)

  // Hỗ trợ đóng modal bằng phím Escape và tự focus vào ô Năm sinh nếu đang mở để bổ sung hồ sơ cũ
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    if (isLegacyIncomplete && !Number.isInteger(member?.birth_year)) {
      birthYearInputRef.current?.focus()
    }
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving, isLegacyIncomplete, member?.birth_year])

  // Tính tuổi xem trước ngay khi người dùng nhập năm sinh hợp lệ
  const previewAge = useMemo(() => computeAgeFromBirthYear(birthYear), [birthYear])

  function pickRole(nextId) {
    // Thêm mới: tự điền tên (lấy tên tài khoản nếu chọn "Bản thân") và gợi ý giới tính theo vai trò
    const currentAutoName = role === 'ban-than' ? selfDisplayName : roleOf(role).label
    if (!isEdit && (!name || name === currentAutoName || name === roleOf(role).label)) {
      const nextDefaultName = nextId === 'ban-than' ? selfDisplayName : roleOf(nextId).label
      setName(nextDefaultName)
      setFieldErrors(prev => ({ ...prev, name: '' }))
    }
    if (!isEdit && !sexTouched && ROLE_TO_SUGGESTED_SEX[nextId]) {
      setSex(ROLE_TO_SUGGESTED_SEX[nextId])
      setFieldErrors(prev => ({ ...prev, sex: '' }))
    }
    setRole(nextId)
  }

  function handleBirthYearChange(rawValue) {
    // Chỉ giữ chữ số để tránh nhập ký tự thập phân hoặc ký tự đặc biệt
    const digitsOnly = rawValue.replace(/[^\d]/g, '').slice(0, 4)
    setBirthYear(digitsOnly)
    if (fieldErrors.birth_year) {
      const check = validateNutritionFields({
        birth_year: digitsOnly === '' ? '' : Number(digitsOnly),
        sex: sex || 'MALE',
        activity_level: activityLevel,
      })
      setFieldErrors(prev => ({ ...prev, birth_year: check.errors.birth_year }))
    }
  }

  function handleBirthYearBlur() {
    if (birthYear === '') return
    const check = validateNutritionFields({
      birth_year: Number(birthYear),
      sex: sex || 'MALE',
      activity_level: activityLevel,
    })
    setFieldErrors(prev => ({ ...prev, birth_year: check.errors.birth_year }))
  }

  function handleSelectSex(nextSex) {
    setSex(nextSex)
    setSexTouched(true)
    if (fieldErrors.sex) {
      setFieldErrors(prev => ({ ...prev, sex: '' }))
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (saving) return

    const trimmedName = name.trim()
    const parsedBirthYear = birthYear === '' ? '' : Number(birthYear)
    const nutritionCheck = validateNutritionFields({
      birth_year: parsedBirthYear,
      sex,
      activity_level: activityLevel,
    })

    const nextErrors = {
      name: !trimmedName
        ? 'Vui lòng nhập tên thành viên.'
        : trimmedName.length > 100
          ? 'Tên thành viên không vượt quá 100 ký tự.'
          : '',
      ...nutritionCheck.errors,
    }

    setFieldErrors(nextErrors)
    setFormError('')

    if (nextErrors.name || !nutritionCheck.valid) {
      return
    }

    const computedAge = computeAgeFromBirthYear(parsedBirthYear)
    setSaving(true)
    try {
      await onSave({
        role,
        name: trimmedName,
        profile_name: trimmedName,
        birth_year: parsedBirthYear,
        age: computedAge,
        sex,
        activity_level: activityLevel || DEFAULT_ACTIVITY_LEVEL,
        is_child: computedAge !== null ? computedAge < 12 : false,
        is_elderly: computedAge !== null ? computedAge >= 60 : false,
        spice_level: Number.isInteger(member?.spice_level) ? member.spice_level : 2,
        likes,
        allergies,
      })
    } catch (err) {
      setFormError(err?.message || 'Không thể lưu hồ sơ ăn uống. Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => e.target === e.currentTarget && !saving && onClose()}
    >
      <form
        className="modal modal-member"
        onSubmit={submit}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-modal-title"
      >
        <div className="modal-head">
          <div>
            <h3 id="member-modal-title">
              {isEdit ? 'Cập nhật hồ sơ ăn uống' : 'Thêm hồ sơ thành viên'}
            </h3>
            <p>
              Thông tin năm sinh, giới tính và mức vận động giúp DailyMeal tính đúng nhu cầu dinh dưỡng.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Đóng hộp thoại"
          >
            <X size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Nhắc trực tiếp nếu đang mở để bổ sung hồ sơ cũ thiếu dữ liệu */}
        {isLegacyIncomplete && (
          <div className="fam-modal-alert" role="status">
            <AlertTriangle size={16} strokeWidth={2.2} aria-hidden="true" />
            <div>
              <strong>Chưa đủ thông tin để tính dinh dưỡng</strong>
              <span>
                Hồ sơ này đang thiếu {missingFieldsText}. Hãy bổ sung để nhận gợi ý mâm cơm chuẩn theo độ tuổi và giới tính.
              </span>
            </div>
          </div>
        )}

        {/* Vai trò hiển thị */}
        <div className="form-field">
          <label>Vai trò trong gia đình</label>
          <div className="role-picker">
            {memberRoles.map(r => (
              <button
                type="button"
                key={r.id}
                className={role === r.id ? 'active' : ''}
                onClick={() => pickRole(r.id)}
              >
                <span>{r.emoji}</span>
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tên gọi */}
        <div className="form-field">
          <label htmlFor="member-name">
            Tên hiển thị <span className="form-req" aria-hidden="true">*</span>
          </label>
          <input
            id="member-name"
            className={fieldErrors.name ? 'is-invalid' : ''}
            value={name}
            onChange={e => {
              setName(e.target.value)
              if (fieldErrors.name) setFieldErrors(prev => ({ ...prev, name: '' }))
            }}
            placeholder="Ví dụ: Bố, Mẹ, Bé Na..."
            maxLength={100}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'member-name-error' : undefined}
          />
          {fieldErrors.name && (
            <p id="member-name-error" className="field-error-text" role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>

        {/* Khối 3 trường dinh dưỡng bắt buộc theo chuẩn Vietnam RDA 2016 */}
        <div className="nutrition-fieldset">
          <div className="nutrition-fieldset-head">
            <span className="nutrition-fieldset-title">Thông tin tính nhu cầu dinh dưỡng</span>
            <span className="nutrition-fieldset-sub">Chuẩn Vietnam RDA 2016</span>
          </div>

          <div className="form-row form-row-nutrition">
            {/* 1. Năm sinh (bắt buộc, hiển thị tuổi kèm theo) */}
            <div className="form-field">
              <label htmlFor="member-birth-year">
                <Calendar size={13} strokeWidth={2.2} aria-hidden="true" />
                Năm sinh <span className="form-req" aria-hidden="true">*</span>
              </label>
              <div className="birth-year-wrap">
                <input
                  ref={birthYearInputRef}
                  id="member-birth-year"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  className={fieldErrors.birth_year ? 'is-invalid' : ''}
                  value={birthYear}
                  onChange={e => handleBirthYearChange(e.target.value)}
                  onBlur={handleBirthYearBlur}
                  placeholder={`VD: 1994 (${MIN_BIRTH_YEAR}–${maxBirthYear})`}
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.birth_year)}
                  aria-describedby={
                    fieldErrors.birth_year ? 'member-birth-year-error' : 'member-birth-year-hint'
                  }
                />
                {previewAge !== null && (
                  <span className="age-preview-pill" aria-live="polite">
                    {previewAge} tuổi · {ageGroup(previewAge)}
                  </span>
                )}
              </div>
              {fieldErrors.birth_year ? (
                <p id="member-birth-year-error" className="field-error-text" role="alert">
                  {fieldErrors.birth_year}
                </p>
              ) : (
                <span id="member-birth-year-hint" className="field-hint-text">
                  Nhập năm sinh từ {MIN_BIRTH_YEAR} đến {maxBirthYear} để hệ thống tự tính tuổi.
                </span>
              )}
            </div>

            {/* 2. Giới tính (MALE / FEMALE, bắt buộc) */}
            <div className="form-field">
              <label id="member-sex-label">
                <User size={13} strokeWidth={2.2} aria-hidden="true" />
                Giới tính <span className="form-req" aria-hidden="true">*</span>
              </label>
              <div
                className={`sex-toggle-group${fieldErrors.sex ? ' is-invalid' : ''}`}
                role="radiogroup"
                aria-labelledby="member-sex-label"
                aria-required="true"
                aria-describedby={fieldErrors.sex ? 'member-sex-error' : undefined}
              >
                {SEX_OPTIONS.map(opt => {
                  const selected = sex === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`sex-toggle-btn${selected ? ' is-active' : ''}`}
                      onClick={() => handleSelectSex(opt.value)}
                    >
                      <span>{opt.label}</span>
                      {selected && <Check size={14} strokeWidth={2.6} aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
              {fieldErrors.sex && (
                <p id="member-sex-error" className="field-error-text" role="alert">
                  {fieldErrors.sex}
                </p>
              )}
            </div>
          </div>

          {/* 3. Mức độ vận động (LIGHT / MODERATE / HEAVY, mặc định LIGHT) */}
          <div className="form-field" style={{ marginTop: 12 }}>
            <label id="member-activity-label">
              <Activity size={13} strokeWidth={2.2} aria-hidden="true" />
              Mức độ vận động
            </label>
            <div
              className="activity-picker"
              role="radiogroup"
              aria-labelledby="member-activity-label"
            >
              {ACTIVITY_LEVEL_OPTIONS.map(opt => {
                const selected = activityLevel === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`activity-card${selected ? ' is-active' : ''}`}
                    onClick={() => {
                      setActivityLevel(opt.value)
                      if (fieldErrors.activity_level) {
                        setFieldErrors(prev => ({ ...prev, activity_level: '' }))
                      }
                    }}
                  >
                    <div className="activity-card-head">
                      <strong>{opt.label}</strong>
                      <span className="activity-card-check" aria-hidden="true">
                        {selected && <Check size={12} strokeWidth={2.8} />}
                      </span>
                    </div>
                    <small>{opt.desc}</small>
                  </button>
                )
              })}
            </div>
            {fieldErrors.activity_level && (
              <p className="field-error-text" role="alert">
                {fieldErrors.activity_level}
              </p>
            )}
          </div>
        </div>

        {/* Khẩu vị & dị ứng */}
        <div className="form-field">
          <label htmlFor="member-likes">Thích ăn</label>
          <TagInput
            id="member-likes"
            value={likes}
            onChange={setLikes}
            placeholder="Gõ rồi nhấn Enter, ví dụ: Cá"
            suggestions={LIKE_SUGGESTIONS}
            tone="like"
          />
        </div>

        <div className="form-field">
          <label htmlFor="member-allergies">Dị ứng / kiêng</label>
          <TagInput
            id="member-allergies"
            value={allergies}
            onChange={setAllergies}
            placeholder="Không có thì để trống"
            suggestions={ALLERGY_SUGGESTIONS}
            tone="danger"
          />
        </div>

        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
            Hủy
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {saving
              ? 'Đang lưu...'
              : isLegacyIncomplete
                ? 'Cập nhật hồ sơ dinh dưỡng'
                : isEdit
                  ? 'Lưu thay đổi'
                  : 'Thêm thành viên'}
          </button>
        </div>
      </form>
    </div>
  )
}
