/**
 * @file pages/RecipesPage.jsx
 * @description Trang Khám phá món ăn (Interactive Food Explorer — Eldorado Stone Editorial × DailyMeal).
 * Kết nối trực tiếp API PostgreSQL (`/api/v1/recipes`, `/api/v1/dish-types`, `/api/v1/ingredients`),
 * kết hợp bộ lọc Server (q, dish_type_id, cooking_method_id, max_cook_time) với lọc/sắp xếp
 * Client minh bạch cho các tiêu chí chưa có tham số API (đa nguyên liệu, cận dưới thời gian, độ khó, nhu cầu).
 */
import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Heart,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react'
import heroKitchenPhoto from '@/assets/landing-kitchen-fresh.jpg'
import feastPhoto from '@/assets/landing-cta-feast.jpg'
import slidePhoto2 from '@/assets/landing-hero-slide-2.jpg'
import slidePhoto3 from '@/assets/landing-hero-slide-3.jpg'
import slidePhoto4 from '@/assets/landing-hero-slide-4.jpg'
import slidePhoto5 from '@/assets/landing-hero-slide-5.jpg'
import bowlPhoto from '@/assets/landing-cta-bowl.jpg'
import heroMealPhoto from '@/assets/landing-hero-meal.jpg'
import { dishes as fallbackDishes } from '@/data/dishes'
import {
  COOKING_METHODS,
  dishTypesApi,
  ingredientsApi,
  recipesApi,
} from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'

const PAGE_LIMIT = 11

/** 6 nhóm nguyên liệu trực quan cho Section 02 ("Bạn đang có gì trong căn bếp?") */
const INGREDIENT_GROUPS = [
  {
    id: 'meat',
    label: 'Thịt',
    sub: 'Ba chỉ, bò, gà, sườn',
    photo: feastPhoto,
    keywords: ['thịt', 'ba chỉ', 'bò', 'gà', 'heo', 'lợn', 'sườn', 'chân giò', 'vịt'],
  },
  {
    id: 'fish',
    label: 'Cá',
    sub: 'Cá hồi, cá lóc, cá thu',
    photo: slidePhoto2,
    keywords: ['cá', 'cá hồi', 'cá thu', 'cá lóc', 'cá diêu hồng', 'cá chép', 'cá basa'],
  },
  {
    id: 'egg',
    label: 'Trứng',
    sub: 'Trứng gà, trứng vịt, cút',
    photo: slidePhoto3,
    keywords: ['trứng', 'trứng gà', 'trứng vịt', 'trứng cút'],
  },
  {
    id: 'veggie',
    label: 'Rau củ',
    sub: 'Rau muống, cải, cà chua',
    photo: bowlPhoto,
    keywords: ['rau', 'cải', 'cà chua', 'bí', 'bầu', 'mướp', 'cà rốt', 'khoai', 'nấm', 'đậu cô ve', 'dưa'],
  },
  {
    id: 'seafood',
    label: 'Hải sản',
    sub: 'Tôm, mực, nghêu, cua',
    photo: slidePhoto4,
    keywords: ['tôm', 'mực', 'cua', 'ghẹ', 'nghêu', 'sò', 'hàu', 'bạch tuộc'],
  },
  {
    id: 'legumes',
    label: 'Đậu & Hạt',
    sub: 'Đậu hũ, lạc, hạt sen',
    photo: slidePhoto5,
    keywords: ['đậu', 'đậu hũ', 'đậu phụ', 'lạc', 'đậu phộng', 'hạt sen', 'vừng', 'mè'],
  },
]

const FALLBACK_INGREDIENTS = [
  'Thịt ba chỉ',
  'Thịt bò',
  'Thịt gà',
  'Cá hồi',
  'Tôm',
  'Trứng gà',
  'Đậu phụ',
  'Cà chua',
  'Rau muống',
  'Nấm',
  'Gừng',
  'Hành lá',
]

const TIME_RANGES = [
  { id: 'all', label: 'Mọi thời gian', maxApi: undefined },
  { id: 'under15', label: 'Dưới 15 phút', min: 0, max: 15, maxApi: 15 },
  { id: '15-30', label: '15 – 30 phút', min: 15, max: 30, maxApi: 30 },
  { id: '30-60', label: '30 – 60 phút', min: 30, max: 60, maxApi: 60 },
  { id: 'over60', label: 'Trên 60 phút', min: 61, max: Infinity, maxApi: undefined },
]

const DIFFICULTY_OPTIONS = [
  { id: 'all', label: 'Mọi độ khó' },
  { id: 'easy', label: 'Dễ (≤ 20 phút)' },
  { id: 'medium', label: 'Trung bình (21–45 phút)' },
  { id: 'hard', label: 'Khó (> 45 phút)' },
]

const NEED_OPTIONS = [
  { id: 'all', label: 'Tất cả nhu cầu' },
  { id: 'family', label: 'Món ăn gia đình' },
  { id: 'quick', label: 'Món ăn nhanh (≤ 25p)' },
  { id: 'light', label: 'Món thanh nhẹ' },
  { id: 'veg', label: 'Món chay / Ít đạm' },
]

