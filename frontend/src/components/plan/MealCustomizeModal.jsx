/**
 * @file components/plan/MealCustomizeModal.jsx
 * @description Hộp thoại "Tùy chỉnh mâm cơm gợi ý" (dùng chung cho nút "Gợi ý nhanh cho hôm nay"
 * và nút "Gợi ý thực đơn tuần"). Chỉ giữ các tiêu chí có dữ liệu thực tế 100% trong PostgreSQL:
 * Số người ăn, Cơ cấu mâm cơm Trưa & Tối (Bữa sáng mặc định 1 món nhẹ), Thời gian nấu tối đa,
 * Nguyên liệu ưu tiên & Nguyên liệu cần tránh (đã bỏ Ngân sách, Khẩu vị, Mức cay, Đãi tiệc).
 */
import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Clock,
  Minus,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { ingredientsApi } from '@/services'

/** 3 cơ cấu mâm cơm thực tế cho Bữa trưa & Bữa tối dựa trên bảng `dish_type` và `cooking_time`. */
const MEAL_STRUCTURE_OPTIONS = [
  {
    id: 'standard',
    label: 'Mâm cơm chuẩn Việt',
    desc: 'Món chính · Món canh · Món phụ',
  },
  {
    id: 'two_dish',
    label: 'Mâm cơm 2 món',
    desc: 'Món chính · Món canh',
  },
  {
    id: 'quick',
    label: 'Mâm cơm ăn nhanh',
    desc: 'Tổng 2 món ≤ 30 phút',
  },
]

const COOK_TIME_OPTIONS = [
  { value: 20, label: 'Dưới 20 phút' },
  { value: 45, label: '30 – 45 phút' },
  { value: 60, label: '45 – 60 phút' },
  { value: 0, label: 'Không giới hạn' },
]

const QUICK_PREFERRED_SUGGESTIONS = ['Thịt ba chỉ', 'Cá lóc', 'Rau muống', 'Sườn non', 'Trứng gà', 'Đậu hũ']

/** Tạo cấu hình mặc định cho bảng tùy chỉnh mâm cơm (số người mặc định là 1). */
function buildDefaultPrefs(personCount, defaultAvoid = []) {
  const safeCount = Math.max(1, Math.min(20, Number(personCount) || 1))
  return {
    personCount: safeCount,
    structure: 'standard',
    maxCookTime: 45,
    preferredIngredients: [],
    avoidIngredients: Array.isArray(defaultAvoid) ? defaultAvoid.filter(Boolean) : [],
  }
}

/**
 * Hộp thoại Tùy chỉnh mâm cơm / thực đơn tuần gợi ý.
 *
 * @param {object} props
 * @param {boolean} props.open - Trạng thái mở/đóng modal.
 * @param {'day'|'week'} props.mode - Gợi ý cho 1 ngày (`day`) hay cả tuần (`week`).
 * @param {string} [props.dayLabel] - Nhãn ngày đang chọn (VD: `hôm nay`, `Thứ Sáu`).
 * @param {number} [props.defaultPersonCount] - Số người ăn mặc định từ hồ sơ gia đình.
 * @param {string[]} [props.defaultAvoidIngredients] - Danh sách nguyên liệu dị ứng/cần tránh mặc định.
 * @param {boolean} [props.submitting] - Trạng thái đang gọi API tạo thực đơn.
 * @param {() => void} props.onClose - Callback đóng hộp thoại.
 * @param {(prefs: object) => void} props.onSubmit - Callback xác nhận tạo mâm cơm / thực đơn tuần.
 */
