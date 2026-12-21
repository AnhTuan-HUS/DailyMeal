/**
 * @file pages/RecipesPage.jsx
 * @description Trang Khám phá món ăn (Interactive Food Explorer — Eldorado Stone Editorial × DailyMeal).
 * Tinh gọn chiều cao Hero & nhóm nguyên liệu để người dùng tiếp cận nhanh kho công thức,
 * đồng nhất lưới 12 thẻ món ăn chuẩn xác và tối ưu trải nghiệm bộ lọc Accordion.
 */
import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Heart,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Utensils,
  X,
} from 'lucide-react'
import heroKitchenPhoto from '@/assets/recipes-hero-kitchen.jpg'
import feastPhoto from '@/assets/landing-cta-feast.jpg'
import officePhoto from '@/assets/audience-office.jpg'
import heroMealPhoto from '@/assets/landing-hero-meal.jpg'
import ingMeatPhoto from '@/assets/ing-meat.jpg'
import ingFishPhoto from '@/assets/ing-fish.jpg'
import ingEggPhoto from '@/assets/ing-egg.jpg'
import ingVeggiePhoto from '@/assets/ing-veggie.jpg'
import ingSeafoodPhoto from '@/assets/ing-seafood.jpg'
import ingLegumesPhoto from '@/assets/ing-legumes.jpg'
import { dishes as fallbackDishes } from '@/data/dishes'
import {
  COOKING_METHODS,
  DISH_TYPE_TO_UI_GROUP,
  dishTypesApi,
  ingredientsApi,
  recipesApi,
} from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { useHeroParallax, useRotatingPlaceholder } from '@/utils/useHeroMotion'

const PAGE_LIMIT = 12

const EXPLORE_SEARCH_HINTS = [
  'Thịt kho tàu đậm đà...',
  'Canh chua cá lóc thanh mát...',
  'Món ngon từ ức gà...',
  'Đậu hũ sốt cà chua...',
]