const FOOD_COLLECTIONS = [
  {
    id: 'col-family',
    title: 'Bữa cơm gia đình',
    subtitle: 'Những món mặn & canh truyền thống sum vầy mỗi tối',
    photo: heroMealPhoto,
    preset: { need: 'family', timeRange: 'all', methodId: 'all' },
  },
  {
    id: 'col-quick',
    title: 'Bữa tối nhanh gọn',
    subtitle: 'Chuẩn bị và hoàn thành dưới 30 phút cho ngày bận rộn',
    photo: slidePhoto2,
    preset: { need: 'quick', timeRange: '15-30', methodId: 'all' },
  },
  {
    id: 'col-braise',
    title: 'Kho & Rim đưa cơm',
    subtitle: 'Hương vị đậm đà khó cưỡng, nấu một lần ăn trọn cả mâm',
    photo: feastPhoto,
    preset: { methodId: '1', timeRange: 'all', need: 'all' },
  },
  {
    id: 'col-light',
    title: 'Thanh mát nhẹ bụng',
    subtitle: 'Canh ngọt lành và các món rau xanh cân bằng dinh dưỡng',
    photo: bowlPhoto,
    preset: { need: 'light', timeRange: 'all', methodId: 'all' },
  },
]

function getDishDifficulty(time) {
  const t = Number(time) || 20
  if (t <= 20) return { id: 'easy', label: 'Dễ' }
  if (t <= 45) return { id: 'medium', label: 'Trung bình' }
  return { id: 'hard', label: 'Khó' }
}

function getMainIngredientsSummary(dish) {
  if (Array.isArray(dish?.rawIngredients) && dish.rawIngredients.length > 0) {
    const names = dish.rawIngredients
      .slice(0, 3)
      .map(i => i?.ingredient_name?.trim())
      .filter(Boolean)
    if (names.length > 0) return names.join(', ')
  }
  if (Array.isArray(dish?.ingredients) && dish.ingredients.length > 0) {
    return dish.ingredients.slice(0, 2).join(', ')
  }
  return dish?.desc || 'Gia vị bếp Việt quen thuộc'
}

function getDishSearchHaystack(dish) {
  const name = stripDishEmoji(dish?.name || '')
  const cat = dish?.category || ''
  const desc = dish?.desc || ''
  const ings = Array.isArray(dish?.ingredients) ? dish.ingredients.join(' ') : ''
  const rawIngs = Array.isArray(dish?.rawIngredients)
    ? dish.rawIngredients.map(i => i?.ingredient_name || '').join(' ')
    : ''
  return `${name} ${cat} ${desc} ${ings} ${rawIngs}`.toLowerCase()
}

function matchesAllClientFilters(dish, { selectedGroups, selectedIngredients, timeRange, difficulty, need, extraQuery }) {
  const hay = getDishSearchHaystack(dish)
  const mins = Number(dish?.time) || 20

  // Từ khóa bổ sung (khi API server chỉ tìm trên recipe_name hoặc offline mode)
  if (extraQuery) {
    if (!hay.includes(extraQuery.toLowerCase())) return false
  }

  // Nhóm nguyên liệu đã chọn (match bất kỳ nhóm nào người dùng đang tích, hoặc TẤT CẢ?
  // Với nhiều nhóm: ưu tiên khớp ít nhất 1 nguyên liệu thuộc MỖI nhóm đã chọn để kết hợp đúng tinh thần)
  if (selectedGroups.length > 0) {
    const matchesEveryGroup = selectedGroups.every(groupId => {
      const grp = INGREDIENT_GROUPS.find(g => g.id === groupId)
      return grp ? grp.keywords.some(kw => hay.includes(kw)) : true
    })
    if (!matchesEveryGroup) return false
  }

  // Nguyên liệu cụ thể đã chọn (phải chứa tất cả nguyên liệu cụ thể đã pick)
  if (selectedIngredients.length > 0) {
    const matchesAllSelected = selectedIngredients.every(ingName =>
      hay.includes(ingName.toLowerCase())
    )
    if (!matchesAllSelected) return false
  }

  // Khoảng thời gian 2 đầu
  if (timeRange !== 'all') {
    const range = TIME_RANGES.find(r => r.id === timeRange)
    if (range) {
      if (range.min !== undefined && mins < range.min) return false
      if (range.max !== undefined && range.max !== Infinity && mins > range.max) return false
    }
  }

  // Độ khó suy từ thời gian nấu
  if (difficulty !== 'all') {
    if (getDishDifficulty(mins).id !== difficulty) return false
  }

  // Nhu cầu ăn uống
  if (need === 'quick' && mins > 25) return false
  if (need === 'light') {
    const isLight =
      dish?.type === 'canh' ||
      dish?.type === 'rau' ||
      /canh|luộc|hấp|salad|nộm|gỏi|thanh mát|chua/.test(hay)
    if (!isLight) return false
  }
  if (need === 'veg') {
    const hasMeatOrFish = /\b(thịt|bò|heo|lợn|gà|vịt|cá|tôm|mực|cua|hải sản|xương|sườn)\b/.test(hay)
    const isExplicitVeg = /chay|đậu hũ|đậu phụ|rau|nấm|salad/.test(hay)
    if (hasMeatOrFish && !isExplicitVeg) return false
  }
  if (need === 'family') {
    const isFamily = dish?.servings >= 2
    if (!isFamily) return false
  }

  return true
}

