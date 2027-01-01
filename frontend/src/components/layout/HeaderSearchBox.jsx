/**
 * @file components/layout/HeaderSearchBox.jsx
 * @description Thanh tìm kiếm thông minh trên Header lấy cảm hứng từ bố cục YouTube,
 * tinh chỉnh màu sáng xanh lá đồng bộ DailyMeal:
 *   - Thanh nhập dạng viên thuốc luôn hiển thị ở chính giữa Header kèm nút Tìm kiếm (icon kính lúp) gắn liền bên phải.
 *   - Khi bấm vào ô tìm kiếm (chưa nhập chữ): hiển thị tối đa 10 món ăn / từ khóa tìm kiếm gần nhất kèm ảnh món bên phải.
 *   - Khi gõ từ khóa (VD: "bò"): gợi ý tức thì các món khớp trong kho cục bộ + truy vấn Backend `/api/v1/recipes?q=...`
 *     hiển thị tên món kèm ảnh thật trong dự án, hỗ trợ phím mũi tên Lên/Xuống, Enter và Esc.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { History, Search, X } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { recipesApi, stripDishEmoji } from '@/services/recipesApi'

const RECENT_STORAGE_KEY = 'dm_recent_searches_v1'
const MAX_RECENT_ITEMS = 10
const MAX_SUGGESTIONS = 10

/** Chuẩn hóa tiếng Việt không dấu để so khớp tìm kiếm nhanh và chính xác. */
function normalizeVi(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
}

/** Đọc tối đa 10 mục tìm kiếm gần nhất từ `localStorage`. */
function loadRecentSearches() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(item => item && typeof item.query === 'string' && item.query.trim())
      .slice(0, MAX_RECENT_ITEMS)
  } catch {
    return []
  }
}

/** Lưu danh sách tìm kiếm gần nhất xuống `localStorage`. */
function persistRecentSearches(list) {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_RECENT_ITEMS)))
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

/**
 * Tô đậm phần khớp với từ khóa trong tên món ăn (hỗ trợ khớp không dấu tiếng Việt).
 *
 * @param {string} label - Tên món ăn đầy đủ.
 * @param {string} query - Từ khóa người dùng đang nhập.
 * @returns {JSX.Element | string}
 */
function renderHighlightedLabel(label, query) {
  const cleanLabel = String(label || '')
  const normQuery = normalizeVi(query)
  if (!normQuery) return cleanLabel

  // Tìm vị trí khớp không dấu theo từng ký tự gốc
  const normLabel = normalizeVi(cleanLabel)
  const idx = normLabel.indexOf(normQuery)
  if (idx < 0) return cleanLabel

  // Ánh xạ vị trí khớp trên chuỗi không dấu sang chuỗi gốc (độ dài bằng nhau sau khi bỏ dấu từng chữ cái)
  const before = cleanLabel.slice(0, idx)
  const match = cleanLabel.slice(idx, idx + query.trim().length)
  const after = cleanLabel.slice(idx + query.trim().length)
  return (
    <>
      {before}
      <strong className="topbar-sdrop-hl">{match}</strong>
      {after}
    </>
  )
}

/**
 * Thanh tìm kiếm thông minh kèm danh sách 10 món tìm gần nhất & gợi ý món ăn trực tiếp kèm ảnh thật.
 * Hỗ trợ chế độ tìm trực tiếp tại trang Khám phá (`onSearch` + `variant="explore"`)
 * hoặc điều hướng về `/recipes?q=...` qua `onNavigate`.
 *
 * @param {object} props
 * @param {string} [props.activeQuery=''] - Từ khóa tìm kiếm hiện tại.
 * @param {string} [props.activePage='recipes'] - Mã trang hiện tại.
 * @param {(page: string, query?: string) => void} [props.onNavigate] - Hàm điều hướng trang kèm từ khóa.
 * @param {(query: string) => void} [props.onSearch] - Callback cập nhật từ khóa trực tiếp tại trang Khám phá.
 * @param {string} [props.placeholder='Tìm kiếm món ăn, nguyên liệu...'] - Văn bản gợi ý trong ô nhập.
 * @param {'header'|'explore'} [props.variant='header'] - Biến thể giao diện (dạng viên thuốc có nút tròn xanh ở Khám phá).
 * @returns {JSX.Element}
 */
