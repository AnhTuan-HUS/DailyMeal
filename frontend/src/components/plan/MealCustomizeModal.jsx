/**
 * @file components/plan/MealCustomizeModal.jsx
 * @description Hộp thoại "Tùy chỉnh mâm cơm gợi ý" (dùng chung cho nút "Gợi ý nhanh cho hôm nay"
 * và nút "Gợi ý thực đơn tuần"). Chỉ giữ các tiêu chí có dữ liệu thực tế 100% trong PostgreSQL:
 * Số người ăn, Cơ cấu mâm cơm Trưa & Tối (Bữa sáng mặc định 1 món nhẹ), Thời gian nấu tối đa,
 * Nguyên liệu ưu tiên & Nguyên liệu cần tránh (đã bỏ Ngân sách, Khẩu vị, Mức cay, Đãi tiệc).
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  Clock,
  Minus,
  Plus,
  Search,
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

// Bộ nhớ đệm toàn bộ danh mục nguyên liệu thật từ PostgreSQL (481+ nguyên liệu) để tìm kiếm tức thì
let cachedAllIngredients = null
let pendingIngredientsPromise = null

/** Chuẩn hóa chuỗi tiếng Việt về chữ thường không dấu để lọc nguyên liệu chính xác cả khi gõ không dấu. */
function normalizeViText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
}

/** Tách chuỗi thành mảng các từ độc lập (hỗ trợ đầy đủ chữ cái có dấu tiếng Việt). */
function tokenizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/**
 * Tải trọn bộ danh mục nguyên liệu thật trong PostgreSQL qua `/api/v1/ingredients` (duyệt hết các trang).
 *
 * @returns {Promise<Array<{ name: string, lower: string, norm: string, words: string[], normWords: string[] }>>}
 */
async function loadAllDatabaseIngredients() {
  if (Array.isArray(cachedAllIngredients) && cachedAllIngredients.length > 0) {
    return cachedAllIngredients
  }
  if (pendingIngredientsPromise) return pendingIngredientsPromise

  pendingIngredientsPromise = (async () => {
    try {
      const firstPage = await ingredientsApi.list({ page: 1, limit: 100 })
      const totalPages = Math.max(1, Number(firstPage?.meta?.total_pages) || 1)
      const collected = Array.isArray(firstPage?.items) ? [...firstPage.items] : []

      if (totalPages > 1) {
        const restPages = await Promise.allSettled(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            ingredientsApi.list({ page: i + 2, limit: 100 })
          )
        )
        restPages.forEach(res => {
          if (res.status === 'fulfilled' && Array.isArray(res.value?.items)) {
            collected.push(...res.value.items)
          }
        })
      }

      const seen = new Set()
      const entries = []
      collected.forEach(item => {
        const name = String(item?.ingredient_name || '').trim()
        if (!name) return
        const lower = name.toLowerCase()
        if (seen.has(lower)) return
        seen.add(lower)
        const norm = normalizeViText(name)
        entries.push({
          name,
          lower,
          norm,
          words: tokenizeWords(lower),
          normWords: tokenizeWords(norm),
        })
      })

      if (entries.length > 0) {
        cachedAllIngredients = entries
      }
      return entries
    } catch {
      return []
    } finally {
      pendingIngredientsPromise = null
    }
  })()

  return pendingIngredientsPromise
}

/**
 * Lọc nguyên liệu theo từng từ độc lập (whole-word matching):
 * - Nếu người dùng gõ có dấu (VD: "bò", "cá", "gà") -> giữ nguyên dấu khi đối chiếu để "bò" chỉ ra các món bò,
 *   không bị dính "Bỏng ngô", "Bột mì" hay "Bơ".
 * - Nếu người dùng gõ không dấu (VD: "thit bo") -> so khớp nguyên từ không dấu.
 * - Chỉ chuyển sang khớp tiền tố từ cuối khi chưa có kết quả khớp nguyên từ (lúc đang gõ dở như "trứn", "thịt b").
 */
