/**
 * @file components/family/MemberFormModal.jsx
 * @description Hộp thoại Thêm mới / Chỉnh sửa thành viên gia đình (không sử dụng avatar).
 * Đồng bộ trọn vẹn các trường bắt buộc của Backend `/api/v1/eating-profiles`
 * (`profile_name`, `birth_year`, `sex`, `activity_level`, `spice_level`, `restrictions`)
 * kèm các thông tin bổ trợ hiển thị trên thẻ thành viên (vai trò, chiều cao, cân nặng, mục tiêu, món yêu thích).
 */
import { useEffect, useState } from 'react'
import { Check, UserPlus, X } from 'lucide-react'
import {
  ACTIVITY_LEVEL_OPTIONS,
  DEFAULT_ACTIVITY_LEVEL,
  MIN_BIRTH_YEAR,
  SEX_OPTIONS,
  computeAgeFromBirthYear,
  getCurrentYear,
  validateNutritionFields,
} from '@/services/eatingProfilesApi'
import { SPICE_LEVELS } from '@/utils/family'
import TagInput from './TagInput'

const RELATION_PRESETS = [
  { id: 'ban-than', label: 'Bản thân / Chủ hộ' },
  { id: 'me', label: 'Mẹ' },
  { id: 'bo', label: 'Bố' },
  { id: 'vo-chong', label: 'Vợ / Chồng' },
  { id: 'con-gai', label: 'Con gái' },
  { id: 'con-trai', label: 'Con trai' },
  { id: 'ong', label: 'Ông' },
  { id: 'ba', label: 'Bà' },
  { id: 'khac', label: 'Thành viên khác' },
]

const GOAL_SUGGESTIONS = [
  'Duy trì cân nặng, ăn lành mạnh, nhiều xơ',
  'Năng lượng cao, đủ đạm, tăng cơ nhẹ',
  'Phát triển chiều cao, bổ sung Canxi & Vitamin',
  'Tăng trưởng thể chất, đủ năng lượng',
  'Thanh đạm, ít dầu mỡ, tốt cho tim mạch',
]

const LIKE_SUGGESTIONS = ['Thịt kho', 'Cá kho', 'Rau củ', 'Hải sản', 'Thịt gà', 'Trứng rán', 'Canh thanh mát', 'Đậu phụ']
const ALLERGY_SUGGESTIONS = ['Hải sản có vỏ', 'Đậu phộng', 'Sữa', 'Trứng', 'Gluten']
const CANNOT_EAT_SUGGESTIONS = ['Thịt bò', 'Nội tạng', 'Đồ sống', 'Mắm tôm']
const DISLIKE_SUGGESTIONS = ['Hành lá', 'Mướp đắng', 'Rau mùi', 'Cà tím', 'Ớt']

function createInitialDraft(member) {
  if (!member) {
    return {
      name: '',
      role: 'khac',
      relationLabel: '',
      birth_year: '',
      sex: '',
      activity_level: DEFAULT_ACTIVITY_LEVEL,
      heightCm: '',
      weightKg: '',
      goal: '',
      spiceLevel: 2,
      likes: [],
      allergies: [],
      cannotEat: [],
      dislikes: [],
    }
  }
  return {
    name: member.name || '',
    role: member.role || 'khac',
    relationLabel: member.relationLabel || '',
    birth_year: Number.isInteger(member.birth_year) ? String(member.birth_year) : '',
    sex: member.sex || '',
    activity_level: member.activity_level || DEFAULT_ACTIVITY_LEVEL,
    heightCm: member.heightCm != null ? String(member.heightCm) : '',
    weightKg: member.weightKg != null ? String(member.weightKg) : '',
    goal: member.goal || '',
    spiceLevel: Number.isFinite(Number(member.spiceLevel)) ? Number(member.spiceLevel) : 2,
    likes: Array.isArray(member.likes) ? member.likes : [],
    allergies: Array.isArray(member.allergies) ? member.allergies : [],
    cannotEat: Array.isArray(member.cannotEat) ? member.cannotEat : [],
    dislikes: Array.isArray(member.dislikes) ? member.dislikes : [],
  }
}

/**
 * Modal Thêm hoặc Chỉnh sửa hồ sơ thành viên gia đình.
 *
 * @param {object} props
 * @param {boolean} props.open - Trạng thái hiển thị modal.
 * @param {object|null} props.member - Thành viên đang sửa (`null` nếu tạo mới).
 * @param {() => void} props.onClose - Callback đóng modal.
 * @param {(cleanData: object) => void} props.onSubmit - Callback lưu thành viên.
 */
