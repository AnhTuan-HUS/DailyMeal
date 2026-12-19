import { useState } from 'react'
import { AlertTriangle, Check, Flame, Heart, Trash2, X } from 'lucide-react'
import { memberRoles } from '@/data/dishes'
import { useToast } from '@/context/ToastContext'
import { ageGroup, SPICE_LEVELS, spiceLabel } from '@/utils/family'
import TagInput from './TagInput'

const LIKE_SUGGESTIONS = ['Thịt', 'Cá', 'Rau xanh', 'Trứng', 'Canh thanh mát', 'Súp', 'Trái cây', 'Đậu phụ']
const ALLERGY_SUGGESTIONS = ['Hải sản có vỏ', 'Đậu phộng', 'Sữa', 'Trứng', 'Gluten']
const CANNOT_EAT_SUGGESTIONS = ['Thịt bò', 'Nội tạng', 'Đồ sống', 'Mắm tôm']
const DISLIKE_SUGGESTIONS = ['Hành sống', 'Mướp đắng', 'Rau mùi', 'Cà tím', 'Ớt']

function createEmptyDraft() {
  return {
    role: 'khac',
    name: '',
    age: 30,
    isChild: false,
    isElderly: false,
    spiceLevel: 2,
    likes: [],
    allergies: [],
    cannotEat: [],
    dislikes: [],
  }
}

export default function MemberProfileEditor({
  member,
  isNew = false,
  syncStatus = 'local',
  onUpdate,
  onCreate,
  onCancelNew,
  onDelete,
}) {
  const { toast } = useToast()
  const [prevKey, setPrevKey] = useState(isNew ? 'new' : member?.id)
  const [draft, setDraft] = useState(() => (isNew ? createEmptyDraft() : { ...createEmptyDraft(), ...member }))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [nameError, setNameError] = useState('')

  const currentKey = isNew ? 'new' : member?.id
  if (currentKey !== prevKey) {
    setPrevKey(currentKey)
    setDraft(isNew ? createEmptyDraft() : { ...createEmptyDraft(), ...member })
    setConfirmDelete(false)
    setNameError('')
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

  function handleAgeChange(rawAge) {
    const num = Math.max(0, Math.min(120, Number(rawAge) || 0))
    applyPatch({
      age: num,
      isChild: num < 12,
      isElderly: num >= 60,
    })
  }

  function handleRolePick(roleObj) {
    const shouldAutoFillName = isNew && !draft.name.trim()
    applyPatch({
      role: roleObj.id,
      ...(shouldAutoFillName ? { name: roleObj.label } : {}),
    })
  }

  function handleAgeGroupPick(group) {
    if (group === 'child') {
      applyPatch({
        isChild: true,
        isElderly: false,
        age: draft.age < 12 ? draft.age : 8,
      })
    } else if (group === 'elderly') {
      applyPatch({
        isChild: false,
        isElderly: true,
        age: draft.age >= 60 ? draft.age : 65,
      })
    } else {
      applyPatch({
        isChild: false,
        isElderly: false,
        age: draft.age >= 12 && draft.age < 60 ? draft.age : 32,
      })
    }
  }

  function handleExplicitSave(e) {
    e.preventDefault()
    if (!draft.name.trim()) {
      setNameError('Vui lòng nhập tên gọi của thành viên.')
      return
    }
    setNameError('')
    const clean = { ...draft, name: draft.name.trim() }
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
  const syncLabel =
    syncStatus === 'synced'
      ? 'Đã đồng bộ tài khoản'
      : syncStatus === 'syncing'
        ? 'Đang đồng bộ…'
        : 'Lưu cục bộ'

  const activeSpiceVal = draft.spiceLevel === 4 ? 3 : draft.spiceLevel

  return (
    <form className="oft-editor" onSubmit={handleExplicitSave}>
      {/* Hàng đầu gọn: Tiêu đề + Lưu thay đổi / Xóa thành viên ở góc phải */}
      <div className="oft-editor-head">
        <div>
          <span className="oft-editor-kicker">
            {isNew ? 'THÊM THÀNH VIÊN MỚI' : `${ageGroup(draft.age).toUpperCase()} • ${syncLabel.toUpperCase()}`}
          </span>
          <h3 className="oft-editor-title">
            {isNew ? (draft.name.trim() || 'Thành viên mới') : draft.name}
          </h3>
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

      {/* Nhóm 1: Thông tin cơ bản gọn */}
      <div className="oft-field-block">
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

          <div className="oft-field oft-field-age">
            <label htmlFor="oft-member-age">Tuổi</label>
            <input
              id="oft-member-age"
              type="number"
              min={0}
              max={120}
              value={draft.age}
              onChange={e => handleAgeChange(e.target.value)}
            />
          </div>
        </div>

        <div className="oft-field-split">
          <div className="oft-field">
            <span className="oft-label">Vai trò</span>
            <div className="oft-pill-group">
              {memberRoles.map(r => (
                <button
                  key={r.id}
                  type="button"
                  className={`oft-pill${draft.role === r.id ? ' is-active' : ''}`}
                  onClick={() => handleRolePick(r)}
                >
                  {r.label}
                </button>
              ))}
            </div>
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
      </div>

      {/* Nhóm 2: Thanh chọn Mức độ ăn cay 5 mức gọn trên 1 hàng mảnh */}
      <div className="oft-spice-inline">
        <div className="oft-spice-meta">
          <span className="oft-label-ico">
            <Flame size={14} strokeWidth={1.9} />
            <span>Mức độ ăn cay:</span>
          </span>
          <strong className="oft-spice-value">{spiceLabel(draft.spiceLevel)}</strong>
        </div>

        <div className="oft-spice-bar" role="radiogroup" aria-label="Mức độ ăn cay">
          {SPICE_LEVELS.map(item => (
            <button
              key={item.level}
              type="button"
              role="radio"
              aria-checked={activeSpiceVal === item.level}
              className={`oft-spice-seg${activeSpiceVal === item.level ? ' is-active' : ''}`}
              onClick={() => applyPatch({ spiceLevel: item.level })}
            >
              {item.label}
            </button>
          ))}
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