function filterDatabaseIngredients(catalog, query, selectedList, maxItems = 12) {
  const raw = String(query || '').trim()
  if (!raw) return []

  const rawLower = raw.toLowerCase()
  const normQuery = normalizeViText(raw)
  const hasAccents = rawLower !== normQuery
  const queryTokens = tokenizeWords(hasAccents ? rawLower : normQuery)
  if (queryTokens.length === 0) return []

  const phraseNeedle = queryTokens.join(' ')
  const selectedSet = new Set((selectedList || []).map(x => String(x || '').trim().toLowerCase()))

  // Tầng 1: Khớp chính xác nguyên từ cho mọi từ trong từ khóa
  const exactPhraseStarts = []
  const exactWordMatches = []

  // Tầng 2 (dự phòng khi đang gõ dở chưa thành từ hoàn chỉnh): khớp tiền tố ở từ cuối
  const prefixWordMatches = []

  for (const item of catalog) {
    if (selectedSet.has(item.lower)) continue
    const targetWords = hasAccents ? item.words : item.normWords
    const joinedTarget = targetWords.join(' ')

    const allWholeWordsMatch = queryTokens.every(qt => targetWords.includes(qt))
    if (allWholeWordsMatch) {
      if (joinedTarget.startsWith(phraseNeedle)) {
        exactPhraseStarts.push(item.name)
      } else {
        exactWordMatches.push(item.name)
      }
      continue
    }

    // Kiểm tra khớp tiền tố từ cuối (VD: "trứn" -> "trứng", "thịt b" -> "thịt bò")
    const leadTokens = queryTokens.slice(0, -1)
    const lastToken = queryTokens[queryTokens.length - 1]
    const leadsMatch = leadTokens.every(qt => targetWords.includes(qt))
    if (leadsMatch && targetWords.some(w => w.startsWith(lastToken))) {
      prefixWordMatches.push(item.name)
    }
  }

  const wholeWordResults = [...exactPhraseStarts, ...exactWordMatches]
  if (wholeWordResults.length > 0) {
    return wholeWordResults.slice(0, maxItems)
  }
  return prefixWordMatches.slice(0, maxItems)
}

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
  const [prefs, setPrefs] = useState(() => buildDefaultPrefs(defaultPersonCount, defaultAvoidIngredients))

  // State 2 thanh tìm kiếm luôn hiển thị + danh mục 100% nguyên liệu thật từ PostgreSQL
  const [allDbIngredients, setAllDbIngredients] = useState(() => cachedAllIngredients || [])
  const [catalogSettled, setCatalogSettled] = useState(() => Boolean(cachedAllIngredients?.length))
  const [preferredQuery, setPreferredQuery] = useState('')
  const [avoidQuery, setAvoidQuery] = useState('')
  const loadingCatalog = open && !catalogSettled && allDbIngredients.length === 0

  // Nạp đầy đủ toàn bộ nguyên liệu từ Database khi mở hộp thoại
  useEffect(() => {
    if (!open || catalogSettled) return undefined
    let active = true
    loadAllDatabaseIngredients()
      .then(list => {
        if (active && list.length > 0) setAllDbIngredients(list)
      })
      .finally(() => {
        if (active) setCatalogSettled(true)
      })
    return () => {
      active = false
    }
  }, [open, catalogSettled])

  useEffect(() => {
    if (!open) return undefined
    function handleEsc(e) {
      if (e.key === 'Escape' && !submitting) {
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [open, submitting, onClose])

  // Dòng 3: Gợi ý lọc trực tiếp theo từ khóa từ toàn bộ 481+ nguyên liệu trong Database
  const preferredSuggestions = useMemo(
    () => filterDatabaseIngredients(allDbIngredients, preferredQuery, prefs.preferredIngredients, 12),
    [allDbIngredients, preferredQuery, prefs.preferredIngredients]
  )

  const avoidSuggestions = useMemo(
    () => filterDatabaseIngredients(allDbIngredients, avoidQuery, prefs.avoidIngredients, 12),
    [allDbIngredients, avoidQuery, prefs.avoidIngredients]
  )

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
    if (field === 'preferred') setPreferredQuery('')
    else setAvoidQuery('')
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
    setPreferredQuery('')
    setAvoidQuery('')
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

          {/* 4. Nguyên liệu ưu tiên & Cần tránh — mỗi mục gồm 3 dòng: Tìm kiếm luôn hiện -> Đã chọn -> Gợi ý khi nhập */}
          <section className="mcm-section mcm-section--last">
            <h3 className="mcm-label">Nguyên liệu ưu tiên &amp; Cần tránh:</h3>

            {/* Mục 1: Nguyên liệu muốn ăn (Ưu tiên gợi ý) */}
            <div className="mcm-ing-group">
              <span className="mcm-sub-label">
                {isWeekMode
                  ? 'Nguyên liệu muốn ăn tuần này (Ưu tiên gợi ý):'
                  : 'Nguyên liệu muốn ăn hôm nay (Ưu tiên gợi ý):'}
              </span>

              {/* Dòng 1: Thanh tìm kiếm luôn hiện (không có nút Thêm / dấu ×) */}
              <div className="mcm-search-bar">
                <Search size={14} strokeWidth={2} className="mcm-search-ico" aria-hidden="true" />
                <input
                  type="text"
                  value={preferredQuery}
                  onChange={e => setPreferredQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      if (preferredSuggestions.length > 0) {
                        commitIngredient('preferred', preferredSuggestions[0])
                      } else if (preferredQuery.trim()) {
                        commitIngredient('preferred', preferredQuery)
                      }
                    }
                  }}
                  placeholder="Tìm nguyên liệu muốn ăn (VD: thịt lợn, cá quả, rau muống)..."
                  aria-label="Tìm nguyên liệu muốn ăn"
                />
              </div>

              {/* Dòng 2: Danh sách các nguyên liệu đã chọn */}
              {prefs.preferredIngredients.length > 0 && (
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
                </div>
              )}

              {/* Dòng 3: Gợi ý từ toàn bộ danh mục nguyên liệu DB khi người dùng nhập từ khóa */}
              {preferredQuery.trim() && (
                <div className="mcm-suggest-strip">
                  {loadingCatalog && allDbIngredients.length === 0 ? (
                    <span className="mcm-suggest-empty">Đang tải danh mục nguyên liệu...</span>
                  ) : preferredSuggestions.length > 0 ? (
                    preferredSuggestions.map(name => (
                      <button
                        key={name}
                        type="button"
                        className="mcm-suggest-pill"
                        onClick={() => commitIngredient('preferred', name)}
                      >
                        + {name}
                      </button>
                    ))
                  ) : (
                    <span className="mcm-suggest-empty">
                      Không tìm thấy nguyên liệu khớp &ldquo;{preferredQuery.trim()}&rdquo; trong danh mục.
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Mục 2: Nguyên liệu không muốn ăn (Tránh gợi ý) */}
            <div className="mcm-ing-group">
              <span className="mcm-sub-label">
                {isWeekMode
                  ? 'Nguyên liệu không muốn ăn tuần này (Tránh gợi ý):'
                  : 'Nguyên liệu không muốn ăn hôm nay (Tránh gợi ý):'}
              </span>

              {/* Dòng 1: Thanh tìm kiếm luôn hiện (không có nút Thêm / dấu ×) */}
              <div className="mcm-search-bar">
                <Search size={14} strokeWidth={2} className="mcm-search-ico" aria-hidden="true" />
                <input
                  type="text"
                  value={avoidQuery}
                  onChange={e => setAvoidQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      if (avoidSuggestions.length > 0) {
                        commitIngredient('avoid', avoidSuggestions[0])
                      } else if (avoidQuery.trim()) {
                        commitIngredient('avoid', avoidQuery)
                      }
                    }
                  }}
                  placeholder="Tìm nguyên liệu cần tránh (VD: tôm, lạc, trứng gà)..."
                  aria-label="Tìm nguyên liệu cần tránh"
                />
              </div>

              {/* Dòng 2: Danh sách các nguyên liệu cần tránh đã chọn */}
              {prefs.avoidIngredients.length > 0 && (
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
                </div>
              )}

              {/* Dòng 3: Gợi ý từ toàn bộ danh mục nguyên liệu DB khi người dùng nhập từ khóa */}
              {avoidQuery.trim() && (
                <div className="mcm-suggest-strip">
                  {loadingCatalog && allDbIngredients.length === 0 ? (
                    <span className="mcm-suggest-empty">Đang tải danh mục nguyên liệu...</span>
                  ) : avoidSuggestions.length > 0 ? (
                    avoidSuggestions.map(name => (
                      <button
                        key={name}
                        type="button"
                        className="mcm-suggest-pill is-avoid-suggest"
                        onClick={() => commitIngredient('avoid', name)}
                      >
                        + {name}
                      </button>
                    ))
                  ) : (
                    <span className="mcm-suggest-empty">
                      Không tìm thấy nguyên liệu khớp &ldquo;{avoidQuery.trim()}&rdquo; trong danh mục.
                    </span>
                  )}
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