export default function MemberFormModal({ open, member = null, onClose, onSubmit }) {
  const currentYear = getCurrentYear()
  const isEditing = Boolean(member?.id)

  const [draft, setDraft] = useState(() => createInitialDraft(member))
  const [nameError, setNameError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({ birth_year: '', sex: '', activity_level: '' })

  useEffect(() => {
    if (!open) return
    setDraft(createInitialDraft(member))
    setNameError('')
    setFieldErrors({ birth_year: '', sex: '', activity_level: '' })
  }, [open, member])

  useEffect(() => {
    if (!open) return undefined
    function handleEsc(e) {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [open, onClose])

  if (!open) return null

  const previewAge = computeAgeFromBirthYear(draft.birth_year)

  function handleRoleChange(roleId) {
    const matched = RELATION_PRESETS.find(r => r.id === roleId)
    setDraft(prev => ({
      ...prev,
      role: roleId,
      relationLabel:
        roleId === 'ban-than'
          ? 'Chủ hộ'
          : roleId === 'khac'
            ? ''
            : matched?.label || '',
    }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    const cleanName = String(draft.name || '').trim()
    const parsedYear = draft.birth_year === '' ? null : Number(draft.birth_year)
    const validation = validateNutritionFields({
      birth_year: parsedYear,
      sex: draft.sex,
      activity_level: draft.activity_level || DEFAULT_ACTIVITY_LEVEL,
    })

    setNameError(cleanName ? '' : 'Vui lòng nhập tên thành viên.')
    setFieldErrors(validation.errors)
    if (!cleanName || !validation.valid) return

    const computedAge = computeAgeFromBirthYear(parsedYear)
    const isChild = typeof computedAge === 'number' ? computedAge < 12 : false
    const isElderly = typeof computedAge === 'number' ? !isChild && computedAge >= 60 : false
    const parsedHeight = draft.heightCm !== '' ? Number(draft.heightCm) : null
    const parsedWeight = draft.weightKg !== '' ? Number(draft.weightKg) : null

    onSubmit?.({
      name: cleanName,
      role: draft.role || 'khac',
      relationLabel: String(draft.relationLabel || '').trim(),
      birth_year: parsedYear,
      age: computedAge,
      sex: draft.sex,
      activity_level: draft.activity_level || DEFAULT_ACTIVITY_LEVEL,
      heightCm: Number.isFinite(parsedHeight) && parsedHeight > 0 ? Math.round(parsedHeight) : null,
      weightKg: Number.isFinite(parsedWeight) && parsedWeight > 0 ? Math.round(parsedWeight * 10) / 10 : null,
      goal: String(draft.goal || '').trim(),
      isChild,
      isElderly,
      spiceLevel: Number(draft.spiceLevel) || 0,
      likes: draft.likes,
      allergies: draft.allergies,
      cannotEat: draft.cannotEat,
      dislikes: draft.dislikes,
    })
  }

  return (
    <div
      className="fm-modal-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="fm-modal" role="dialog" aria-modal="true" aria-labelledby="fm-modal-title">
        <header className="fm-modal-head">
          <div>
            <h2 id="fm-modal-title">
              <UserPlus size={19} strokeWidth={2.1} aria-hidden="true" />
              <span>{isEditing ? `Chỉnh sửa hồ sơ ${member.name}` : 'Thêm thành viên gia đình'}</span>
            </h2>
            <p>
              Nhập thông tin cơ bản và khẩu vị để DailyMeal tính khẩu phần và cảnh báo dị ứng chính xác.
            </p>
          </div>
          <button type="button" className="fm-modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
            <X size={18} strokeWidth={2} />
          </button>
        </header>

        <form className="fm-modal-form" onSubmit={handleSubmit}>
          <div className="fm-modal-body">
            {/* Hàng 1: Họ tên + Vai trò */}
            <div className="fm-form-grid-2">
              <label className="fm-field">
                <span>Tên thành viên <em>*</em></span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={e => {
                    setDraft(p => ({ ...p, name: e.target.value }))
                    if (nameError) setNameError('')
                  }}
                  placeholder="VD: Nguyễn Thu Hà, Bé Minh..."
                  maxLength={100}
                  autoFocus
                />
                {nameError && <small className="fm-field-err">{nameError}</small>}
              </label>

              <label className="fm-field">
                <span>Quan hệ / Vai trò</span>
                <select value={draft.role} onChange={e => handleRoleChange(e.target.value)}>
                  {RELATION_PRESETS.map(r => (
                    <option key={r.id} value={r.id}>{r.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Hàng 2: Năm sinh · Giới tính · Mức vận động (bắt buộc cho tính dinh dưỡng Backend) */}
            <div className="fm-form-grid-3">
              <label className="fm-field">
                <span>
                  Năm sinh <em>*</em>
                  {previewAge !== null && <strong className="fm-age-hint">({previewAge} tuổi)</strong>}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.birth_year}
                  onChange={e => {
                    const clean = e.target.value.replace(/[^\d]/g, '').slice(0, 4)
                    setDraft(p => ({ ...p, birth_year: clean }))
                    setFieldErrors(prev => ({ ...prev, birth_year: '' }))
                  }}
                  placeholder={`${MIN_BIRTH_YEAR}–${currentYear}`}
                />
                {fieldErrors.birth_year && <small className="fm-field-err">{fieldErrors.birth_year}</small>}
              </label>

              <div className="fm-field">
                <span>Giới tính <em>*</em></span>
                <div className="fm-seg-group" role="radiogroup" aria-label="Giới tính">
                  {SEX_OPTIONS.map(opt => {
                    const active = draft.sex === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`fm-seg-btn${active ? ' is-active' : ''}`}
                        onClick={() => {
                          setDraft(p => ({ ...p, sex: opt.value }))
                          setFieldErrors(prev => ({ ...prev, sex: '' }))
                        }}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
                {fieldErrors.sex && <small className="fm-field-err">{fieldErrors.sex}</small>}
              </div>

              <label className="fm-field">
                <span>Mức vận động <em>*</em></span>
                <select
                  value={draft.activity_level}
                  onChange={e => setDraft(p => ({ ...p, activity_level: e.target.value }))}
                >
                  {ACTIVITY_LEVEL_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.fullLabel}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Hàng 3: Chiều cao · Cân nặng · Mức ăn cay */}
            <div className="fm-form-grid-3">
              <label className="fm-field">
                <span>Chiều cao (cm)</span>
                <input
                  type="number"
                  min="40"
                  max="230"
                  value={draft.heightCm}
                  onChange={e => setDraft(p => ({ ...p, heightCm: e.target.value }))}
                  placeholder="VD: 165"
                />
              </label>

              <label className="fm-field">
                <span>Cân nặng (kg)</span>
                <input
                  type="number"
                  min="3"
                  max="200"
                  step="0.5"
                  value={draft.weightKg}
                  onChange={e => setDraft(p => ({ ...p, weightKg: e.target.value }))}
                  placeholder="VD: 56"
                />
              </label>

              <label className="fm-field">
                <span>Mức độ ăn cay</span>
                <select
                  value={draft.spiceLevel}
                  onChange={e => setDraft(p => ({ ...p, spiceLevel: Number(e.target.value) }))}
                >
                  {SPICE_LEVELS.map(sp => (
                    <option key={sp.value} value={sp.value}>{sp.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Hàng 4: Mục tiêu dinh dưỡng */}
            <div className="fm-field">
              <span>Mục tiêu dinh dưỡng</span>
              <input
                type="text"
                value={draft.goal}
                onChange={e => setDraft(p => ({ ...p, goal: e.target.value }))}
                placeholder="VD: Duy trì cân nặng, ăn lành mạnh, nhiều xơ..."
                maxLength={160}
              />
              <div className="fm-quick-goals">
                {GOAL_SUGGESTIONS.map(g => (
                  <button
                    key={g}
                    type="button"
                    className={`fm-quick-pill${draft.goal === g ? ' is-active' : ''}`}
                    onClick={() => setDraft(p => ({ ...p, goal: g }))}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Hàng 5: Khẩu vị & Hạn chế thực phẩm (đồng bộ `restrictions` lên Backend) */}
            <div className="fm-tags-stack">
              <TagInput
                label="Món / nguyên liệu yêu thích"
                tags={draft.likes}
                suggestions={LIKE_SUGGESTIONS}
                placeholder="VD: rau củ, thịt kho, cá kho..."
                variant="like"
                onChange={next => setDraft(p => ({ ...p, likes: next }))}
              />
              <TagInput
                label="Dị ứng thực phẩm (Tránh tuyệt đối)"
                tags={draft.allergies}
                suggestions={ALLERGY_SUGGESTIONS}
                placeholder="VD: hải sản có vỏ, đậu phộng..."
                variant="allergy"
                onChange={next => setDraft(p => ({ ...p, allergies: next }))}
              />
              <TagInput
                label="Không ăn được / Kiêng"
                tags={draft.cannotEat}
                suggestions={CANNOT_EAT_SUGGESTIONS}
                placeholder="VD: thịt bò, nội tạng, đồ sống..."
                variant="dislike"
                onChange={next => setDraft(p => ({ ...p, cannotEat: next }))}
              />
              <TagInput
                label="Không thích (Hạn chế gợi ý)"
                tags={draft.dislikes}
                suggestions={DISLIKE_SUGGESTIONS}
                placeholder="VD: hành lá, mướp đắng, ớt..."
                variant="dislike"
                onChange={next => setDraft(p => ({ ...p, dislikes: next }))}
              />
            </div>
          </div>

          <footer className="fm-modal-foot">
            <button type="button" className="fm-btn-cancel" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="fm-btn-save">
              <Check size={15} strokeWidth={2.3} aria-hidden="true" />
              <span>{isEditing ? 'Lưu thay đổi' : 'Thêm thành viên'}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