/** 6 nhóm nguyên liệu trực quan cho Khu vực 2 ("Bạn đang có gì trong căn bếp?") */
const INGREDIENT_GROUPS = [
  {
    id: 'meat',
    label: 'Thịt',
    sub: 'Ba chỉ, bò, gà',
    photo: ingMeatPhoto,
    fallbackPhoto: ingMeatPhoto,
    keywords: ['thịt', 'ba chỉ', 'bò', 'gà', 'heo', 'lợn', 'sườn', 'chân giò', 'vịt'],
    subIngredients: ['Thịt ba chỉ', 'Ức gà', 'Thịt bò', 'Sườn heo'],
  },
  {
    id: 'fish',
    label: 'Cá',
    sub: 'Cá hồi, cá lóc',
    photo: ingFishPhoto,
    fallbackPhoto: ingFishPhoto,
    keywords: ['cá', 'cá hồi', 'cá thu', 'cá lóc', 'cá diêu hồng', 'cá chép', 'cá basa'],
    subIngredients: ['Cá hồi', 'Cá lóc', 'Cá thu', 'Cá basa'],
  },
  {
    id: 'egg',
    label: 'Trứng',
    sub: 'Trứng gà, vịt, cút',
    photo: ingEggPhoto,
    fallbackPhoto: ingEggPhoto,
    keywords: ['trứng', 'trứng gà', 'trứng vịt', 'trứng cút'],
    subIngredients: ['Trứng gà', 'Trứng vịt', 'Trứng cút'],
  },
  {
    id: 'veggie',
    label: 'Rau củ',
    sub: 'Rau muống, cà chua',
    photo: ingVeggiePhoto,
    fallbackPhoto: ingVeggiePhoto,
    keywords: ['rau', 'cải', 'cà chua', 'bí', 'bầu', 'mướp', 'cà rốt', 'khoai', 'nấm', 'đậu cô ve', 'dưa'],
    subIngredients: ['Rau muống', 'Cà chua', 'Cà rốt', 'Nấm'],
  },
  {
    id: 'seafood',
    label: 'Hải sản',
    sub: 'Tôm, mực, nghêu',
    photo: ingSeafoodPhoto,
    fallbackPhoto: ingSeafoodPhoto,
    keywords: ['hải sản', 'tôm', 'mực', 'cua', 'ghẹ', 'nghêu', 'sò', 'hàu', 'bạch tuộc'],
    subIngredients: ['Tôm', 'Mực', 'Nghêu', 'Cua'],
  },
  {
    id: 'legumes',
    label: 'Đậu & Hạt',
    sub: 'Đậu hũ, lạc, sen',
    photo: ingLegumesPhoto,
    fallbackPhoto: ingLegumesPhoto,
    keywords: ['đậu', 'đậu hũ', 'đậu phụ', 'lạc', 'đậu phộng', 'hạt sen', 'vừng', 'mè', 'hạt'],
    subIngredients: ['Đậu phụ', 'Đậu hũ', 'Lạc', 'Hạt sen'],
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

/** 3 Bộ sưu tập nổi bật nhất (ngắn gọn, dẫn thẳng bộ lọc thật) */
const FOOD_COLLECTIONS = [
  {
    id: 'col-family',
    title: 'Bữa cơm gia đình',
    subtitle: 'Món mặn & canh sum vầy mỗi tối',
    photo: heroMealPhoto,
    preset: { need: 'family', timeRange: 'all', methodId: 'all' },
  },
  {
    id: 'col-quick',
    title: 'Bữa tối nhanh gọn',
    subtitle: 'Hoàn thành nhẹ nhàng trong 15–30 phút',
    photo: officePhoto,
    preset: { need: 'quick', timeRange: '15-30', methodId: 'all' },
  },
  {
    id: 'col-braise',
    title: 'Kho & Rim đưa cơm',
    subtitle: 'Đậm đà truyền thống cho cả nhà',
    photo: feastPhoto,
    preset: { methodId: '1', timeRange: 'all', need: 'all' },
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

  if (extraQuery && !hay.includes(extraQuery.toLowerCase())) {
    return false
  }

  if (selectedGroups.length > 0) {
    const matchesEveryGroup = selectedGroups.every(groupId => {
      const grp = INGREDIENT_GROUPS.find(g => g.id === groupId)
      return grp ? grp.keywords.some(kw => hay.includes(kw)) : true
    })
    if (!matchesEveryGroup) return false
  }

  if (selectedIngredients.length > 0) {
    const matchesAllSelected = selectedIngredients.every(ingName =>
      hay.includes(ingName.toLowerCase())
    )
    if (!matchesAllSelected) return false
  }

  if (timeRange !== 'all') {
    const range = TIME_RANGES.find(r => r.id === timeRange)
    if (range) {
      if (range.min !== undefined && mins < range.min) return false
      if (range.max !== undefined && range.max !== Infinity && mins > range.max) return false
    }
  }

  if (difficulty !== 'all' && getDishDifficulty(mins).id !== difficulty) {
    return false
  }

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
  if (need === 'family' && dish?.servings < 2) return false

  return true
}

function getGroupAllergyWarnings(group, members) {
  if (!Array.isArray(members) || members.length === 0) return []
  const warnings = []
  members.forEach(m => {
    if (!Array.isArray(m?.allergies)) return
    m.allergies.forEach(rawAllergy => {
      const a = String(rawAllergy || '').trim()
      if (!a) return
      const lowerA = a.toLowerCase()
      const hit =
        lowerA.includes(group.label.toLowerCase()) ||
        group.keywords.some(kw => lowerA.includes(kw) || kw.includes(lowerA))
      if (hit) {
        warnings.push({ memberName: m.name, allergy: a })
      }
    })
  })
  return warnings
}

export default function RecipesPage({ onShowRecipe, initialQuery = '' }) {
  const { registerDishInCache, totalRecipesCount, members, saved, toggleSave } = useApp()
  const toast = useToast()
  const heroPlaceholder = useRotatingPlaceholder(EXPLORE_SEARCH_HINTS, 3500)
  const { parallaxStyle, handleMouseMove, handleMouseLeave } = useHeroParallax()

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

  const [openAccordions, setOpenAccordions] = useState({
    type: true,
    time: true,
    method: false,
    ingredients: false,
    difficulty: false,
    need: false,
  })
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)

  const [apiDishTypes, setApiDishTypes] = useState([])
  const [apiIngredients, setApiIngredients] = useState([])
  const [rawApiItems, setRawApiItems] = useState([])
  const [meta, setMeta] = useState({ page: 1, limit: PAGE_LIMIT, total_items: 0, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [usingFallback, setUsingFallback] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(query.trim())
    }, 260)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    dishTypesApi
      .list()
      .then(list => {
        if (active && Array.isArray(list) && list.length > 0) setApiDishTypes(list)
      })
      .catch(() => { })

    ingredientsApi
      .list({ page: 1, limit: 50 })
      .then(res => {
        if (active && Array.isArray(res?.items) && res.items.length > 0) {
          setApiIngredients(res.items.map(i => i.ingredient_name).filter(Boolean))
        }
      })
      .catch(() => { })

    return () => {
      active = false
    }
  }, [])

  // Danh sách nguyên liệu con động theo các nhóm nguyên liệu đang chọn
  const activeSubIngredients = useMemo(() => {
    if (selectedGroups.length === 0) return []
    const list = []
    const seen = new Set()
    selectedGroups.forEach(gid => {
      const grp = INGREDIENT_GROUPS.find(g => g.id === gid)
      if (!grp) return
      grp.subIngredients.forEach(name => {
        const lower = name.toLowerCase()
        if (!seen.has(lower)) {
          seen.add(lower)
          list.push(name)
        }
      })
    })
    return list
  }, [selectedGroups])

  // Đối chiếu dị ứng từ hồ sơ gia đình theo từng nhóm nguyên liệu
  const groupAllergiesMap = useMemo(() => {
    const map = {}
    INGREDIENT_GROUPS.forEach(grp => {
      map[grp.id] = getGroupAllergyWarnings(grp, members)
    })
    return map
  }, [members])

  const hasIngredientFilters = selectedGroups.length > 0 || selectedIngredients.length > 0

  const hasClientSideFilters =
    hasIngredientFilters ||
    timeRange === '15-30' ||
    timeRange === '30-60' ||
    timeRange === 'over60' ||
    difficulty !== 'all' ||
    need !== 'all' ||
    sortBy !== 'relevant'

  // Khi lọc theo tên/thời gian/nhu cầu vẫn đẩy `q` lên Server thu hẹp toàn kho 2.496+ món;
  // chỉ bỏ `q` khỏi SQL khi người dùng đang lọc theo nhiều nguyên liệu để khớp cả trong `rawIngredients`.
  useEffect(() => {
    let active = true
    const selectedTimeObj = TIME_RANGES.find(t => t.id === timeRange)
    const serverParams = {
      q: debouncedQ && !hasIngredientFilters ? debouncedQ : undefined,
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
  }, [debouncedQ, dishTypeId, methodId, timeRange, page, hasClientSideFilters, hasIngredientFilters, registerDishInCache, reloadTick])

  const ingredientSuggestions = useMemo(() => {
    const base = apiIngredients.length > 0 ? apiIngredients : FALLBACK_INGREDIENTS
    const qLower = ingSearch.trim().toLowerCase()
    const filtered = qLower ? base.filter(name => name.toLowerCase().includes(qLower)) : base
    return filtered.slice(0, 14)
  }, [apiIngredients, ingSearch])

  const processedResults = useMemo(() => {
    const sourcePool = usingFallback ? fallbackDishes : rawApiItems

    let filtered = sourcePool.filter(dish => {
      if (usingFallback) {
        if (dishTypeId !== 'all') {
          const dt = apiDishTypes.find(d => String(d.dish_type_id) === dishTypeId)
          const mappedGroup = dt ? DISH_TYPE_TO_UI_GROUP[dt.dish_type_name] : null
          if (dish.dish_type_id && Number(dish.dish_type_id) !== Number(dishTypeId)) return false
          if (!dish.dish_type_id && mappedGroup && dish.type !== mappedGroup) return false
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
        extraQuery: hasIngredientFilters || usingFallback ? debouncedQ : '',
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
    hasIngredientFilters,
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
    if (!usingFallback) setLoading(true)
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
  }, [usingFallback])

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
    if (!usingFallback) setLoading(true)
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

  const spotlightDish = processedResults.items[0] || fallbackDishes[0]

  return (
    <section id="page-recipes" className="exp-page">
      {/* ── KHU VỰC 1: HERO BANNER GRADIENT ẤM + KEN BURNS + PARALLAX + SPOTLIGHT ── */}
      <section
        className="exp-hero"
        aria-label="Tìm kiếm và khám phá món ăn"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="dm-hero-parallax" style={parallaxStyle} aria-hidden="true">
          <img
            src={heroKitchenPhoto}
            alt="Bàn ăn gia đình Việt Nam với thịt kho tàu, canh chua và rau xanh tươi"
            className="exp-hero-bg dm-hero-kenburns"
            loading="eager"
          />
        </div>
        <div className="exp-hero-scrim" aria-hidden="true" />

        <div className="exp-hero-content">
          <span className="exp-hero-badge dm-stagger-1">KHO CÔNG THỨC BẾP VIỆT</span>
          <h1 className="dm-stagger-2">Tìm cảm hứng cho bữa cơm hôm nay</h1>
          <p className="dm-stagger-3">
            Hơn {totalRecipesCount.toLocaleString('vi-VN')} công thức món ngon dễ nấu, phân loại rõ ràng theo nguyên liệu, thời gian và khẩu vị gia đình.
          </p>

          <form
            className="exp-hero-search dm-stagger-4"
            onSubmit={e => {
              e.preventDefault()
              setPage(1)
              scrollToElement('explore-results')
            }}
          >
            <Search size={17} strokeWidth={2} className="exp-hero-search-ico" aria-hidden="true" />
            <input
              id="catalogSearch"
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder={heroPlaceholder}
              aria-label="Tìm kiếm món ăn hoặc nguyên liệu"
            />
            {query && (
              <button
                type="button"
                className="exp-hero-clear"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => {
                  setQuery('')
                  setDebouncedQ('')
                  setPage(1)
                }}
              >
                <X size={14} strokeWidth={2.2} />
              </button>
            )}
            <button type="submit" className="exp-hero-cta">
              Tìm món
            </button>
          </form>
        </div>

        {spotlightDish && (
          <button
            type="button"
            className="dm-hero-spotlight"
            onClick={() => onShowRecipe && onShowRecipe(spotlightDish.id)}
            title="Mở công thức món đang nổi bật"
          >
            <span className="dm-hero-spotlight-ico" aria-hidden="true">
              <Sprout size={15} strokeWidth={2.1} />
            </span>
            <span className="dm-hero-spotlight-copy">
              <span className="dm-hero-spotlight-label">
                Gợi ý nổi bật · {spotlightDish.time || 20} phút
              </span>
              <strong className="dm-hero-spotlight-title">
                {stripDishEmoji(spotlightDish.name)}
              </strong>
            </span>
          </button>
        )}
      </section>

      {/* ── KHU VỰC 2: CHỌN NGUYÊN LIỆU GỌN + SUB-CHIPS + CẢNH BÁO DỊ ỨNG GIA ĐÌNH ── */}
      <section id="explore-ingredients" className="exp-section" aria-labelledby="ing-heading">
        <div className="exp-sec-head exp-sec-head--compact">
          <div>
            <span className="exp-eyebrow">CHỌN TỪ TỦ LẠNH</span>
            <h3 id="ing-heading">Bạn đang có gì trong căn bếp?</h3>
          </div>
          {hasIngredientFilters && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setSelectedGroups([])
                setSelectedIngredients([])
                setPage(1)
              }}
            >
              Bỏ chọn tất cả ({selectedGroups.length + selectedIngredients.length})
            </button>
          )}
        </div>

        <div className="exp-ing-grid" role="group" aria-label="Nhóm nguyên liệu sẵn có">
          {INGREDIENT_GROUPS.map(grp => {
            const isSelected = selectedGroups.includes(grp.id)
            const warnings = groupAllergiesMap[grp.id] || []
            const allergyTooltip = warnings.map(w => `${w.memberName} dị ứng: ${w.allergy}`).join(' • ')
            return (
              <button
                key={grp.id}
                type="button"
                aria-pressed={isSelected}
                className={`exp-ing-tile${isSelected ? ' is-selected' : ''}`}
                onClick={() => toggleGroup(grp.id)}
              >
                <img
                  src={grp.photo}
                  alt=""
                  loading="lazy"
                  onError={e => {
                    e.currentTarget.onerror = null
                    e.currentTarget.src = grp.fallbackPhoto
                  }}
                />
                <div className="exp-ing-scrim" aria-hidden="true" />
                {warnings.length > 0 && (
                  <span className="exp-ing-allergy" title={allergyTooltip}>
                    <AlertTriangle size={10} strokeWidth={2.4} aria-hidden="true" />
                    <span>{warnings[0].allergy}</span>
                  </span>
                )}
                {isSelected && (
                  <span className="exp-ing-check" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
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

        {selectedGroups.length > 0 && (
          <div className="exp-subing-bar" role="region" aria-label="Nguyên liệu chi tiết theo nhóm đã chọn">
            <div className="exp-subing-top">
              <span className="exp-subing-status">
                Tìm thấy <strong>{processedResults.totalItems.toLocaleString('vi-VN')}</strong> công thức phù hợp với nguyên liệu bạn có
              </span>
              <button
                type="button"
                className="exp-clear-link"
                onClick={() => {
                  setSelectedGroups([])
                  setSelectedIngredients([])
                  setPage(1)
                }}
              >
                Bỏ chọn tất cả
              </button>
            </div>
            <div className="exp-subing-chips">
              {activeSubIngredients.map(name => {
                const isSubActive = selectedIngredients.includes(name)
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={isSubActive}
                    className={`exp-subing-chip${isSubActive ? ' is-active' : ''}`}
                    onClick={() => toggleIngredient(name)}
                  >
                    {isSubActive ? `${name} ×` : `+ ${name}`}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* ── KHU VỰC 3: KHO CÔNG THỨC — BỘ LỌC ACCORDION & LƯỚI 12 MÓN ĐỒNG NHẤT ── */}
      <div id="explore-results" className="exp-workspace">
        <div className="exp-mobile-bar">
          <button
            type="button"
            className="exp-mobile-filter-btn"
            onClick={() => setMobileFilterOpen(v => !v)}
          >
            <SlidersHorizontal size={15} strokeWidth={2} />
            Bộ lọc {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
          </button>
          <span className="exp-count-label">{processedResults.totalItems.toLocaleString('vi-VN')} kết quả</span>
        </div>

        {/* Cột trái: Accordion Filter Sidebar (bỏ ô tìm kiếm lặp, thêm badge đếm số lọc mỗi nhóm) */}
        <aside className={`exp-filter-rail${mobileFilterOpen ? ' is-open' : ''}`} aria-label="Bộ lọc món ăn">
          <div className="exp-rail-mobile-head">
            <strong>Bộ lọc món ăn</strong>
            <button type="button" aria-label="Đóng bộ lọc" onClick={() => setMobileFilterOpen(false)}>
              <X size={18} />
            </button>
          </div>

          <div className="exp-rail-head-desktop">
            <span>BỘ LỌC</span>
            {hasAnyFilter && (
              <button type="button" className="exp-clear-link" onClick={resetAllFilters}>
                Xóa tất cả
              </button>
            )}
          </div>

          {/* 1. Loại món */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.type}
              onClick={() => toggleAccordion('type')}
            >
              <span>
                Loại món ăn
                {dishTypeId !== 'all' && <em className="exp-acc-badge">1</em>}
              </span>
              <ChevronDown size={15} className={openAccordions.type ? 'is-open' : ''} />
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

          {/* 2. Thời gian chế biến */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.time}
              onClick={() => toggleAccordion('time')}
            >
              <span>
                Thời gian chế biến
                {timeRange !== 'all' && <em className="exp-acc-badge">1</em>}
              </span>
              <ChevronDown size={15} className={openAccordions.time ? 'is-open' : ''} />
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

          {/* 3. Cách chế biến */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.method}
              onClick={() => toggleAccordion('method')}
            >
              <span>
                Cách chế biến
                {methodId !== 'all' && <em className="exp-acc-badge">1</em>}
              </span>
              <ChevronDown size={15} className={openAccordions.method ? 'is-open' : ''} />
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

          {/* 4. Nguyên liệu chi tiết */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.ingredients}
              onClick={() => toggleAccordion('ingredients')}
            >
              <span>
                Nguyên liệu chi tiết
                {selectedIngredients.length > 0 && <em className="exp-acc-badge">{selectedIngredients.length}</em>}
              </span>
              <ChevronDown size={15} className={openAccordions.ingredients ? 'is-open' : ''} />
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
                {selectedIngredients.length > 0 && (
                  <div className="exp-ing-selected-row">
                    {selectedIngredients.map(name => (
                      <button
                        key={name}
                        type="button"
                        className="exp-mini-chip is-active"
                        onClick={() => toggleIngredient(name)}
                      >
                        {name} ×
                      </button>
                    ))}
                  </div>
                )}
                <div className="exp-ing-pills-wrap">
                  {ingredientSuggestions
                    .filter(name => !selectedIngredients.includes(name))
                    .map(name => (
                      <button
                        key={name}
                        type="button"
                        className="exp-mini-chip"
                        onClick={() => toggleIngredient(name)}
                      >
                        + {name}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* 5. Độ khó */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.difficulty}
              onClick={() => toggleAccordion('difficulty')}
            >
              <span>
                Độ khó
                {difficulty !== 'all' && <em className="exp-acc-badge">1</em>}
              </span>
              <ChevronDown size={15} className={openAccordions.difficulty ? 'is-open' : ''} />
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

          {/* 6. Nhu cầu ăn uống */}
          <div className="exp-acc-item">
            <button
              type="button"
              className="exp-acc-trigger"
              aria-expanded={openAccordions.need}
              onClick={() => toggleAccordion('need')}
            >
              <span>
                Nhu cầu ăn uống
                {need !== 'all' && <em className="exp-acc-badge">1</em>}
              </span>
              <ChevronDown size={15} className={openAccordions.need ? 'is-open' : ''} />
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

          {mobileFilterOpen && (
            <button
              type="button"
              className="primary exp-mobile-apply"
              onClick={() => setMobileFilterOpen(false)}
            >
              Xem {processedResults.totalItems.toLocaleString('vi-VN')} kết quả
            </button>
          )}
        </aside>

        {/* Cột phải: Kết quả "Món ngon dành cho bạn" */}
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
              Đang lọc &amp; sắp xếp trên tập {rawApiItems.length} công thức thực tế từ máy chủ cho các tiêu chí nâng cao.
            </p>
          )}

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
                <div key={idx} className="exp-skeleton-card">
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

                  return (
                    <article
                      key={dish.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Xem công thức ${cleanName}`}
                      className="exp-card"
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

      {/* ── KHU VỰC 4: 3 BỘ SƯU TẬP CHỦ ĐỀ NỔI BẬT ── */}
      <section className="exp-section exp-collections-sec" aria-labelledby="col-heading">
        <div className="exp-sec-head exp-sec-head--compact">
          <div>
            <span className="exp-eyebrow">BỘ SƯU TẬP CHỦ ĐỀ</span>
            <h3 id="col-heading">Cảm hứng cho từng bữa cơm nhà</h3>
          </div>
        </div>

        <div className="exp-col-grid exp-col-grid--three">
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
