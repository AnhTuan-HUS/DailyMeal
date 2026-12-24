/**
 * @file components/family/MemberProfileEditor.jsx
 * @description Trình chỉnh sửa hồ sơ thành viên gia đình trong Split View 30/70 (Trang Gia đình).
 * Tích hợp đầy đủ 3 trường dinh dưỡng theo đặc tả Issue #56 (`birth_year`, `sex`, `activity_level`),
 * hiển thị tuổi tự động, cảnh báo hồ sơ cũ thiếu dữ liệu, kết hợp bộ chọn Avatar, độ cay và kiêng kỵ.
 */
import { useRef, useState } from 'react'
import { Activity, AlertTriangle, Camera, Check, Flame, Heart, Leaf, RotateCcw, Trash2, Upload, User, X } from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import {
  ageGroup,
  FAMILY_AVATAR_PRESETS,
  inferAvatarPresetId,
  SPICE_LEVELS,
  spiceLabel,
} from '@/utils/family'
import {
  ACTIVITY_LEVEL_OPTIONS,
  DEFAULT_ACTIVITY_LEVEL,
  MIN_BIRTH_YEAR,
  SEX_OPTIONS,
  computeAgeFromBirthYear,
  getCurrentYear,
  getMissingNutritionLabels,
  isProfileMissingNutrition,
  isSelfProfile,
  validateNutritionFields,
} from '@/services/eatingProfilesApi'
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

