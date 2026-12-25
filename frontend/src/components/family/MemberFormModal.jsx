/**
 * @file components/family/MemberFormModal.jsx
 * @description Hộp thoại Thêm mới / Chỉnh sửa hồ sơ thành viên gia đình:
 *  - Lưới 8 thẻ Vai trò trong gia đình sử dụng biểu tượng vector tối giản đồng bộ nhận diện DailyMeal.
 *  - Ô nhập Tên hiển thị (tùy chọn — nếu bỏ trống tự động lấy tên theo Vai trò đã chọn).
 *  - Khối Thông tin tính nhu cầu dinh dưỡng (Năm sinh, Giới tính, 3 thẻ Mức độ vận động).
 *  - Mục Mục tiêu dinh dưỡng (nhập tay hoặc chọn nhanh từ gợi ý).
 *  - Ô nhập Thích ăn & Dị ứng / kiêng kèm gợi ý tra cứu từ `/api/v1/ingredients`.
 */
import { useEffect, useState } from 'react'
import {
  Activity,
  Calendar,
  Check,
  Flower2,
  Glasses,
  Heart,
  Shield,
  Smile,
  Sun,
  Target,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import {
  DEFAULT_ACTIVITY_LEVEL,
  MIN_BIRTH_YEAR,
  SEX_OPTIONS,
  computeAgeFromBirthYear,
  getCurrentYear,
  validateNutritionFields,
} from '@/services/eatingProfilesApi'
import TagInput from './TagInput'

/** 8 vai trò trong gia đình dùng biểu tượng vector tối giản thay cho emoji hoạt hình. */
const FAMILY_ROLE_CARDS = [
  { id: 'ban-than', label: 'Bản thân', Icon: UserCheck, relationLabel: 'Bản thân', defaultSex: '' },
  { id: 'bo', label: 'Bố', Icon: Shield, relationLabel: 'Bố', defaultSex: 'MALE' },
  { id: 'me', label: 'Mẹ', Icon: Heart, relationLabel: 'Mẹ', defaultSex: 'FEMALE' },
  { id: 'con-trai', label: 'Con trai', Icon: Smile, relationLabel: 'Con trai', defaultSex: 'MALE' },
  { id: 'con-gai', label: 'Con gái', Icon: Flower2, relationLabel: 'Con gái', defaultSex: 'FEMALE' },
  { id: 'ong', label: 'Ông', Icon: Glasses, relationLabel: 'Ông', defaultSex: 'MALE' },
  { id: 'ba', label: 'Bà', Icon: Sun, relationLabel: 'Bà', defaultSex: 'FEMALE' },
  { id: 'khac', label: 'Khác', Icon: Users, relationLabel: '', defaultSex: '' },
]

/** 3 thẻ mức độ vận động gửi lên Backend (`LIGHT` / `MODERATE` / `HEAVY`). */
const ACTIVITY_CARDS = [
  {
    value: 'LIGHT',
    label: 'Nhẹ',
    desc: 'Văn phòng, học sinh, sinh viên, ít vận động',
  },
  {
    value: 'MODERATE',
    label: 'Trung bình',
    desc: 'Nội trợ, bán hàng, đi bộ / vận động thường xuyên',
  },
  {
    value: 'HEAVY',
    label: 'Nặng',
    desc: 'Xây dựng, nông nghiệp, khuân vác, vận động viên',
  },
]

const GOAL_SUGGESTIONS = [
  'Duy trì cân nặng, ăn lành mạnh',
  'Năng lượng cao, đủ đạm, tăng cơ',
  'Phát triển chiều cao, bổ sung Canxi',
  'Thanh đạm, ít dầu mỡ, tốt cho tim mạch',
  'Giảm cân lành mạnh, nhiều rau xanh',
]

const LIKE_SUGGESTIONS = ['Thịt', 'Cá', 'Rau xanh', 'Trứng', 'Canh', 'Súp']
const ALLERGY_SUGGESTIONS = ['Hải sản có vỏ', 'Đậu phộng', 'Sữa', 'Trứng', 'Gluten']

function createInitialDraft(member) {
  if (!member) {
    return {
      name: '',
      role: 'ban-than',
      relationLabel: 'Bản thân',
      birth_year: '',
      sex: '',
      activity_level: DEFAULT_ACTIVITY_LEVEL,
      goal: '',
      likes: [],
      allergies: [],
      cannotEat: [],
      dislikes: [],
    }
  }
  const matchedRole = FAMILY_ROLE_CARDS.find(r => r.id === member.role)
  return {
    name: member.name || '',
    role: matchedRole ? matchedRole.id : 'khac',
    relationLabel: member.relationLabel || matchedRole?.relationLabel || '',
    birth_year: Number.isInteger(member.birth_year) ? String(member.birth_year) : '',
    sex: member.sex || '',
    activity_level: member.activity_level || DEFAULT_ACTIVITY_LEVEL,
    goal: member.goal || '',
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

  const syncKey = open ? `open:${member?.id ?? 'new'}` : 'closed'
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey)
  const [draft, setDraft] = useState(() => createInitialDraft(member))
  const [fieldErrors, setFieldErrors] = useState({ birth_year: '', sex: '', activity_level: '' })

  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey)
    if (open) {
      setDraft(createInitialDraft(member))
      setFieldErrors({ birth_year: '', sex: '', activity_level: '' })
    }
  }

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
  const selectedRoleCard = FAMILY_ROLE_CARDS.find(r => r.id === draft.role) || FAMILY_ROLE_CARDS[0]

  function handleSelectRole(roleCard) {
    setDraft(prev => ({
      ...prev,
      role: roleCard.id,
      relationLabel: roleCard.relationLabel,
      sex: !prev.sex && roleCard.defaultSex ? roleCard.defaultSex : prev.sex,
    }))
    if (roleCard.defaultSex) {
      setFieldErrors(prev => ({ ...prev, sex: '' }))
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    // Nếu người dùng không nhập tên hiển thị -> mặc định lấy theo tên Vai trò trong gia đình đã chọn
    const typedName = String(draft.name || '').trim()
    const cleanName = typedName || selectedRoleCard.label || 'Thành viên'

    const parsedYear = draft.birth_year === '' ? null : Number(draft.birth_year)
    const validation = validateNutritionFields({
      birth_year: parsedYear,
      sex: draft.sex,
      activity_level: draft.activity_level || DEFAULT_ACTIVITY_LEVEL,
    })

    setFieldErrors(validation.errors)
    if (!validation.valid) return

    const computedAge = computeAgeFromBirthYear(parsedYear)
    const isChild = typeof computedAge === 'number' ? computedAge < 12 : false
    const isElderly = typeof computedAge === 'number' ? !isChild && computedAge >= 60 : false

    onSubmit?.({
      name: cleanName,
      role: draft.role || 'khac',
      relationLabel: String(draft.relationLabel || '').trim(),
      birth_year: parsedYear,
      age: computedAge,
      sex: draft.sex,
      activity_level: draft.activity_level || DEFAULT_ACTIVITY_LEVEL,
      heightCm: member?.heightCm ?? null,
      weightKg: member?.weightKg ?? null,
      goal: String(draft.goal || '').trim(),
      isChild,
      isElderly,
      spiceLevel: Number.isFinite(Number(member?.spiceLevel)) ? Number(member.spiceLevel) : 2,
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
      <div className="fm-modal fm-modal--rda" role="dialog" aria-modal="true" aria-labelledby="fm-modal-title">
        {/* Đầu hộp thoại */}
        <header className="fm-modal-head fm-modal-head--rda">
          <div>
            <h2 id="fm-modal-title" className="fm-modal-title-serif">
              {isEditing ? `Chỉnh sửa hồ sơ ${member.name}` : 'Thêm hồ sơ thành viên'}
            </h2>
            <p>
              Thông tin năm sinh, giới tính và mức vận động giúp DailyMeal tính đúng nhu cầu dinh dưỡng.
            </p>
          </div>
          <button
            type="button"
            className="fm-modal-close fm-modal-close--round"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
          >
            <X size={18} strokeWidth={2.1} />
          </button>
        </header>

        <form className="fm-modal-form" onSubmit={handleSubmit}>
          <div className="fm-modal-body fm-modal-body--rda">
            {/* 1. Vai trò trong gia đình (lưới 4 cột × 2 hàng với icon vector tối giản) */}
            <div className="fm-field">
              <span>Vai trò trong gia đình</span>
              <div className="fm-role-grid" role="radiogroup" aria-label="Vai trò trong gia đình">
                {FAMILY_ROLE_CARDS.map(card => {
                  const RoleIcon = card.Icon
                  const active = draft.role === card.id
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`fm-role-card${active ? ' is-active' : ''}`}
                      onClick={() => handleSelectRole(card)}
                    >
                      <span className="fm-role-ico-wrap" aria-hidden="true">
                        <RoleIcon size={18} strokeWidth={2} />
                      </span>
                      <span className="fm-role-text">{card.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 2. Tên hiển thị (tùy chọn — bỏ trống sẽ tự lấy theo tên vai trò) */}
            <label className="fm-field">
              <span>Tên hiển thị</span>
              <input
                type="text"
                className="fm-input-lg"
                value={draft.name}
                onChange={e => setDraft(p => ({ ...p, name: e.target.value }))}
                placeholder={`Để trống sẽ mặc định là “${selectedRoleCard.label}”`}
                maxLength={100}
              />
            </label>

            {/* 3. Khối Thông tin tính nhu cầu dinh dưỡng */}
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
                    type="text"
                    inputMode="numeric"
                    className="fm-input-lg"
                    value={draft.birth_year}
                    onChange={e => {
                      const clean = e.target.value.replace(/[^\d]/g, '').slice(0, 4)
                      setDraft(p => ({ ...p, birth_year: clean }))
                      setFieldErrors(prev => ({ ...prev, birth_year: '' }))
                    }}
                    placeholder={`VD: 1994 (${MIN_BIRTH_YEAR}–${currentYear})`}
                  />
                  {fieldErrors.birth_year ? (
                    <small className="fm-field-err">{fieldErrors.birth_year}</small>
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
                      const active = draft.sex === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`fm-sex-btn${active ? ' is-active' : ''}`}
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
              </div>

              <div className="fm-field">
                <span className="fm-label-ico">
                  <Activity size={14} strokeWidth={2.1} aria-hidden="true" />
                  <span>Mức độ vận động</span>
                </span>
                <div className="fm-act-grid" role="radiogroup" aria-label="Mức độ vận động">
                  {ACTIVITY_CARDS.map(card => {
                    const active = (draft.activity_level || DEFAULT_ACTIVITY_LEVEL) === card.value
                    return (
                      <button
                        key={card.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`fm-act-card${active ? ' is-active' : ''}`}
                        onClick={() => setDraft(p => ({ ...p, activity_level: card.value }))}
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

            {/* 4. Mục tiêu dinh dưỡng */}
            <div className="fm-field">
              <span className="fm-label-ico">
                <Target size={14} strokeWidth={2.1} aria-hidden="true" />
                <span>Mục tiêu dinh dưỡng</span>
              </span>
              <input
                type="text"
                className="fm-input-lg"
                value={draft.goal}
                onChange={e => setDraft(p => ({ ...p, goal: e.target.value }))}
                placeholder="VD: Duy trì cân nặng, tăng cơ, ăn thanh đạm..."
                maxLength={160}
              />
              <div className="fm-goal-pills">
                {GOAL_SUGGESTIONS.map(sug => {
                  const isActive = draft.goal.trim().toLowerCase() === sug.toLowerCase()
                  return (
                    <button
                      key={sug}
                      type="button"
                      className={`fm-goal-pill${isActive ? ' is-active' : ''}`}
                      onClick={() => setDraft(p => ({ ...p, goal: isActive ? '' : sug }))}
                    >
                      {sug}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 5. Thích ăn */}
            <div className="fm-field fm-field--tag">
              <span>Thích ăn</span>
              <TagInput
                id="fm-likes"
                value={draft.likes}
                onChange={v => setDraft(p => ({ ...p, likes: v }))}
                placeholder="Gõ rồi nhấn Enter, ví dụ: Cá"
                suggestions={LIKE_SUGGESTIONS}
                tone="like"
                ingredientLookup
              />
            </div>

            {/* 6. Dị ứng / kiêng */}
            <div className="fm-field fm-field--tag">
              <span>Dị ứng / kiêng</span>
              <TagInput
                id="fm-allergies"
                value={draft.allergies}
                onChange={v => setDraft(p => ({ ...p, allergies: v }))}
                placeholder="Không có thì để trống"
                suggestions={ALLERGY_SUGGESTIONS}
                tone="danger"
                ingredientLookup
              />
            </div>
          </div>

          {/* Chân hộp thoại */}
          <footer className="fm-modal-foot fm-modal-foot--rda">
            <button type="button" className="fm-btn-cancel" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="fm-btn-save fm-btn-save--rda">
              <span>{isEditing ? 'Lưu thay đổi' : 'Thêm thành viên'}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