export default function HeaderSearchBox({
  activeQuery = '',
  activePage = 'recipes',
  onNavigate,
  onSearch,
  placeholder = 'Tìm kiếm món ăn, nguyên liệu...',
  variant = 'header',
}) {
  const { catalogDishes = [], registerDishInCache } = useApp()
  const [prevActiveQuery, setPrevActiveQuery] = useState(activeQuery)
  const [searchText, setSearchText] = useState(activeQuery)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [recentList, setRecentList] = useState(() => loadRecentSearches())
  const [remoteState, setRemoteState] = useState({ query: '', items: [] })

  const containerRef = useRef(null)
  const inputRef = useRef(null)

  if (activeQuery !== prevActiveQuery) {
    setPrevActiveQuery(activeQuery)
    setSearchText(activeQuery)
  }

  // Đóng dropdown khi bấm ra ngoài khung tìm kiếm
  useEffect(() => {
    if (!dropdownOpen) return undefined
    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setDropdownOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [dropdownOpen])

  const trimmedQuery = searchText.trim()

  // Lọc tức thì trên kho món cục bộ để hiển thị gợi ý 0ms không bị trễ
  const localSuggestions = useMemo(() => {
    if (!trimmedQuery) return []
    const needle = normalizeVi(trimmedQuery)
    if (!needle) return []

    const scored = []
    for (const dish of catalogDishes) {
      const cleanName = stripDishEmoji(dish.name)
      const normName = normalizeVi(cleanName)
      const inName = normName.indexOf(needle)
      const inIng =
        inName < 0 &&
        Array.isArray(dish.ingredients) &&
        dish.ingredients.some(ing => normalizeVi(ing?.[0] || ing).includes(needle))

      if (inName >= 0 || inIng) {
        scored.push({
          dish,
          cleanName,
          rank: inName === 0 ? 0 : inName > 0 ? 1 : 2,
        })
      }
    }

    scored.sort((a, b) => a.rank - b.rank || a.cleanName.localeCompare(b.cleanName, 'vi'))
    return scored.slice(0, MAX_SUGGESTIONS).map(({ dish, cleanName }) => ({
      id: dish.id,
      name: cleanName,
      img: dish.img || dish.image_url || '',
      time: dish.time,
      kcal: dish.kcal,
      rawDish: dish,
    }))
  }, [trimmedQuery, catalogDishes])

  const remoteSuggestions = useMemo(
    () => (dropdownOpen && trimmedQuery && remoteState.query === trimmedQuery ? remoteState.items : []),
    [dropdownOpen, trimmedQuery, remoteState]
  )
  const loadingRemote = Boolean(dropdownOpen && trimmedQuery && remoteState.query !== trimmedQuery)

  // Gọi Backend `/api/v1/recipes?q=...&limit=10` (debounce 180ms) để lấy đủ món khớp từ toàn bộ DB dự án
  useEffect(() => {
    if (!dropdownOpen || !trimmedQuery) return undefined

    let cancelled = false
    const kw = trimmedQuery
    const timer = setTimeout(async () => {
      try {
        const res = await recipesApi.list({ q: kw, limit: MAX_SUGGESTIONS, page: 1 })
        if (cancelled) return
        const mapped = (res?.items || []).map(dish => ({
          id: dish.id,
          name: stripDishEmoji(dish.name),
          img: dish.img || dish.image_url || '',
          time: dish.time,
          kcal: dish.kcal,
          rawDish: dish,
        }))
        setRemoteState({ query: kw, items: mapped })
      } catch {
        if (!cancelled) setRemoteState({ query: kw, items: [] })
      }
    }, 180)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [dropdownOpen, trimmedQuery])

  // Gộp kết quả cục bộ & Backend (ưu tiên kết quả Backend mới nhất, khử trùng theo ID / tên, tối đa 10 món)
  const mergedSuggestions = useMemo(() => {
    if (!trimmedQuery) return []
    const map = new Map()
    const pushItem = item => {
      if (!item?.name) return
      const key = item.id ? `id:${item.id}` : `name:${normalizeVi(item.name)}`
      if (!map.has(key)) map.set(key, item)
    }
    remoteSuggestions.forEach(pushItem)
    localSuggestions.forEach(pushItem)
    return Array.from(map.values()).slice(0, MAX_SUGGESTIONS)
  }, [trimmedQuery, remoteSuggestions, localSuggestions])

  // Khi lịch sử tìm kiếm rỗng: hiển thị tối đa 6 món phổ biến có sẵn trong dự án làm gợi ý ban đầu
  const fallbackPopular = useMemo(() => {
    return catalogDishes.slice(0, 6).map(dish => ({
      id: dish.id,
      query: stripDishEmoji(dish.name),
      img: dish.img || dish.image_url || '',
      time: dish.time,
      isPopular: true,
      rawDish: dish,
    }))
  }, [catalogDishes])

  /** Ghi nhận một mục tìm kiếm mới lên đầu danh sách (giữ tối đa 10 mục gần nhất). */
  function saveToRecent({ query, recipeId = null, img = '' }) {
    const cleanQ = String(query || '').trim()
    if (!cleanQ) return
    const normQ = normalizeVi(cleanQ)
    setRecentList(prev => {
      const next = [
        { query: cleanQ, recipeId, img, searchedAt: Date.now() },
        ...prev.filter(item => normalizeVi(item.query) !== normQ),
      ].slice(0, MAX_RECENT_ITEMS)
      persistRecentSearches(next)
      return next
    })
  }

  /** Xóa 1 mục khỏi danh sách tìm kiếm gần nhất. */
  function removeRecentItem(e, queryToRemove) {
    e.preventDefault()
    e.stopPropagation()
    const normTarget = normalizeVi(queryToRemove)
    setRecentList(prev => {
      const next = prev.filter(item => normalizeVi(item.query) !== normTarget)
      persistRecentSearches(next)
      return next
    })
  }

  /** Thực thi tìm kiếm bằng callback trực tiếp (nếu có) hoặc điều hướng sang trang Khám phá. */
  function commitSearch(nextQuery) {
    if (typeof onSearch === 'function') {
      onSearch(nextQuery)
    } else if (typeof onNavigate === 'function') {
      onNavigate('recipes', nextQuery)
    }
  }

  /** Xử lý khi người dùng bấm nút Tìm kiếm bên phải hoặc nhấn Enter theo tên đang nhập. */
  function handleFormSubmit(e) {
    e.preventDefault()
    if (dropdownOpen && activeIndex >= 0) {
      const activeItem = displayedItems[activeIndex]
      if (activeItem) {
        handleSelectItem(activeItem)
        return
      }
    }

    const q = searchText.trim()
    if (q) {
      const firstMatchImg = mergedSuggestions[0]?.img || localSuggestions[0]?.img || ''
      saveToRecent({ query: q, recipeId: null, img: firstMatchImg })
    }
    setDropdownOpen(false)
    setActiveIndex(-1)
    commitSearch(q)
  }

  /** Xử lý khi người dùng chọn 1 dòng trong danh sách gần nhất hoặc gợi ý món ăn: luôn lọc ngay tại Khám phá món ăn. */
  function handleSelectItem(item) {
    const label = item.name || item.query || ''
    const recipeId = item.id || item.recipeId || null
    const img = item.img || ''

    if (item.rawDish && registerDishInCache) {
      registerDishInCache(item.rawDish)
    }

    setSearchText(label)
    saveToRecent({ query: label, recipeId, img })
    setDropdownOpen(false)
    setActiveIndex(-1)

    commitSearch(label)
  }

  function handleClearText() {
    setSearchText('')
    setActiveIndex(-1)
    inputRef.current?.focus()
    if (typeof onSearch === 'function') {
      onSearch('')
    } else if (activePage === 'recipes' && activeQuery) {
      onNavigate?.('recipes', '')
    }
  }

  // Danh sách các mục đang hiển thị trong dropdown (để điều hướng phím Lên/Xuống)
  const showingRecent = !trimmedQuery
  const displayedItems = showingRecent
    ? recentList.length > 0
      ? recentList
      : fallbackPopular
    : mergedSuggestions

  function handleInputKeyDown(e) {
    if (e.key === 'Escape') {
      setDropdownOpen(false)
      setActiveIndex(-1)
      inputRef.current?.blur()
      return
    }
    if (!dropdownOpen || displayedItems.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex(prev => (prev + 1) % displayedItems.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex(prev => (prev <= 0 ? displayedItems.length - 1 : prev - 1))
    }
  }

  const isExploreVariant = variant === 'explore'

  return (
    <div
      className={`topbar-search-box${isExploreVariant ? ' topbar-search-box--explore' : ''}`}
      ref={containerRef}
    >
      <form
        className={`topbar-inline-search${isExploreVariant ? ' topbar-inline-search--explore' : ''}${dropdownOpen ? ' is-focused' : ''}`}
        role="search"
        aria-label="Tìm kiếm món ăn"
        onSubmit={handleFormSubmit}
      >
        <div className="topbar-search-input-part">
          <Search size={18} strokeWidth={2} className="topbar-search-ico" aria-hidden="true" />
          <input
            ref={inputRef}
            id={isExploreVariant ? 'exploreSearchInput' : 'headerSearchInput'}
            type="text"
            autoComplete="off"
            value={searchText}
            onFocus={() => setDropdownOpen(true)}
            onChange={e => {
              const nextVal = e.target.value
              setSearchText(nextVal)
              setDropdownOpen(true)
              setActiveIndex(-1)
              // Khi dùng trực tiếp trên trang Khám phá, tự đồng bộ xóa bộ lọc nếu người dùng xóa trống ô tìm kiếm
              if (typeof onSearch === 'function' && !nextVal.trim() && activeQuery) {
                onSearch('')
              }
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={placeholder}
            aria-label={placeholder}
            aria-expanded={dropdownOpen}
            aria-autocomplete="list"
          />
          {searchText && (
            <button
              type="button"
              className="topbar-search-clear"
              aria-label="Xóa từ khóa"
              onClick={handleClearText}
            >
              <X size={14} strokeWidth={2.2} />
            </button>
          )}
        </div>

        {/* Nút tìm kiếm gắn liền bên phải (Hình 3): bấm để tìm kiếm ngay theo tên đang nhập */}
        <button
          type="submit"
          className="topbar-search-submit"
          aria-label="Tìm kiếm món ăn"
          title="Tìm kiếm món ăn"
        >
          <Search size={18} strokeWidth={2.1} aria-hidden="true" />
        </button>
      </form>

      {/* Dropdown gợi ý kiểu YouTube: 10 món tìm kiếm gần nhất (Hình 1) hoặc gợi ý món thật kèm ảnh (Hình 2) */}
      {dropdownOpen && (
        <div className="topbar-sdrop" role="listbox" aria-label="Gợi ý tìm kiếm món ăn">
          {showingRecent && recentList.length === 0 && displayedItems.length > 0 && (
            <div className="topbar-sdrop-heading">Gợi ý món ngon phổ biến</div>
          )}

          {showingRecent && recentList.length > 0 && (
            <div className="topbar-sdrop-heading">Tìm kiếm gần đây</div>
          )}

          {displayedItems.length > 0 ? (
            <ul className="topbar-sdrop-list">
              {displayedItems.map((item, idx) => {
                const label = item.name || item.query
                const isHistory = showingRecent && !item.isPopular
                const isActive = idx === activeIndex
                return (
                  <li key={`${label}-${item.id || item.recipeId || idx}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={`topbar-sdrop-item${isActive ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectItem(item)}
                    >
                      <span className="topbar-sdrop-ico" aria-hidden="true">
                        {isHistory ? (
                          <History size={17} strokeWidth={1.9} />
                        ) : (
                          <Search size={16} strokeWidth={2} />
                        )}
                      </span>

                      <span className="topbar-sdrop-text">
                        {showingRecent ? label : renderHighlightedLabel(label, trimmedQuery)}
                        {Number(item.time) > 0 && (
                          <small className="topbar-sdrop-meta"> · {item.time} phút</small>
                        )}
                      </span>

                      {item.img && (
                        <img
                          src={item.img}
                          alt=""
                          className="topbar-sdrop-thumb"
                          loading="lazy"
                        />
                      )}

                      {isHistory && (
                        <span
                          role="button"
                          tabIndex={-1}
                          className="topbar-sdrop-remove"
                          title="Xóa khỏi lịch sử tìm kiếm"
                          aria-label={`Xóa "${label}" khỏi lịch sử`}
                          onClick={e => removeRecentItem(e, label)}
                        >
                          <X size={13} strokeWidth={2.2} />
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="topbar-sdrop-empty">
              {loadingRemote
                ? `Đang tìm kiếm "${trimmedQuery}"...`
                : `Chưa tìm thấy món nào khớp "${trimmedQuery}" — nhấn Enter để tìm toàn kho.`}
            </div>
          )}

          {!showingRecent && trimmedQuery && (
            <button
              type="button"
              className="topbar-sdrop-footer"
              onClick={() => {
                const firstImg = mergedSuggestions[0]?.img || ''
                saveToRecent({ query: trimmedQuery, recipeId: null, img: firstImg })
                setDropdownOpen(false)
                commitSearch(trimmedQuery)
              }}
            >
              <Search size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>
                Xem tất cả kết quả cho <strong>&ldquo;{trimmedQuery}&rdquo;</strong>
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