function createEmptyDraft(defaultRole = 'khac', defaultName = '') {
  return {
    role: defaultRole || 'khac',
    name: defaultName || '',
    birth_year: '',
    age: null,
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

function toEditorDraft(member, isNew, defaultRole, defaultName) {
  if (isNew) return createEmptyDraft(defaultRole, defaultName)
  return {
    ...createEmptyDraft(),
    ...member,
    birth_year: Number.isInteger(member?.birth_year) ? String(member.birth_year) : '',
    sex: member?.sex || '',
    activity_level: member?.activity_level || DEFAULT_ACTIVITY_LEVEL,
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
  defaultRole = 'khac',
  defaultName = '',
  userFullName = '',
  onUpdate,
  onCreate,
  onCancelNew,
  onDelete,
}) {
  const toast = useToast()
  const fileInputRef = useRef(null)
  const currentYear = getCurrentYear()
  const currentKey = isNew ? `new:${defaultRole}:${defaultName}` : member?.id
  const [prevKey, setPrevKey] = useState(currentKey)
  const [draft, setDraft] = useState(() => toEditorDraft(member, isNew, defaultRole, defaultName))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false)
  const [nameError, setNameError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({ birth_year: '', sex: '', activity_level: '' })

  if (currentKey !== prevKey) {
    setPrevKey(currentKey)
    setDraft(toEditorDraft(member, isNew, defaultRole, defaultName))
    setConfirmDelete(false)
    setAvatarPickerOpen(false)
    setNameError('')
    setFieldErrors({ birth_year: '', sex: '', activity_level: '' })
  }

  /** Chuẩn hóa bản nháp hiện tại sang payload thành viên có kiểu số hợp lệ cho `birth_year` và `age`. */
  function buildCleanMember(sourceDraft) {
    const parsedYear =
      sourceDraft.birth_year === '' || sourceDraft.birth_year === null || sourceDraft.birth_year === undefined
        ? null
        : Number(sourceDraft.birth_year)
    const validYear =
      Number.isInteger(parsedYear) && parsedYear >= MIN_BIRTH_YEAR && parsedYear <= currentYear
        ? parsedYear
        : null
    const computedAge = validYear !== null ? computeAgeFromBirthYear(validYear) : (sourceDraft.age ?? null)
    const isChild = typeof computedAge === 'number' ? computedAge < 12 : Boolean(sourceDraft.isChild)
    const isElderly = typeof computedAge === 'number' ? !isChild && computedAge >= 60 : Boolean(sourceDraft.isElderly && !isChild)

    return {
      ...sourceDraft,
      name: String(sourceDraft.name || '').trim(),
      birth_year: validYear,
      age: computedAge,
      sex: sourceDraft.sex || null,
      activity_level: sourceDraft.activity_level || DEFAULT_ACTIVITY_LEVEL,
      isChild,
      isElderly,
    }
  }

  function applyPatch(patch, { skipAutoSync = false } = {}) {
    const next = { ...draft, ...patch }
    setDraft(next)
    if (!isNew && member?.id && !skipAutoSync) {
      if (patch.name !== undefined && !String(patch.name).trim()) {
        setNameError('Vui lòng nhập tên thành viên')
        return
      }
      setNameError('')
      onUpdate(member.id, buildCleanMember(next))
    }
  }

  /** Xử lý nhập Năm sinh: cho phép gõ tự do 4 chữ số, tự động cập nhật tuổi và đồng bộ khi hợp lệ. */
  function handleBirthYearChange(rawValue) {
    const cleaned = String(rawValue ?? '').replace(/[^\d]/g, '').slice(0, 4)
    const parsed = cleaned.length === 4 ? Number(cleaned) : null
    const isValid = Number.isInteger(parsed) && parsed >= MIN_BIRTH_YEAR && parsed <= currentYear
    const computedAge = isValid ? computeAgeFromBirthYear(parsed) : null

    setFieldErrors(prev => ({ ...prev, birth_year: '' }))
    const patch = {
      birth_year: cleaned,
      ...(isValid
        ? {
            age: computedAge,
            isChild: computedAge < 12,
            isElderly: computedAge >= 60,
          }
        : cleaned === ''
          ? { age: null }
          : {}),
    }
    // Chỉ đồng bộ API khi người dùng đã nhập đủ năm sinh hợp lệ (tránh gửi dở 1-3 chữ số)
    applyPatch(patch, { skipAutoSync: !isValid })
  }

  function handleSexPick(sexVal) {
    setFieldErrors(prev => ({ ...prev, sex: '' }))
    applyPatch({ sex: sexVal })
  }

  function handleActivityPick(levelVal) {
    setFieldErrors(prev => ({ ...prev, activity_level: '' }))
    applyPatch({ activity_level: levelVal })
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
    const hasName = Boolean(String(draft.name || '').trim())
    const validation = validateNutritionFields({
      birth_year: draft.birth_year === '' ? null : Number(draft.birth_year),
      sex: draft.sex,
      activity_level: draft.activity_level || DEFAULT_ACTIVITY_LEVEL,
    })

    setNameError(hasName ? '' : 'Vui lòng nhập tên gọi của thành viên.')
    setFieldErrors(validation.errors)

    if (!hasName || !validation.valid) {
      toast('Vui lòng hoàn thiện đầy đủ Tên, Năm sinh và Giới tính để lưu hồ sơ')
      return
    }

    const clean = buildCleanMember(draft)
    if (isNew) {
      onCreate(clean)
      return
    }
    if (member?.id) {
      onUpdate(member.id, clean)
      toast(`Đã lưu đầy đủ thông tin dinh dưỡng cho ${clean.name}`)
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

  const previewAge = computeAgeFromBirthYear(draft.birth_year)
  const displayAge = previewAge !== null ? previewAge : (typeof draft.age === 'number' ? draft.age : null)
  const activeSpiceVal = draft.spiceLevel === 4 ? 3 : draft.spiceLevel
  const effectivePresetId = inferAvatarPresetId(draft)
  const isCurrentSelf = isSelfProfile(draft, userFullName)
  const showIncompleteAlert = !isNew && isProfileMissingNutrition(buildCleanMember(draft))
  const missingLabels = showIncompleteAlert ? getMissingNutritionLabels(buildCleanMember(draft)) : []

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
            {isNew && (
              <span className="oft-editor-kicker">
                {defaultRole === 'ban-than' ? 'TẠO HỒ SƠ CỦA BẠN' : 'THÊM THÀNH VIÊN MỚI'}
              </span>
            )}
            <div className="oft-editor-title-row">
              <h3 className="oft-editor-title">
                {isNew ? (draft.name.trim() || 'Thành viên mới') : draft.name}
              </h3>
              {isCurrentSelf && <span className="oft-self-badge">Bản thân</span>}
            </div>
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

      {/* Cảnh báo nổi bật cho hồ sơ cũ chưa có Năm sinh hoặc Giới tính */}
      {showIncompleteAlert && (
        <div className="oft-nutrition-alert" role="alert">
          <AlertTriangle size={16} strokeWidth={2.2} aria-hidden="true" />
          <div>
            <strong>Chưa đủ thông tin để tính dinh dưỡng</strong>
            <span>
              Hồ sơ này đang thiếu <strong>{missingLabels.join(' và ')}</strong>. Hãy bổ sung bên dưới rồi bấm{' '}
              <em>Lưu thay đổi</em> để DailyMeal tính chuẩn năng lượng (kcal).
            </span>
          </div>
        </div>
      )}

      {/* Nhóm 1: Thông tin cơ bản & 3 trường dinh dưỡng bắt buộc (Issue #56) */}
      <div className="oft-field-block">
        <div className="oft-field-row oft-field-row--nutrition">
          <div className="oft-field oft-field-grow">
            <label htmlFor="oft-member-name">Tên gọi trong nhà *</label>
            <input
              id="oft-member-name"
              type="text"
              value={draft.name}
              onChange={e => applyPatch({ name: e.target.value })}
              placeholder="Ví dụ: Bản thân, Mẹ, Bé Bi, Ông nội..."
            />
            {nameError && <small className="oft-error">{nameError}</small>}
          </div>

          <div className="oft-field oft-field-birthyear">
            <label htmlFor="oft-member-birth-year">Năm sinh *</label>
            <div className="oft-birthyear-wrap">
              <input
                id="oft-member-birth-year"
                type="number"
                inputMode="numeric"
                min={MIN_BIRTH_YEAR}
                max={currentYear}
                value={draft.birth_year}
                onChange={e => handleBirthYearChange(e.target.value)}
                placeholder="VD: 1995"
                className={fieldErrors.birth_year ? 'is-invalid' : ''}
              />
              {displayAge !== null && (
                <span className="oft-age-preview" title="Tuổi tính theo năm sinh">
                  {displayAge} tuổi · {ageGroup(displayAge)}
                </span>
              )}
            </div>
            {fieldErrors.birth_year && <small className="oft-error">{fieldErrors.birth_year}</small>}
          </div>
        </div>

        {/* Giới tính bắt buộc (MALE / FEMALE) */}
        <div className="oft-field">
          <span className="oft-label-ico">
            <User size={14} strokeWidth={2} aria-hidden="true" />
            <span>Giới tính *</span>
          </span>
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
                  onClick={() => handleSexPick(opt.value)}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
          {fieldErrors.sex && <small className="oft-error">{fieldErrors.sex}</small>}
        </div>

        {/* Mức độ vận động (LIGHT / MODERATE / HEAVY, mặc định LIGHT) */}
        <div className="oft-field">
          <span className="oft-label-ico">
            <Activity size={14} strokeWidth={2} aria-hidden="true" />
            <span>Mức độ vận động</span>
          </span>
          <div className="oft-activity-grid" role="radiogroup" aria-label="Mức độ vận động">
            {ACTIVITY_LEVEL_OPTIONS.map(opt => {
              const isActive = (draft.activity_level || DEFAULT_ACTIVITY_LEVEL) === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  className={`oft-activity-card${isActive ? ' is-active' : ''}`}
                  onClick={() => handleActivityPick(opt.value)}
                >
                  <strong>{opt.label}</strong>
                  <span>{opt.desc}</span>
                </button>
              )
            })}
          </div>
          {fieldErrors.activity_level && <small className="oft-error">{fieldErrors.activity_level}</small>}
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