export default function RecipesPage({ onShowRecipe, initialQuery = '' }) {
  const { registerDishInCache, saved, toggleSave } = useApp()
  const toast = useToast()

  // Bộ lọc chính & tìm kiếm
  const [query, setQuery] = useState(initialQuery)
  const [debouncedQ, setDebouncedQ] = useState(initialQuery.trim())
  const [dishTypeId, setDishTypeId] = useState('all')
  const [methodId, setMethodId] = useState('all')
  const [timeRange, setTimeRange] = useState('all')
  const [difficulty, setDifficulty] = useState('all')
  const [need, setNeed] = useState('all')
  const [sortBy, setSortBy] = useState('relevant')
  const [selectedGroups, setSelectedGroups] = useState([])
  const [selectedIngredients, setSelectedIngredients] = useState([])
  const [ingSearch, setIngSearch] = useState('')
  const [page, setPage] = useState(1)

  // Trạng thái Accordion & Drawer mobile
  const [openAccordions, setOpenAccordions] = useState({
    type: true,
    time: true,
    method: false,
    ingredients: false,
    difficulty: false,
    need: false,
  })
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)

  // Dữ liệu từ API
  const [apiDishTypes, setApiDishTypes] = useState([])
  const [apiIngredients, setApiIngredients] = useState([])
  const [rawApiItems, setRawApiItems] = useState([])
  const [meta, setMeta] = useState({ page: 1, limit: PAGE_LIMIT, total_items: 0, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [usingFallback, setUsingFallback] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  // Debounce từ khóa tìm kiếm 260ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(query.trim())
    }, 260)
    return () => clearTimeout(timer)
  }, [query])

  // Nạp danh mục Loại món ăn & Nguyên liệu từ API thực tế
  useEffect(() => {
    let active = true
    dishTypesApi
      .list()
      .then(list => {
        if (active && Array.isArray(list) && list.length > 0) setApiDishTypes(list)
      })
      .catch(() => {})

    ingredientsApi
      .list({ page: 1, limit: 50 })
      .then(res => {
        if (active && Array.isArray(res?.items) && res.items.length > 0) {
          setApiIngredients(res.items.map(i => i.ingredient_name).filter(Boolean))
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [])

  // Xác định khi nào cần bật chế độ Hybrid lọc thêm phía client
  const hasClientSideFilters =
    selectedGroups.length > 0 ||
    selectedIngredients.length > 0 ||
    timeRange === '15-30' ||
    timeRange === '30-60' ||
    timeRange === 'over60' ||
    difficulty !== 'all' ||
    need !== 'all' ||
    sortBy !== 'relevant'

  // Tải danh sách món ăn từ API thật (`GET /api/v1/recipes`)
  useEffect(() => {
    let active = true
    const selectedTimeObj = TIME_RANGES.find(t => t.id === timeRange)
    const serverParams = {
      // Nếu người dùng đang chọn nguyên liệu hoặc tìm từ khóa tổng quát,
      // vẫn ưu tiên gửi `q` khi không bật lọc đa nguyên liệu; nếu kết hợp lọc nguyên liệu client-side,
      // tải tập rộng (`limit: 100`) để khớp cả trong tên món lẫn danh sách nguyên liệu.
      q: debouncedQ && !hasClientSideFilters ? debouncedQ : undefined,
      dish_type_id: dishTypeId !== 'all' ? Number(dishTypeId) : undefined,
      cooking_method_id: methodId !== 'all' ? Number(methodId) : undefined,
      max_cook_time: selectedTimeObj?.maxApi,
      page: hasClientSideFilters ? 1 : page,
      limit: hasClientSideFilters ? 100 : PAGE_LIMIT,
    }

    recipesApi
      .list(serverParams)
      .then(res => {
        if (!active) return
        setRawApiItems(res.items)
        setMeta(res.meta)
        setErrorMsg('')
        setUsingFallback(false)
        res.items.forEach(registerDishInCache)
      })
      .catch(err => {
        if (!active) return
        setRawApiItems([])
        setErrorMsg(err?.message || 'Không thể kết nối máy chủ công thức nấu ăn.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [debouncedQ, dishTypeId, methodId, timeRange, page, hasClientSideFilters, registerDishInCache, reloadTick])

  // Danh sách nguyên liệu chi tiết gợi ý từ dữ liệu thật
  const ingredientSuggestions = useMemo(() => {
    const base = apiIngredients.length > 0 ? apiIngredients : FALLBACK_INGREDIENTS
    const qLower = ingSearch.trim().toLowerCase()
    const filtered = qLower ? base.filter(name => name.toLowerCase().includes(qLower)) : base
    return filtered.slice(0, 14)
  }, [apiIngredients, ingSearch])

  // Áp dụng lọc & sắp xếp kết quả hiển thị
  const processedResults = useMemo(() => {
    const sourcePool = usingFallback ? fallbackDishes : rawApiItems

    // Khi dùng fallback offline, lọc đủ cả điều kiện server trên dữ liệu cục bộ
    let filtered = sourcePool.filter(dish => {
      if (usingFallback) {
        if (dishTypeId !== 'all') {
          const dt = apiDishTypes.find(d => String(d.dish_type_id) === dishTypeId)
          if (dt && dish.dish_type_id && Number(dish.dish_type_id) !== Number(dishTypeId)) return false
        }
        if (methodId !== 'all' && dish.cooking_method_id && Number(dish.cooking_method_id) !== Number(methodId)) {
          return false
        }
      }

      return matchesAllClientFilters(dish, {
        selectedGroups,
        selectedIngredients,
        timeRange,
        difficulty,
        need,
        extraQuery: hasClientSideFilters || usingFallback ? debouncedQ : '',
      })
    })

    if (sortBy === 'fastest') {
      filtered = [...filtered].sort((a, b) => (Number(a.time) || 99) - (Number(b.time) || 99))
    } else if (sortBy === 'newest') {
      filtered = [...filtered].sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))
    }

    if (hasClientSideFilters || usingFallback) {
      const total = filtered.length
      const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT))
      const safePage = Math.min(page, totalPages)
      const slice = filtered.slice((safePage - 1) * PAGE_LIMIT, safePage * PAGE_LIMIT)
      return { items: slice, totalItems: total, totalPages, currentPage: safePage }
    }

    return {
      items: filtered,
      totalItems: meta.total_items || filtered.length,
      totalPages: meta.total_pages || 1,
      currentPage: meta.page || page,
    }
  }, [
    usingFallback,
    rawApiItems,
    dishTypeId,
    methodId,
    apiDishTypes,
    selectedGroups,
    selectedIngredients,
    timeRange,
    difficulty,
    need,
    hasClientSideFilters,
    debouncedQ,
    sortBy,
    page,
    meta,
  ])

  const activeFilterCount =
    (debouncedQ ? 1 : 0) +
    (dishTypeId !== 'all' ? 1 : 0) +
    (methodId !== 'all' ? 1 : 0) +
    (timeRange !== 'all' ? 1 : 0) +
    (difficulty !== 'all' ? 1 : 0) +
    (need !== 'all' ? 1 : 0) +
    selectedGroups.length +
    selectedIngredients.length

  const hasAnyFilter = activeFilterCount > 0 || sortBy !== 'relevant'

  const resetAllFilters = useCallback(() => {
    setLoading(true)
    setQuery('')
    setDebouncedQ('')
    setDishTypeId('all')
    setMethodId('all')
    setTimeRange('all')
    setDifficulty('all')
    setNeed('all')
    setSortBy('relevant')
    setSelectedGroups([])
    setSelectedIngredients([])
    setPage(1)
  }, [])

  function toggleGroup(groupId) {
    setPage(1)
    setSelectedGroups(prev =>
      prev.includes(groupId) ? prev.filter(id => id !== groupId) : [...prev, groupId]
    )
  }

  function toggleIngredient(name) {
    setPage(1)
    setSelectedIngredients(prev =>
      prev.includes(name) ? prev.filter(item => item !== name) : [...prev, name]
    )
  }

  function toggleAccordion(key) {
    setOpenAccordions(prev => ({ ...prev, [key]: !prev[key] }))
  }

  function scrollToElement(id) {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function applyCollection(collection) {
    setLoading(true)
    setQuery('')
    setDebouncedQ('')
    setDishTypeId('all')
    setSelectedGroups([])
    setSelectedIngredients([])
    setDifficulty('all')
    setMethodId(collection.preset.methodId || 'all')
    setTimeRange(collection.preset.timeRange || 'all')
    setNeed(collection.preset.need || 'all')
    setPage(1)
    scrollToElement('explore-results')
  }

  function changePage(nextPage) {
    if (nextPage < 1 || nextPage > processedResults.totalPages || nextPage === page) return
    setLoading(!hasClientSideFilters && !usingFallback)
    setPage(nextPage)
    scrollToElement('explore-results')
  }

  function handleSave(e, dish) {
    e.stopPropagation()
    const cleanName = stripDishEmoji(dish.name)
    const isSaved = saved.has(dish.id)
    toggleSave(dish.id, dish)
    toast(isSaved ? 'Đã bỏ khỏi món đã lưu' : `Đã lưu "${cleanName}" vào món yêu thích`)
  }

  function handleRetryApi() {
    setUsingFallback(false)
    setErrorMsg('')
    setLoading(true)
    setReloadTick(t => t + 1)
  }

  const pageNumbers = []
  const startP = Math.max(1, processedResults.currentPage - 2)
  const endP = Math.min(processedResults.totalPages, startP + 4)
  for (let p = startP; p <= endP; p++) pageNumbers.push(p)

  // Xây dựng danh sách chip điều kiện đang bật
  const activeChips = []
  if (debouncedQ) activeChips.push({ key: 'q', label: `Từ khóa: "${debouncedQ}"`, onRemove: () => { setQuery(''); setDebouncedQ(''); setPage(1) } })
  selectedGroups.forEach(gid => {
    const grp = INGREDIENT_GROUPS.find(g => g.id === gid)
    if (grp) activeChips.push({ key: `grp-${gid}`, label: grp.label, onRemove: () => toggleGroup(gid) })
  })
  selectedIngredients.forEach(ing => {
    activeChips.push({ key: `ing-${ing}`, label: ing, onRemove: () => toggleIngredient(ing) })
  })
  if (dishTypeId !== 'all') {
    const dt = apiDishTypes.find(d => String(d.dish_type_id) === dishTypeId)
    activeChips.push({ key: 'dt', label: dt?.label || 'Loại món', onRemove: () => { setDishTypeId('all'); setPage(1) } })
  }
  if (methodId !== 'all') {
    const cm = COOKING_METHODS.find(m => String(m.cooking_method_id) === methodId)
    activeChips.push({ key: 'cm', label: cm?.method_name || 'Cách nấu', onRemove: () => { setMethodId('all'); setPage(1) } })
  }
  if (timeRange !== 'all') {
    const tr = TIME_RANGES.find(t => t.id === timeRange)
    activeChips.push({ key: 'tr', label: tr?.label || timeRange, onRemove: () => { setTimeRange('all'); setPage(1) } })
  }
  if (difficulty !== 'all') {
    const df = DIFFICULTY_OPTIONS.find(d => d.id === difficulty)
    activeChips.push({ key: 'df', label: `Độ khó: ${df?.label.split(' ')[0]}`, onRemove: () => { setDifficulty('all'); setPage(1) } })
  }
  if (need !== 'all') {
    const nd = NEED_OPTIONS.find(n => n.id === need)
    activeChips.push({ key: 'nd', label: nd?.label || need, onRemove: () => { setNeed('all'); setPage(1) } })
  }

  const showFeaturedFirst = processedResults.currentPage === 1 && processedResults.items.length >= 4

  return (
    <section id="page-recipes" className="exp-page">
      {/* ── SECTION 01: IMMERSIVE FOOD HERO (Cảm hứng Eldorado Stone) ── */}
      <section className="exp-hero" aria-label="Giới thiệu khám phá món ăn">
        <img src={heroKitchenPhoto} alt="" className="exp-hero-bg" />
        <div className="exp-hero-scrim" aria-hidden="true" />

        <div className="exp-hero-top">
          <span className="exp-breadcrumb">DAILYMEAL &nbsp;/&nbsp; KHÁM PHÁ MÓN ĂN &nbsp;/&nbsp; KHO CÔNG THỨC VIỆT</span>
        </div>

        <div className="exp-hero-card">
          <h2>Khám phá thế giới món ngon.</h2>
          <p>
            Từ những nguyên liệu quen thuộc đến những hương vị mới. Tìm cảm hứng cho bữa ăn tiếp theo của bạn.
          </p>
          <form
            className="exp-hero-search"
            onSubmit={e => {
              e.preventDefault()
              setPage(1)
              scrollToElement('explore-results')
            }}
          >
            <Search size={16} strokeWidth={2} className="exp-hero-search-ico" aria-hidden="true" />
            <input
              id="catalogSearch"
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Bạn đang muốn nấu món gì?"
              aria-label="Tìm kiếm món ăn hoặc nguyên liệu"
            />
            <button type="submit" className="exp-hero-cta">
              Khám phá
            </button>
          </form>
        </div>

        <button
          type="button"
          className="exp-hero-scroll-btn"
          aria-label="Cuộn xuống khám phá theo nguyên liệu"
          onClick={() => scrollToElement('explore-ingredients')}
        >
          <ArrowDown size={18} strokeWidth={1.8} />
        </button>
      </section>

      {/* ── SECTION 02: DISCOVER BY INGREDIENTS ── */}
      <section id="explore-ingredients" className="exp-section" aria-labelledby="ing-heading">
        <div className="exp-sec-head">
          <div>
            <span className="exp-eyebrow">CHỌN TỪ TỦ LẠNH</span>
            <h3 id="ing-heading">Bạn đang có gì trong căn bếp?</h3>
            <p>Chạm để chọn một hoặc nhiều nhóm nguyên liệu — danh sách món bên dưới tự động cập nhật ngay.</p>
          </div>
          {selectedGroups.length > 0 && (
            <button type="button" className="text-link" onClick={() => setSelectedGroups([])}>
              Bỏ chọn ({selectedGroups.length})
            </button>
          )}
        </div>

        <div className="exp-ing-grid" role="group" aria-label="Nhóm nguyên liệu sẵn có">
          {INGREDIENT_GROUPS.map(grp => {
            const isSelected = selectedGroups.includes(grp.id)
            return (
              <button
                key={grp.id}
                type="button"
                aria-pressed={isSelected}
                className={`exp-ing-tile${isSelected ? ' is-selected' : ''}`}
                onClick={() => toggleGroup(grp.id)}
              >
                <img src={grp.photo} alt="" loading="lazy" />
                <div className="exp-ing-scrim" aria-hidden="true" />
                {isSelected && (
                  <span className="exp-ing-check" aria-hidden="true">
                    <Check size={13} strokeWidth={2.8} />
                  </span>
                )}
                <div className="exp-ing-copy">
                  <strong>{grp.label}</strong>
                  <small>{grp.sub}</small>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* ── SECTION 03 & 04: FIND YOUR PERFECT DISH + EXPLORE RECIPES ── */}
      <div id="explore-results" className="exp-workspace">
        {/* Mobile toggle bar */}
        <div className="exp-mobile-bar">
          <button
            type="button"
            className="exp-mobile-filter-btn"
            onClick={() => setMobileFilterOpen(v => !v)}
          >
            <SlidersHorizontal size={15} strokeWidth={2} />
            Bộ lọc thông minh {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
          </button>
          <span className="exp-count-label">{processedResults.totalItems.toLocaleString('vi-VN')} món</span>
        </div>

        {/* Cột trái: Accordion Filter Rail tối giản kiểu Eldorado Stone */}
        <aside className={`exp-filter-rail${mobileFilterOpen ? ' is-open' : ''}`} aria-label="Bộ lọc tìm món ăn">
          <div className="exp-rail-mobile-head">
            <strong>Bộ lọc món ăn</strong>
            <button type="button" aria-label="Đóng bộ lọc" onClick={() => setMobileFilterOpen(false)}>
              <X size={18} />
            </button>
          </div>

          <div className="exp-rail-search">
            <Search size={14} strokeWidth={2} aria-hidden="true" />
            <input
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm tên món, nguyên liệu..."
              aria-label="Lọc theo từ khóa"
            />
          </div>

          {/* Accordion 1: Loại món */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.type}
              onClick={() => toggleAccordion('type')}
            >
              <span>Loại món ăn</span>
              <ChevronDown size={16} className={openAccordions.type ? 'is-open' : ''} />
            </button>
            {openAccordions.type && (
              <div className="exp-acc-body">
                <button
                  type="button"
                  className={`exp-acc-opt${dishTypeId === 'all' ? ' is-active' : ''}`}
                  onClick={() => { setDishTypeId('all'); setPage(1) }}
                >
                  Tất cả loại món
                </button>
                {apiDishTypes.map(dt => (
                  <button
                    key={dt.dish_type_id}
                    type="button"
                    className={`exp-acc-opt${dishTypeId === String(dt.dish_type_id) ? ' is-active' : ''}`}
                    onClick={() => { setDishTypeId(String(dt.dish_type_id)); setPage(1) }}
                  >
                    {dt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Accordion 2: Thời gian chế biến */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.time}
              onClick={() => toggleAccordion('time')}
            >
              <span>Thời gian chế biến</span>
              <ChevronDown size={16} className={openAccordions.time ? 'is-open' : ''} />
            </button>
            {openAccordions.time && (
              <div className="exp-acc-body">
                {TIME_RANGES.map(tr => (
                  <button
                    key={tr.id}
                    type="button"
                    className={`exp-acc-opt${timeRange === tr.id ? ' is-active' : ''}`}
                    onClick={() => { setTimeRange(tr.id); setPage(1) }}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Accordion 3: Phương pháp chế biến */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.method}
              onClick={() => toggleAccordion('method')}
            >
              <span>Cách chế biến</span>
              <ChevronDown size={16} className={openAccordions.method ? 'is-open' : ''} />
            </button>
            {openAccordions.method && (
              <div className="exp-acc-body">
                <button
                  type="button"
                  className={`exp-acc-opt${methodId === 'all' ? ' is-active' : ''}`}
                  onClick={() => { setMethodId('all'); setPage(1) }}
                >
                  Mọi phương pháp
                </button>
                {COOKING_METHODS.map(cm => (
                  <button
                    key={cm.cooking_method_id}
                    type="button"
                    className={`exp-acc-opt${methodId === String(cm.cooking_method_id) ? ' is-active' : ''}`}
                    onClick={() => { setMethodId(String(cm.cooking_method_id)); setPage(1) }}
                  >
                    {cm.method_name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Accordion 4: Nguyên liệu chi tiết */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.ingredients}
              onClick={() => toggleAccordion('ingredients')}
            >
              <span>Nguyên liệu chi tiết</span>
              <ChevronDown size={16} className={openAccordions.ingredients ? 'is-open' : ''} />
            </button>
            {openAccordions.ingredients && (
              <div className="exp-acc-body">
                <input
                  type="text"
                  className="exp-ing-search-mini"
                  value={ingSearch}
                  onChange={e => setIngSearch(e.target.value)}
                  placeholder="Tìm nguyên liệu..."
                  aria-label="Tìm nguyên liệu chi tiết"
                />
                <div className="exp-ing-pills-wrap">
                  {ingredientSuggestions.map(name => {
                    const active = selectedIngredients.includes(name)
                    return (
                      <button
                        key={name}
                        type="button"
                        className={`exp-mini-chip${active ? ' is-active' : ''}`}
                        onClick={() => toggleIngredient(name)}
                      >
                        {name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Accordion 5: Độ khó */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.difficulty}
              onClick={() => toggleAccordion('difficulty')}
            >
              <span>Độ khó</span>
              <ChevronDown size={16} className={openAccordions.difficulty ? 'is-open' : ''} />
            </button>
            {openAccordions.difficulty && (
              <div className="exp-acc-body">
                {DIFFICULTY_OPTIONS.map(df => (
                  <button
                    key={df.id}
                    type="button"
                    className={`exp-acc-opt${difficulty === df.id ? ' is-active' : ''}`}
                    onClick={() => { setDifficulty(df.id); setPage(1) }}
                  >
                    {df.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Accordion 6: Nhu cầu ăn uống */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.need}
              onClick={() => toggleAccordion('need')}
            >
              <span>Nhu cầu ăn uống</span>
              <ChevronDown size={16} className={openAccordions.need ? 'is-open' : ''} />
            </button>
            {openAccordions.need && (
              <div className="exp-acc-body">
                {NEED_OPTIONS.map(nd => (
                  <button
                    key={nd.id}
                    type="button"
                    className={`exp-acc-opt${need === nd.id ? ' is-active' : ''}`}
                    onClick={() => { setNeed(nd.id); setPage(1) }}
                  >
                    {nd.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {hasAnyFilter && (
            <button type="button" className="exp-rail-reset" onClick={resetAllFilters}>
              Xóa tất cả bộ lọc
            </button>
          )}
        </aside>

        {/* Cột phải: Thanh tiện ích Active Chips + Sắp xếp + Lưới kết quả */}
        <div className="exp-results-col">
          <div className="exp-results-header">
            <div>
              <span className="exp-eyebrow">KHO CÔNG THỨC</span>
              <h3>Món ngon dành cho bạn</h3>
            </div>

            <div className="exp-results-controls">
              <span className="exp-count-label">
                {usingFallback
                  ? `${processedResults.totalItems} món mẫu`
                  : `${processedResults.totalItems.toLocaleString('vi-VN')} kết quả`}
              </span>
              <select
                aria-label="Sắp xếp kết quả"
                className="exp-sort-select"
                value={sortBy}
                onChange={e => {
                  setSortBy(e.target.value)
                  setPage(1)
                }}
              >
                <option value="relevant">Phù hợp nhất</option>
                <option value="fastest">Nấu nhanh nhất</option>
                <option value="newest">Mới nhất</option>
              </select>
            </div>
          </div>

          {/* Hàng Active Filter Chips giống phong cách Eldorado Stone */}
          {activeChips.length > 0 && (
            <div className="exp-active-bar" role="region" aria-label="Điều kiện đang lọc">
              <div className="exp-active-chips">
                {activeChips.map(chip => (
                  <button
                    key={chip.key}
                    type="button"
                    className="exp-active-chip"
                    onClick={chip.onRemove}
                  >
                    <span>{chip.label}</span>
                    <X size={13} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <button type="button" className="exp-clear-link" onClick={resetAllFilters}>
                Xóa bộ lọc
              </button>
            </div>
          )}

          {hasClientSideFilters && !usingFallback && !errorMsg && (
            <p className="exp-scope-note">
              Đang lọc & sắp xếp trên tập {rawApiItems.length} công thức thực tế trả về từ máy chủ cho các tiêu chí nâng cao.
            </p>
          )}

          {/* 4 Trạng thái: Error / Loading Skeleton / Empty / Results */}
          {errorMsg && !usingFallback ? (
            <div className="exp-state-box">
              <Utensils size={28} strokeWidth={1.6} aria-hidden="true" />
              <h4>Chưa thể tải danh sách món ăn</h4>
              <p>{errorMsg}</p>
              <div className="exp-state-actions">
                <button type="button" className="primary" onClick={handleRetryApi}>
                  <RefreshCw size={14} strokeWidth={2.2} /> Thử lại
                </button>
                <button
                  type="button"
                  className="btn-plan-outline"
                  onClick={() => {
                    setUsingFallback(true)
                    setErrorMsg('')
                    setPage(1)
                  }}
                >
                  Xem bộ công thức mẫu offline
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="exp-results-grid" aria-busy="true" aria-label="Đang tải công thức">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className={`exp-skeleton-card${idx === 0 ? ' exp-card--featured' : ''}`}>
                  <div className="exp-skel-img" />
                  <div className="exp-skel-line exp-skel-line--sm" />
                  <div className="exp-skel-line exp-skel-line--lg" />
                  <div className="exp-skel-line exp-skel-line--md" />
                </div>
              ))}
            </div>
          ) : processedResults.items.length === 0 ? (
            <div className="exp-state-box">
              <Sparkles size={28} strokeWidth={1.6} aria-hidden="true" />
              <h4>Chưa tìm thấy món ăn phù hợp.</h4>
              <p>Hãy thử bỏ bớt nguyên liệu đang chọn hoặc mở rộng khoảng thời gian chế biến.</p>
              {hasAnyFilter && (
                <button type="button" className="primary" onClick={resetAllFilters}>
                  Xóa tất cả bộ lọc
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="exp-results-grid">
                {processedResults.items.map((dish, idx) => {
                  const cleanName = stripDishEmoji(dish.name)
                  const isSaved = saved.has(dish.id)
                  const imgSrc = sanitizeFoodImageUrl(dish.img, dish.id)
                  const diff = getDishDifficulty(dish.time)
                  const ingLine = getMainIngredientsSummary(dish)
                  const isFeatured = showFeaturedFirst && idx === 0

                  return (
                    <article
                      key={dish.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Xem công thức ${cleanName}`}
                      className={`exp-card${isFeatured ? ' exp-card--featured' : ''}`}
                      onClick={() => onShowRecipe(dish.id)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onShowRecipe(dish.id)
                        }
                      }}
                    >
                      <div className="exp-card-media">
                        <img
                          src={imgSrc}
                          alt={cleanName}
                          loading={idx < 3 ? 'eager' : 'lazy'}
                          onError={e => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = sanitizeFoodImageUrl('', dish.id)
                          }}
                        />
                        {isFeatured && <span className="exp-card-badge">MÓN NỔI BẬT</span>}
                        <button
                          type="button"
                          className={`exp-save-sq${isSaved ? ' is-saved' : ''}`}
                          onClick={e => handleSave(e, dish)}
                          aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món yêu thích'}
                        >
                          <Heart size={15} strokeWidth={2} fill={isSaved ? 'currentColor' : 'none'} />
                        </button>
                      </div>

                      <div className="exp-card-copy">
                        <span className="exp-card-cat">{dish.category}</span>
                        <h4 title={cleanName}>{cleanName}</h4>
                        <p className="exp-card-ing" title={ingLine}>{ingLine}</p>
                        <div className="exp-card-foot">
                          <span className="exp-card-meta">
                            <Clock size={12} strokeWidth={2} aria-hidden="true" />
                            {dish.time} phút · {diff.label}
                          </span>
                          <span className="exp-card-link">
                            Xem công thức <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>

              {processedResults.totalPages > 1 && (
                <div className="exp-pagination">
                  <span className="exp-count-label">
                    Trang <strong>{processedResults.currentPage}</strong> / {processedResults.totalPages.toLocaleString('vi-VN')}
                  </span>
                  <div className="exp-page-btns">
                    <button
                      type="button"
                      className="btn-plan-outline"
                      disabled={processedResults.currentPage <= 1}
                      onClick={() => changePage(processedResults.currentPage - 1)}
                    >
                      ← Trước
                    </button>
                    {pageNumbers.map(p => (
                      <button
                        key={p}
                        type="button"
                        className={p === processedResults.currentPage ? 'primary' : 'mini-btn'}
                        onClick={() => changePage(p)}
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="btn-plan-outline"
                      disabled={processedResults.currentPage >= processedResults.totalPages}
                      onClick={() => changePage(processedResults.currentPage + 1)}
                    >
                      Sau →
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── SECTION 05: FOOD COLLECTIONS (Cảm hứng banner ảnh Eldorado Stone) ── */}
      <section className="exp-section exp-collections-sec" aria-labelledby="col-heading">
        <div className="exp-sec-head">
          <div>
            <span className="exp-eyebrow">BỘ SƯU TẬP CHỦ ĐỀ</span>
            <h3 id="col-heading">Cảm hứng cho từng bữa cơm nhà</h3>
            <p>Chọn nhanh một chủ đề để lọc ngay những công thức phù hợp từ kho dữ liệu.</p>
          </div>
        </div>

        <div className="exp-col-grid">
          {FOOD_COLLECTIONS.map(col => (
            <button
              key={col.id}
              type="button"
              className="exp-col-banner"
              onClick={() => applyCollection(col)}
            >
              <img src={col.photo} alt="" loading="lazy" />
              <div className="exp-col-scrim" aria-hidden="true" />
              <div className="exp-col-copy">
                <h4>{col.title}</h4>
                <p>{col.subtitle}</p>
                <span className="exp-col-cta">
                  Khám phá ngay <ArrowRight size={13} strokeWidth={2.2} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </section>
  )
}
