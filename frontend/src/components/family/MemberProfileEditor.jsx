import { useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, Camera, Check, Flame, Heart, Leaf, RotateCcw, Trash2, Upload, X } from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import {
  ACTIVITY_LEVEL_OPTIONS,
  DEFAULT_ACTIVITY_LEVEL,
  MIN_BIRTH_YEAR,
  SEX_OPTIONS,
  computeAgeFromBirthYear,
  getCurrentYear,
  isProfileMissingNutrition,
  validateNutritionFields,
} from '@/services'
import {
  FAMILY_AVATAR_PRESETS,
  inferAvatarPresetId,
  SPICE_LEVELS,
  spiceLabel,
} from '@/utils/family'
import {
  AvatarPresetPreview,
  ChiliIcon,
  MemberAvatar,
} from './FamilyIllustrations'
import TagInput from './TagInput'

const LIKE_SUGGESTIONS = ['Thịt', 'Cá', 'Rau xanh', 'Trứng', 'Canh thanh mát', 'Súp', 'Trái cây', 'Đậu phụ']
const ALLERGY_SUGGESTIONS = ['Hải sản có vỏ', 'Đậu phộng', 'Sữa', 'Trứng', 'Gluten']
const CANNOT_EAT_SUGGESTIONS = ['Thịt bò', 'Nội tạng', 'Đồ sống', 'Mắm tôm']
const DISLIKE_SUGGESTIONS = ['Hành sống', 'Mướp đắng', 'Rau mùi', 'Cà tím', 'Ớt']

const EMPTY_NUTRITION_ERRORS = { birth_year: '', sex: '', activity_level: '' }

function createEmptyDraft() {
  const defaultAge = 30
  return {
    role: 'khac',
    name: '',
    birth_year: getCurrentYear() - defaultAge,
    age: defaultAge,
    sex: '',
    activity_level: DEFAULT_ACTIVITY_LEVEL,
    isChild: false,
    isElderly: false,
    spiceLevel: 2,
    likes: [],
    allergies: [],
    cannotEat: [],
    dislikes: [],
    avatarPreset: '',
    avatarDataUrl: '',
  }
}

function hydrateDraft(member) {
  const base = createEmptyDraft()
  if (!member) return base
  return {
    ...base,
    ...member,
    birth_year: member.birth_year ?? '',
    sex: member.sex ?? '',
    activity_level: member.activity_level || DEFAULT_ACTIVITY_LEVEL,
  }
}

function getChiliCount(level) {
  const n = Number(level)
  if (n <= 0) return 0
  if (n === 1) return 1
  if (n === 2) return 2
  if (n === 3 || n === 4) return 3
  return 4
}

function renderSpiceIcons(level, isActive = false) {
  const count = getChiliCount(level)
  if (count === 0) {
    return (
      <span className="oft-spice-icons" aria-hidden="true">
        <Leaf size={12} strokeWidth={2.2} className={isActive ? 'is-leaf-active' : 'is-leaf'} />
      </span>
    )
  }
  return (
    <span className="oft-spice-icons" aria-hidden="true">
      {Array.from({ length: count }, (_, idx) => (
        <ChiliIcon key={idx} size={11} active={isActive} />
      ))}
    </span>
  )
}

function resizeImageToSquareDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const size = 160
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas không khả dụng'))
          return
        }
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = reject
      img.src = String(reader.result || '')
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export default function MemberProfileEditor({
  member,
  isNew = false,
  onUpdate,
  onCreate,
  onCancelNew,
  onDelete,
}) {
  const toast = useToast()
  const fileInputRef = useRef(null)
  const [currentYear] = useState(() => getCurrentYear())
  const [prevKey, setPrevKey] = useState(isNew ? 'new' : member?.id)
  const [draft, setDraft] = useState(() => (isNew ? createEmptyDraft() : hydrateDraft(member)))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false)
  const [nameError, setNameError] = useState('')
  const [nutritionErrors, setNutritionErrors] = useState(EMPTY_NUTRITION_ERRORS)

  const currentKey = isNew ? 'new' : member?.id
  if (currentKey !== prevKey) {
    setPrevKey(currentKey)
    setDraft(isNew ? createEmptyDraft() : hydrateDraft(member))
    setConfirmDelete(false)
    setAvatarPickerOpen(false)
    setNameError('')
    setNutritionErrors(EMPTY_NUTRITION_ERRORS)
  }

  function applyPatch(patch) {
    const next = { ...draft, ...patch }
    setDraft(next)
    if (!isNew && member?.id) {
      if (patch.name !== undefined && !String(patch.name).trim()) {
        setNameError('Vui lòng nhập tên thành viên')
        return
      }
      setNameError('')
      onUpdate(member.id, next)
    }
  }

  function handleBirthYearChange(rawVal) {
    if (rawVal === '') {
      setNutritionErrors(prev => ({ ...prev, birth_year: '' }))
      applyPatch({ birth_year: '' })
      return
    }
    const parsed = Number(rawVal)
    const ageFromYear = computeAgeFromBirthYear(parsed)
    if (ageFromYear !== null) {
      setNutritionErrors(prev => ({ ...prev, birth_year: '' }))
      applyPatch({
        birth_year: parsed,
        age: ageFromYear,
        isChild: ageFromYear < 12,
        isElderly: ageFromYear >= 60,
      })
    } else {
      applyPatch({ birth_year: rawVal })
    }
  }

  function handleAgeChange(rawAge) {
    const num = Math.max(0, Math.min(120, Number(rawAge) || 0))
    setNutritionErrors(prev => ({ ...prev, birth_year: '' }))
    applyPatch({
      age: num,
      birth_year: Math.max(MIN_BIRTH_YEAR, currentYear - num),
      isChild: num < 12,
      isElderly: num >= 60,
    })
  }

  function handleAgeGroupPick(group) {
    setNutritionErrors(prev => ({ ...prev, birth_year: '' }))
    if (group === 'child') {
      const nextAge = Number.isFinite(draft.age) && draft.age < 12 ? draft.age : 8
      applyPatch({
        isChild: true,
        isElderly: false,
        age: nextAge,
        birth_year: currentYear - nextAge,
      })
    } else if (group === 'elderly') {
      const nextAge = Number.isFinite(draft.age) && draft.age >= 60 ? draft.age : 65
      applyPatch({
        isChild: false,
        isElderly: true,
        age: nextAge,
        birth_year: currentYear - nextAge,
      })
    } else {
      const nextAge = Number.isFinite(draft.age) && draft.age >= 12 && draft.age < 60 ? draft.age : 32
      applyPatch({
        isChild: false,
        isElderly: false,
        age: nextAge,
        birth_year: currentYear - nextAge,
      })
    }
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast('Vui lòng chọn tệp hình ảnh hợp lệ')
      return
    }
    try {
      const dataUrl = await resizeImageToSquareDataUrl(file)
      applyPatch({ avatarDataUrl: dataUrl })
      setAvatarPickerOpen(false)
      toast('Đã cập nhật ảnh đại diện thành viên')
    } catch {
      toast('Không thể đọc ảnh này, vui lòng thử ảnh khác')
    }
  }

  function handleExplicitSave(e) {
    e.preventDefault()
    if (!draft.name.trim()) {
      setNameError('Vui lòng nhập tên gọi của thành viên.')
      return
    }
    setNameError('')

    const parsedYear =
      draft.birth_year === '' || draft.birth_year === null || draft.birth_year === undefined
        ? null
        : Number(draft.birth_year)
    const validation = validateNutritionFields({
      birth_year: parsedYear,
      sex: draft.sex,
      activity_level: draft.activity_level || DEFAULT_ACTIVITY_LEVEL,
    })
    if (isNew && !validation.valid) {
      setNutritionErrors(validation.errors)
      return
    }
    setNutritionErrors(validation.valid ? EMPTY_NUTRITION_ERRORS : validation.errors)

    const resolvedAge = computeAgeFromBirthYear(parsedYear) ?? draft.age ?? null
    const clean = {
      ...draft,
      name: draft.name.trim(),
      birth_year: Number.isInteger(parsedYear) ? parsedYear : null,
      age: resolvedAge,
      sex: draft.sex || null,
      activity_level: draft.activity_level || DEFAULT_ACTIVITY_LEVEL,
    }
    if (isNew) {
      onCreate(clean)
      return
    }
    if (member?.id) {
      onUpdate(member.id, clean)
      toast(`Đã lưu thay đổi hồ sơ ${clean.name}`)
    }
  }

  if (!isNew && !member) {
    return (
      <div className="oft-editor-empty">
        <h3>Chưa chọn thành viên</h3>
        <p>Chọn một người thân bên trái hoặc bấm &ldquo;Thêm thành viên&rdquo; để thiết lập khẩu vị.</p>
      </div>
    )
  }

  const stageKey = draft.isChild ? 'child' : draft.isElderly ? 'elderly' : 'adult'
  const activeSpiceVal = draft.spiceLevel === 4 ? 3 : draft.spiceLevel
  const effectivePresetId = inferAvatarPresetId(draft)

  return (
    <form className="oft-editor" onSubmit={handleExplicitSave}>
      {/* Hàng đầu gọn: Avatar minh họa bấm đổi + Tiêu đề + Lưu thay đổi / Xóa ở góc phải */}
      <div className="oft-editor-head">
        <div className="oft-editor-identity">
          <button
            type="button"
            className="oft-editor-avatar-btn"
            onClick={() => setAvatarPickerOpen(prev => !prev)}
            title="Đổi avatar minh họa hoặc tải ảnh lên"
            aria-expanded={avatarPickerOpen}
            aria-label="Đổi avatar thành viên"
          >
            <MemberAvatar member={draft} size={56} />
            <span className="oft-avatar-edit-badge" aria-hidden="true">
              <Camera size={11} strokeWidth={2.2} />
            </span>
          </button>

          <div>
            {isNew && <span className="oft-editor-kicker">THÊM THÀNH VIÊN MỚI</span>}
            <h3 className="oft-editor-title">
              {isNew ? (draft.name.trim() || 'Thành viên mới') : draft.name}
            </h3>
          </div>
        </div>

        <div className="oft-editor-head-actions">
          {!isNew && !confirmDelete && (
            <>
              <button type="submit" className="oft-btn-primary-sm">
                <Check size={13} strokeWidth={2.2} />
                <span>Lưu thay đổi</span>
              </button>
              <button
                type="button"
                className="oft-btn-text-danger"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} strokeWidth={1.9} />
                <span>Xóa</span>
              </button>
            </>
          )}

          {!isNew && confirmDelete && (
            <div className="oft-delete-confirm">
              <span>Xóa {member.name}?</span>
              <button
                type="button"
                className="oft-btn-danger-solid"
                onClick={() => onDelete(member.id)}
              >
                Xác nhận
              </button>
              <button
                type="button"
                className="oft-btn-ghost-sm"
                onClick={() => setConfirmDelete(false)}
              >
                Hủy
              </button>
            </div>
          )}

          {isNew && (
            <>
              <button type="button" className="oft-btn-ghost-sm" onClick={onCancelNew}>
                <X size={14} />
                <span>Hủy</span>
              </button>
              <button type="submit" className="oft-btn-accent-sm">
                <Check size={14} strokeWidth={2.2} />
                <span>Lưu thành viên</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bộ chọn Avatar minh họa + Tải ảnh cá nhân */}
      {avatarPickerOpen && (
        <div className="oft-avatar-picker" role="region" aria-label="Chọn avatar thành viên">
          <div className="oft-avatar-picker-head">
            <span>Chọn hình minh họa gia đình hoặc ảnh cá nhân</span>
            <div className="oft-avatar-picker-tools">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleAvatarUpload}
              />
              <button
                type="button"
                className="oft-avatar-upload-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13} strokeWidth={2} />
                <span>Tải ảnh lên</span>
              </button>
              {draft.avatarDataUrl && (
                <button
                  type="button"
                  className="oft-avatar-reset-btn"
                  onClick={() => applyPatch({ avatarDataUrl: '' })}
                >
                  <RotateCcw size={12} strokeWidth={2} />
                  <span>Dùng minh họa</span>
                </button>
              )}
              <button
                type="button"
                className="oft-inline-icon-btn"
                onClick={() => setAvatarPickerOpen(false)}
                aria-label="Đóng chọn avatar"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="oft-avatar-preset-grid">
            {FAMILY_AVATAR_PRESETS.map(preset => {
              const selected = !draft.avatarDataUrl && effectivePresetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`oft-avatar-preset-btn${selected ? ' is-active' : ''}`}
                  onClick={() => {
                    applyPatch({ avatarPreset: preset.id, avatarDataUrl: '' })
                    setAvatarPickerOpen(false)
                  }}
                >
                  <AvatarPresetPreview presetId={preset.id} size={36} />
                  <span>{preset.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Nhóm 1: Thông tin cơ bản & Dinh dưỡng RDA */}
      <div className="oft-field-block">
        {!isNew && isProfileMissingNutrition({
          birth_year: Number(draft.birth_year),
          sex: draft.sex,
        }) && (
          <div className="oft-nutrition-notice" role="status">
            <AlertCircle size={14} strokeWidth={2} />
            <span>Bổ sung năm sinh và giới tính để DailyMeal tính chuẩn khẩu phần dinh dưỡng (RDA) cho {draft.name || 'thành viên'}.</span>
          </div>
        )}

        <div className="oft-field-row">
          <div className="oft-field oft-field-grow">
            <label htmlFor="oft-member-name">Tên gọi trong nhà</label>
            <input
              id="oft-member-name"
              type="text"
              value={draft.name}
              onChange={e => applyPatch({ name: e.target.value })}
              placeholder="Ví dụ: Mẹ, Bé Bi, Ông nội..."
            />
            {nameError && <small className="oft-error">{nameError}</small>}
          </div>

          <div className="oft-field oft-field-year">
            <label htmlFor="oft-member-birth-year">Năm sinh</label>
            <input
              id="oft-member-birth-year"
              type="number"
              min={MIN_BIRTH_YEAR}
              max={currentYear}
              value={draft.birth_year}
              onChange={e => handleBirthYearChange(e.target.value)}
              placeholder="1995"
            />
            {nutritionErrors.birth_year && <small className="oft-error">{nutritionErrors.birth_year}</small>}
          </div>

          <div className="oft-field oft-field-age">
            <label htmlFor="oft-member-age">Tuổi</label>
            <input
              id="oft-member-age"
              type="number"
              min={0}
              max={120}
              value={draft.age ?? ''}
              onChange={e => handleAgeChange(e.target.value)}
            />
          </div>
        </div>

        <div className="oft-field-split">
          <div className="oft-field">
            <span className="oft-label">Giới tính</span>
            <div className="oft-pill-group" role="radiogroup" aria-label="Giới tính">
              {SEX_OPTIONS.map(opt => {
                const isActive = draft.sex === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={`oft-pill${isActive ? ' is-active' : ''}`}
                    onClick={() => {
                      setNutritionErrors(prev => ({ ...prev, sex: '' }))
                      applyPatch({ sex: opt.value })
                    }}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
            {nutritionErrors.sex && <small className="oft-error">{nutritionErrors.sex}</small>}
          </div>

          <div className="oft-field">
            <span className="oft-label">Nhóm độ tuổi</span>
            <div className="oft-pill-group">
              <button
                type="button"
                className={`oft-pill${stageKey === 'child' ? ' is-active' : ''}`}
                onClick={() => handleAgeGroupPick('child')}
              >
                Trẻ nhỏ (&lt;12t)
              </button>
              <button
                type="button"
                className={`oft-pill${stageKey === 'adult' ? ' is-active' : ''}`}
                onClick={() => handleAgeGroupPick('adult')}
              >
                Trưởng thành
              </button>
              <button
                type="button"
                className={`oft-pill${stageKey === 'elderly' ? ' is-active' : ''}`}
                onClick={() => handleAgeGroupPick('elderly')}
              >
                Cao tuổi (60+)
              </button>
            </div>
          </div>
        </div>

        <div className="oft-field">
          <span className="oft-label">Mức độ vận động hằng ngày</span>
          <div className="oft-activity-grid" role="radiogroup" aria-label="Mức độ vận động">
            {ACTIVITY_LEVEL_OPTIONS.map(opt => {
              const isActive = (draft.activity_level || DEFAULT_ACTIVITY_LEVEL) === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  className={`oft-activity-btn${isActive ? ' is-active' : ''}`}
                  onClick={() => {
                    setNutritionErrors(prev => ({ ...prev, activity_level: '' }))
                    applyPatch({ activity_level: opt.value })
                  }}
                >
                  <strong>{opt.fullLabel}</strong>
                  <span>{opt.desc}</span>
                </button>
              )
            })}
          </div>
          {nutritionErrors.activity_level && (
            <small className="oft-error">{nutritionErrors.activity_level}</small>
          )}
        </div>
      </div>

      {/* Nhóm 2: Thanh chọn Mức độ ăn cay 5 mức với biểu tượng trực quan */}
      <div className="oft-spice-inline">
        <div className="oft-spice-meta">
          <span className="oft-label-ico">
            <Flame size={14} strokeWidth={1.9} />
            <span>Mức độ ăn cay:</span>
          </span>
          <strong className="oft-spice-value">{spiceLabel(draft.spiceLevel)}</strong>
          {renderSpiceIcons(activeSpiceVal, false)}
        </div>

        <div className="oft-spice-bar" role="radiogroup" aria-label="Mức độ ăn cay">
          {SPICE_LEVELS.map(item => {
            const isActive = activeSpiceVal === item.level
            return (
              <button
                key={item.level}
                type="button"
                role="radio"
                aria-checked={isActive}
                className={`oft-spice-seg${isActive ? ' is-active' : ''}`}
                onClick={() => applyPatch({ spiceLevel: item.level })}
              >
                {renderSpiceIcons(item.level, isActive)}
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Nhóm 3: Sở thích & Dị ứng đặt 2 cột song song */}
      <div className="oft-pair-grid">
        <div className="oft-restriction-box is-like">
          <div className="oft-label-row">
            <span className="oft-label-ico is-ok">
              <Heart size={14} strokeWidth={1.9} />
              <span>Món, nguyên liệu yêu thích</span>
            </span>
          </div>
          <TagInput
            id="oft-member-likes"
            value={draft.likes}
            onChange={likes => applyPatch({ likes })}
            placeholder="VD: Cá kho, Canh chua, Rau xanh..."
            suggestions={LIKE_SUGGESTIONS}
            tone="ok"
          />
        </div>

        <div className="oft-restriction-box is-allergy">
          <div className="oft-label-row">
            <span className="oft-label-ico is-warn">
              <AlertTriangle size={14} strokeWidth={2} />
              <span>Dị ứng cần tránh tuyệt đối</span>
            </span>
          </div>
          <TagInput
            id="oft-member-allergies"
            value={draft.allergies}
            onChange={allergies => applyPatch({ allergies })}
            placeholder="VD: Hải sản có vỏ, Đậu phộng..."
            suggestions={ALLERGY_SUGGESTIONS}
            tone="warn"
            ingredientLookup
          />
        </div>
      </div>

      {/* Nhóm 4: Không ăn được & Không thích cũng đặt 2 cột song song gọn gàng */}
      <div className="oft-pair-grid">
        <div className="oft-restriction-box">
          <div className="oft-label-row">
            <span className="oft-label">Không ăn được / Đang kiêng</span>
          </div>
          <TagInput
            id="oft-member-cannot-eat"
            value={draft.cannotEat}
            onChange={cannotEat => applyPatch({ cannotEat })}
            placeholder="VD: Nội tạng, Đồ sống..."
            suggestions={CANNOT_EAT_SUGGESTIONS}
            tone="neutral"
            ingredientLookup
          />
        </div>

        <div className="oft-restriction-box">
          <div className="oft-label-row">
            <span className="oft-label">Nguyên liệu không thích</span>
          </div>
          <TagInput
            id="oft-member-dislikes"
            value={draft.dislikes}
            onChange={dislikes => applyPatch({ dislikes })}
            placeholder="VD: Mướp đắng, Hành sống..."
            suggestions={DISLIKE_SUGGESTIONS}
            tone="neutral"
            ingredientLookup
          />
        </div>
      </div>
    </form>
  )
}