export default function MealCustomizeModal({
  open,
  mode = 'day',
  defaultPersonCount = 1,
  defaultAvoidIngredients = [],
  submitting = false,
  onClose,
  onSubmit,
}) {
  const openSyncKey = open
    ? `open:${defaultPersonCount}:${(defaultAvoidIngredients || []).join('|')}`
    : 'closed'
  const [prevOpenSyncKey, setPrevOpenSyncKey] = useState(openSyncKey)
  const [prefs, setPrefs] = useState(() => buildDefaultPrefs(defaultPersonCount, defaultAvoidIngredients))

  // State ô thêm nguyên liệu ưu tiên / cần tránh (kèm gợi ý trực tiếp từ `/api/v1/ingredients`)
  const [addingField, setAddingField] = useState(null) // 'preferred' | 'avoid' | null
  const [ingQuery, setIngQuery] = useState('')
  const [rawIngSuggestions, setRawIngSuggestions] = useState([])
  const inputRef = useRef(null)

  if (openSyncKey !== prevOpenSyncKey) {
    setPrevOpenSyncKey(openSyncKey)
    if (open) {
      setPrefs(prev => ({
        ...prev,
        personCount: Math.max(1, Math.min(20, Number(defaultPersonCount) || prev.personCount || 1)),
        avoidIngredients:
          prev.avoidIngredients.length > 0
            ? prev.avoidIngredients
            : Array.isArray(defaultAvoidIngredients)
              ? defaultAvoidIngredients.filter(Boolean)
              : [],
      }))
      setAddingField(null)
      setIngQuery('')
      setRawIngSuggestions([])
    }
  }

  useEffect(() => {
    if (!open) return undefined
    function handleEsc(e) {
      if (e.key === 'Escape') {
        if (addingField) {
          setAddingField(null)
          setIngQuery('')
        } else if (!submitting) {
          onClose?.()
        }
      }
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [open, addingField, submitting, onClose])

  useEffect(() => {
    if (addingField) {
      const t = setTimeout(() => inputRef.current?.focus(), 30)
      return () => clearTimeout(t)
    }
    return undefined
  }, [addingField])

  const ingSuggestions = addingField && ingQuery.trim().length >= 1 ? rawIngSuggestions : []

  useEffect(() => {
    const kw = ingQuery.trim()
    if (!addingField || kw.length < 1) {
      return undefined
    }
    let active = true
    const timer = setTimeout(() => {
      ingredientsApi
        .list({ q: kw, limit: 6 })
        .then(({ items }) => {
          if (!active) return
          const names = (items || []).map(it => it?.ingredient_name).filter(Boolean)
          setRawIngSuggestions(names)
        })
        .catch(() => {
          if (active) setRawIngSuggestions([])
        })
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [addingField, ingQuery])

  if (!open) return null

  const isWeekMode = mode === 'week'

  function commitIngredient(field, rawName) {
    const clean = String(rawName || '').trim()
    if (!clean) return
    const key = clean.toLowerCase()
    setPrefs(prev => {
      const targetKey = field === 'preferred' ? 'preferredIngredients' : 'avoidIngredients'
      const otherKey = field === 'preferred' ? 'avoidIngredients' : 'preferredIngredients'
      const exists = prev[targetKey].some(x => x.toLowerCase() === key)
      return {
        ...prev,
        [targetKey]: exists ? prev[targetKey] : [...prev[targetKey], clean],
        [otherKey]: prev[otherKey].filter(x => x.toLowerCase() !== key),
      }
    })
    setIngQuery('')
    setIngSuggestions([])
  }

  function removeIngredient(field, targetName) {
    const key = targetName.toLowerCase()
    setPrefs(prev => {
      const targetKey = field === 'preferred' ? 'preferredIngredients' : 'avoidIngredients'
      return {
        ...prev,
        [targetKey]: prev[targetKey].filter(x => x.toLowerCase() !== key),
      }
    })
  }

  function handleResetDefaults() {
    setPrefs(buildDefaultPrefs(defaultPersonCount, defaultAvoidIngredients))
    setAddingField(null)
    setIngQuery('')
  }

  function handleConfirm() {
    if (submitting) return
    onSubmit?.({
      ...prefs,
      maxCookTime: prefs.structure === 'quick' ? 30 : prefs.maxCookTime,
    })
  }

  const isQuickStructure = prefs.structure === 'quick'

  return (
    <div
      className="mcm-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget && !submitting) onClose?.()
      }}
    >
      <div
        className="mcm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mcm-dialog-title"
      >
        {/* Tiêu đề modal */}
        <header className="mcm-head">
          <div className="mcm-head-copy">
            <div className="mcm-title-row">
              <SlidersHorizontal size={20} strokeWidth={2.1} className="mcm-title-ico" aria-hidden="true" />
              <h2 id="mcm-dialog-title">
                {isWeekMode ? 'Tùy chỉnh thực đơn tuần gợi ý' : 'Tùy chỉnh mâm cơm gợi ý'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            className="mcm-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại tùy chỉnh"
          >
            <X size={19} strokeWidth={2} />
          </button>
        </header>

        {/* Nội dung các tiêu chí có dữ liệu thực tế trong PostgreSQL */}
        <div className="mcm-body">
          {/* 1. Số người ăn & Khẩu phần */}
          <section className="mcm-section">
            <h3 className="mcm-label">Số người ăn &amp; Khẩu phần:</h3>
            <div className="mcm-servings-row">
              <span className="mcm-servings-tag">
                <Users size={16} strokeWidth={2} aria-hidden="true" />
                <span>Số người ăn:</span>
              </span>

              <div className="mcm-stepper" role="group" aria-label="Điều chỉnh số người ăn">
                <button
                  type="button"
                  className="mcm-step-btn"
                  disabled={prefs.personCount <= 1}
                  onClick={() => setPrefs(p => ({ ...p, personCount: Math.max(1, p.personCount - 1) }))}
                  aria-label="Giảm 1 người"
                >
                  <Minus size={14} strokeWidth={2.2} />
                </button>
                <span className="mcm-step-val">{prefs.personCount} người</span>
                <button
                  type="button"
                  className="mcm-step-btn"
                  disabled={prefs.personCount >= 20}
                  onClick={() => setPrefs(p => ({ ...p, personCount: Math.min(20, p.personCount + 1) }))}
                  aria-label="Tăng 1 người"
                >
                  <Plus size={14} strokeWidth={2.2} />
                </button>
              </div>
            </div>
          </section>

          {/* 2. Cơ cấu mâm cơm (chọn bằng trạng thái nền/viền xanh, không hiện dấu tích) */}
          <section className="mcm-section">
            <h3 className="mcm-label">Cơ cấu mâm cơm:</h3>
            <div className="mcm-structure-grid mcm-structure-grid--three" role="radiogroup" aria-label="Cơ cấu mâm cơm">
              {MEAL_STRUCTURE_OPTIONS.map(opt => {
                const active = prefs.structure === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`mcm-structure-opt mcm-structure-opt--card${active ? ' is-active' : ''}`}
                    onClick={() => setPrefs(p => ({ ...p, structure: opt.id }))}
                  >
                    <span className="mcm-structure-title">
                      <span>{opt.label}</span>
                    </span>
                    <small className="mcm-structure-desc">{opt.desc}</small>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 3. Thời gian nấu tối đa cho mỗi món (tự khóa khi chọn Mâm cơm ăn nhanh để tránh xung đột ≤ 25p) */}
          <section className={`mcm-section${isQuickStructure ? ' is-disabled' : ''}`}>
            <div className="mcm-label-row">
              <h3 className="mcm-label">
                <Clock size={14} strokeWidth={2} style={{ verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
                Thời gian nấu tối đa mỗi món:
              </h3>
              {isQuickStructure && (
                <span className="mcm-locked-note">Đã cố định tổng 2 món ≤ 30 phút theo Mâm cơm ăn nhanh</span>
              )}
            </div>
            <div
              className="mcm-time-pills"
              role="radiogroup"
              aria-label="Thời gian nấu tối đa"
              aria-disabled={isQuickStructure}
            >
              {COOK_TIME_OPTIONS.map(opt => {
                const active = !isQuickStructure && prefs.maxCookTime === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isQuickStructure}
                    className={`mcm-time-pill${active ? ' is-active' : ''}`}
                    onClick={() => {
                      if (!isQuickStructure) setPrefs(p => ({ ...p, maxCookTime: opt.value }))
                    }}
                  >
                    {active && <Check size={13} strokeWidth={2.5} aria-hidden="true" />}
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 4. Nguyên liệu ưu tiên & Cần tránh */}
          <section className="mcm-section mcm-section--last">
            <h3 className="mcm-label">Nguyên liệu ưu tiên &amp; Cần tránh:</h3>

            <div className="mcm-ing-group">
              <span className="mcm-sub-label">
                {isWeekMode
                  ? 'Nguyên liệu muốn ăn tuần này (Ưu tiên gợi ý):'
                  : 'Nguyên liệu muốn ăn hôm nay (Ưu tiên gợi ý):'}
              </span>
              <div className="mcm-chip-row">
                {prefs.preferredIngredients.map(name => (
                  <button
                    key={name}
                    type="button"
                    className="mcm-chip is-prefer"
                    onClick={() => removeIngredient('preferred', name)}
                    title="Bấm để bỏ nguyên liệu ưu tiên này"
                  >
                    <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                    <span>{name}</span>
                  </button>
                ))}

                {addingField === 'preferred' ? (
                  <div className="mcm-inline-add">
                    <input
                      ref={inputRef}
                      type="text"
                      value={ingQuery}
                      onChange={e => setIngQuery(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          commitIngredient('preferred', ingQuery)
                        }
                      }}
                      placeholder="Nhập tên nguyên liệu..."
                      aria-label="Thêm nguyên liệu ưu tiên"
                    />
                    <button
                      type="button"
                      className="mcm-inline-ok"
                      onClick={() => commitIngredient('preferred', ingQuery)}
                    >
                      Thêm
                    </button>
                    <button
                      type="button"
                      className="mcm-inline-cancel"
                      onClick={() => {
                        setAddingField(null)
                        setIngQuery('')
                      }}
                      aria-label="Hủy thêm"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="mcm-chip-add"
                    onClick={() => {
                      setAddingField('preferred')
                      setIngQuery('')
                    }}
                  >
                    <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>Thêm nguyên liệu</span>
                  </button>
                )}
              </div>

              {addingField === 'preferred' && (ingSuggestions.length > 0 || !ingQuery.trim()) && (
                <div className="mcm-suggest-strip">
                  {(ingSuggestions.length > 0 ? ingSuggestions : QUICK_PREFERRED_SUGGESTIONS)
                    .filter(s => !prefs.preferredIngredients.some(p => p.toLowerCase() === s.toLowerCase()))
                    .slice(0, 6)
                    .map(s => (
                      <button
                        key={s}
                        type="button"
                        className="mcm-suggest-pill"
                        onClick={() => commitIngredient('preferred', s)}
                      >
                        + {s}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="mcm-ing-group">
              <span className="mcm-sub-label">
                {isWeekMode
                  ? 'Nguyên liệu không muốn ăn tuần này (Tránh gợi ý):'
                  : 'Nguyên liệu không muốn ăn hôm nay (Tránh gợi ý):'}
              </span>
              <div className="mcm-chip-row">
                {prefs.avoidIngredients.map(name => (
                  <button
                    key={name}
                    type="button"
                    className="mcm-chip is-avoid"
                    onClick={() => removeIngredient('avoid', name)}
                    title="Bấm để gỡ khỏi danh sách cần tránh"
                  >
                    <X size={13} strokeWidth={2.4} aria-hidden="true" />
                    <span>{name}</span>
                  </button>
                ))}

                {addingField === 'avoid' ? (
                  <div className="mcm-inline-add">
                    <input
                      ref={inputRef}
                      type="text"
                      value={ingQuery}
                      onChange={e => setIngQuery(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          commitIngredient('avoid', ingQuery)
                        }
                      }}
                      placeholder="Nhập nguyên liệu cần tránh..."
                      aria-label="Thêm nguyên liệu cần tránh"
                    />
                    <button
                      type="button"
                      className="mcm-inline-ok"
                      onClick={() => commitIngredient('avoid', ingQuery)}
                    >
                      Thêm
                    </button>
                    <button
                      type="button"
                      className="mcm-inline-cancel"
                      onClick={() => {
                        setAddingField(null)
                        setIngQuery('')
                      }}
                      aria-label="Hủy thêm"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="mcm-chip-add"
                    onClick={() => {
                      setAddingField('avoid')
                      setIngQuery('')
                    }}
                  >
                    <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>Thêm nguyên liệu cần tránh</span>
                  </button>
                )}
              </div>

              {addingField === 'avoid' && ingSuggestions.length > 0 && (
                <div className="mcm-suggest-strip">
                  {ingSuggestions
                    .filter(s => !prefs.avoidIngredients.some(p => p.toLowerCase() === s.toLowerCase()))
                    .slice(0, 6)
                    .map(s => (
                      <button
                        key={s}
                        type="button"
                        className="mcm-suggest-pill"
                        onClick={() => commitIngredient('avoid', s)}
                      >
                        + {s}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Chân hộp thoại */}
        <footer className="mcm-foot">
          <button
            type="button"
            className="mcm-reset-btn"
            onClick={handleResetDefaults}
            disabled={submitting}
          >
            Đặt lại về mặc định
          </button>

          <div className="mcm-foot-actions">
            <button
              type="button"
              className="mcm-btn-cancel"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="button"
              className="mcm-btn-submit"
              disabled={submitting}
              onClick={handleConfirm}
            >
              <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
              <span>
                {submitting
                  ? 'Đang tạo thực đơn…'
                  : isWeekMode
                    ? 'Tạo thực đơn tuần'
                    : 'Tạo mâm cơm mới'}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
