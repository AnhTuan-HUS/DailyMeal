/**
 * @file pages/RecipesPage.jsx
 * @description Trang Khám phá món ăn (Interactive Food Explorer — Eldorado Stone Editorial × DailyMeal).
 * Tinh gọn chiều cao Hero & nhóm nguyên liệu để người dùng tiếp cận nhanh kho công thức,
 * đồng nhất lưới 12 thẻ món ăn chuẩn xác và tối ưu trải nghiệm bộ lọc Accordion.
 */
import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  AlertTriangle,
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
import heroKitchenPhoto from '@/assets/recipes-hero-kitchen.jpg'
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
  recipesApi,
} from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { useHeroParallax } from '@/utils/useHeroMotion'

const PAGE_LIMIT = 12

/**
 * 6 nhóm nguyên liệu chính và danh sách nguyên liệu con có thật trong CSDL (2.496 công thức DailyMeal).
 * Mỗi nguyên liệu con có `label` (hiển thị) và `query` (từ khóa truy vấn trực tiếp trên API `/api/v1/recipes`).
 */
const INGREDIENT_GROUPS = [
  {
    id: 'meat',
    label: 'Thịt',
    sub: 'Gà, bò, sườn, ba chỉ',
    photo: ingMeatPhoto,
    fallbackPhoto: ingMeatPhoto,
    keywords: ['thịt', 'ba chỉ', 'bò', 'gà', 'heo', 'lợn', 'sườn', 'chân giò', 'vịt'],
    serverQueries: ['gà', 'bò', 'sườn', 'ba chỉ', 'thịt heo', 'thịt băm', 'vịt'],
    subIngredients: [
      { label: 'Gà', query: 'gà' },
      { label: 'Thịt bò', query: 'bò' },
      { label: 'Sườn', query: 'sườn' },
      { label: 'Thịt ba chỉ', query: 'ba chỉ' },
      { label: 'Cánh gà', query: 'cánh gà' },
      { label: 'Thịt băm', query: 'thịt băm' },
      { label: 'Thịt heo', query: 'thịt heo' },
      { label: 'Đùi gà', query: 'đùi gà' },
      { label: 'Ức gà', query: 'ức gà' },
      { label: 'Chân gà', query: 'chân gà' },
      { label: 'Thịt vịt', query: 'vịt' },
      { label: 'Chân giò', query: 'chân giò' },
    ],
  },
  {
    id: 'fish',
    label: 'Cá',
    sub: 'Cá thu, cá nục, cá hồi',
    photo: ingFishPhoto,
    fallbackPhoto: ingFishPhoto,
    keywords: ['cá', 'chả cá'],
    // Truy vấn theo các loại cá & món cá thực tế trong CSDL để tránh `ILIKE '%cá%'` bị ngập bởi "Cánh gà"
    serverQueries: [
      'cá thu',
      'cá nục',
      'cá diêu hồng',
      'cá hồi',
      'cá rô',
      'cá cơm',
      'cá lóc',
      'cá trắm',
      'cá basa',
      'cá ngừ',
      'cá chép',
      'cá bống',
      'cá trê',
      'chả cá',
      'cá kho',
      'canh cá',
      'cá chiên',
      'cá nướng',
      'cá hấp',
      'cá sốt',
    ],
    subIngredients: [
      { label: 'Chả cá', query: 'chả cá' },
      { label: 'Cá thu', query: 'cá thu' },
      { label: 'Cá nục', query: 'cá nục' },
      { label: 'Cá diêu hồng', query: 'cá diêu hồng' },
      { label: 'Cá hồi', query: 'cá hồi' },
      { label: 'Cá rô', query: 'cá rô' },
      { label: 'Cá cơm', query: 'cá cơm' },
      { label: 'Cá lóc', query: 'cá lóc' },
      { label: 'Cá trắm', query: 'cá trắm' },
      { label: 'Cá basa', query: 'cá basa' },
      { label: 'Cá ngừ', query: 'cá ngừ' },
      { label: 'Cá chép', query: 'cá chép' },
      { label: 'Cá bống', query: 'cá bống' },
      { label: 'Cá trê', query: 'cá trê' },
    ],
  },
  {
    id: 'egg',
    label: 'Trứng',
    sub: 'Trứng cút, trứng gà, muối',
    photo: ingEggPhoto,
    fallbackPhoto: ingEggPhoto,
    keywords: ['trứng', 'trứng gà', 'trứng vịt', 'trứng cút', 'trứng muối', 'trứng bắc thảo'],
    serverQueries: ['trứng'],
    subIngredients: [
      { label: 'Trứng cút', query: 'trứng cút' },
      { label: 'Trứng gà', query: 'trứng gà' },
      { label: 'Trứng muối', query: 'trứng muối' },
      { label: 'Trứng vịt', query: 'trứng vịt' },
      { label: 'Trứng bắc thảo', query: 'trứng bắc thảo' },
    ],
  },
  {
    id: 'veggie',
    label: 'Rau củ',
    sub: 'Cà chua, nấm, cà rốt, măng',
    photo: ingVeggiePhoto,
    fallbackPhoto: ingVeggiePhoto,
    keywords: ['rau', 'cải', 'cà chua', 'bí', 'bầu', 'mướp', 'cà rốt', 'khoai', 'nấm', 'măng', 'dưa leo', 'su su', 'su hào', 'khổ qua', 'cà tím'],
    serverQueries: ['cà chua', 'nấm', 'cà rốt', 'măng', 'khoai tây', 'rau muống', 'dưa leo', 'bông cải', 'bí đỏ'],
    subIngredients: [
      { label: 'Cà chua', query: 'cà chua' },
      { label: 'Nấm', query: 'nấm' },
      { label: 'Cà rốt', query: 'cà rốt' },
      { label: 'Măng', query: 'măng' },
      { label: 'Khoai tây', query: 'khoai tây' },
      { label: 'Dưa leo', query: 'dưa leo' },
      { label: 'Rau muống', query: 'rau muống' },
      { label: 'Bông cải', query: 'bông cải' },
      { label: 'Bầu', query: 'bầu' },
      { label: 'Bí đỏ', query: 'bí đỏ' },
      { label: 'Cà tím', query: 'cà tím' },
      { label: 'Cải thìa', query: 'cải thìa' },
      { label: 'Su su', query: 'su su' },
      { label: 'Khổ qua', query: 'khổ qua' },
      { label: 'Mướp', query: 'mướp' },
      { label: 'Su hào', query: 'su hào' },
      { label: 'Cải thảo', query: 'cải thảo' },
      { label: 'Mồng tơi', query: 'mồng tơi' },
      { label: 'Bí xanh', query: 'bí xanh' },
    ],
  },
  {
    id: 'seafood',
    label: 'Hải sản',
    sub: 'Tôm, cua, mực, hàu',
    photo: ingSeafoodPhoto,
    fallbackPhoto: ingSeafoodPhoto,
    keywords: ['hải sản', 'tôm', 'mực', 'cua', 'ghẹ', 'nghêu', 'ngao', 'sò', 'hàu', 'bạch tuộc', 'ốc'],
    serverQueries: ['tôm', 'cua', 'mực', 'hàu', 'bạch tuộc', 'ốc', 'sò', 'ngao'],
    subIngredients: [
      { label: 'Tôm', query: 'tôm' },
      { label: 'Cua', query: 'cua' },
      { label: 'Mực', query: 'mực' },
      { label: 'Hàu', query: 'hàu' },
      { label: 'Bạch tuộc', query: 'bạch tuộc' },
      { label: 'Ốc', query: 'ốc' },
      { label: 'Sò', query: 'sò' },
      { label: 'Ngao', query: 'ngao' },
    ],
  },
  {
    id: 'legumes',
    label: 'Đậu & Hạt',
    sub: 'Đậu hũ, mè, đậu phộng, sen',
    photo: ingLegumesPhoto,
    fallbackPhoto: ingLegumesPhoto,
    keywords: ['đậu hũ', 'đậu phụ', 'đậu phộng', 'đậu xanh', 'đậu đen', 'đậu đỏ', 'đậu cô ve', 'đậu đũa', 'lạc', 'hạt sen', 'vừng', 'mè'],
    serverQueries: ['đậu hũ', 'đậu phụ', 'mè', 'đậu phộng', 'hạt sen', 'đậu xanh', 'vừng', 'đậu đen', 'đậu đỏ'],
    subIngredients: [
      { label: 'Đậu hũ', query: 'đậu hũ' },
      { label: 'Mè / Vừng', query: 'mè' },
      { label: 'Đậu phụ', query: 'đậu phụ' },
      { label: 'Đậu phộng', query: 'đậu phộng' },
      { label: 'Hạt sen', query: 'hạt sen' },
      { label: 'Đậu xanh', query: 'đậu xanh' },
      { label: 'Vừng', query: 'vừng' },
      { label: 'Đậu đen', query: 'đậu đen' },
      { label: 'Đậu đỏ', query: 'đậu đỏ' },
      { label: 'Đậu cô ve', query: 'đậu cô ve' },
    ],
  },
]

const TIME_RANGES = [
  { id: 'all', label: 'Mọi thời gian', maxApi: undefined },
  { id: 'under15', label: 'Dưới 15 phút', min: 0, max: 15, maxApi: 15 },
  { id: '15-30', label: '16 – 30 phút', min: 16, max: 30, maxApi: 30 },
  { id: '30-60', label: '31 – 60 phút', min: 31, max: 60, maxApi: 60 },
  { id: 'over60', label: 'Trên 60 phút', min: 61, max: Infinity, maxApi: undefined },
]

/** Chuẩn hóa tên món không dấu, gộp khoảng trắng để nhận diện chính xác khi tìm đúng tên món ăn. */
function normalizeExactName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim()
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

/** Biểu thức nhận diện chữ cái / chữ số Unicode (bao gồm đầy đủ ký tự có dấu tiếng Việt). */
const VI_WORD_CHAR_RE = /[\p{L}\p{N}]/u

/**
 * Kiểm tra cụm từ `phrase` xuất hiện như một TỪ / CỤM TỪ ĐỘC LẬP trong `text` (không khớp nhầm từ ghép/tiền tố).
 * Ví dụ: `"cá"` chỉ khớp `"Cá lóc kho tộ"`, `"Canh chua cá"` — tuyệt đối KHÔNG khớp `"Cánh gà"`;
 * `"mè"` không khớp `"mềm"`; `"ốc"` không khớp `"tốc"`, `"bốc"`.
 */
function containsWholePhrase(text, phrase) {
  const hay = String(text || '').toLowerCase()
  const needle = String(phrase || '').toLowerCase().trim()
  if (!needle) return true

  let pos = hay.indexOf(needle)
  while (pos !== -1) {
    const prev = pos > 0 ? hay[pos - 1] : ''
    const next = pos + needle.length < hay.length ? hay[pos + needle.length] : ''
    const leftBoundary = !prev || !VI_WORD_CHAR_RE.test(prev)
    const rightBoundary = !next || !VI_WORD_CHAR_RE.test(next)
    if (leftBoundary && rightBoundary) return true
    pos = hay.indexOf(needle, pos + 1)
  }
  return false
}

/** Kiểm tra món ăn có thuộc nguyên liệu/nhóm nguyên liệu theo ranh giới từ tiếng Việt chính xác trên tên món. */
function matchesWholeKeywords(dish, keywords) {
  const cleanName = stripDishEmoji(dish?.name || '').toLowerCase()
  return keywords.some(kw => containsWholePhrase(cleanName, kw))
}

/**
 * Kiểm tra món ăn có chứa nguyên liệu `query` (khớp nguyên từ trên tên món HOẶC trong danh sách nguyên liệu thật của công thức).
 * Dùng cho bộ lọc nhiều nguyên liệu chi tiết (chọn nhiều nguyên liệu cùng lúc -> món phải chứa TẤT CẢ các nguyên liệu đã chọn).
 */
function dishContainsIngredient(dish, query) {
  const cleanName = stripDishEmoji(dish?.name || '').toLowerCase()
  if (containsWholePhrase(cleanName, query)) return true
  if (Array.isArray(dish?.rawIngredients)) {
    return dish.rawIngredients.some(ri => containsWholePhrase(ri?.ingredient_name || '', query))
  }
  if (Array.isArray(dish?.ingredients)) {
    return dish.ingredients.some(ing => containsWholePhrase(String(ing || ''), query))
  }
  return false
}

function matchesAllClientFilters(dish, { selectedGroup, selectedIngredient, multiIngredients, timeRange, extraQuery }) {
  const cleanName = stripDishEmoji(dish?.name || '').toLowerCase()
  const hay = getDishSearchHaystack(dish)
  const mins = Number(dish?.time) || 20

  if (extraQuery && !hay.includes(extraQuery.toLowerCase())) {
    return false
  }

  // Kiểm tra nghiêm ngặt theo ranh giới từ tiếng Việt trên tên món cho dải 6 nhóm nguyên liệu phía trên
  if (selectedIngredient?.query) {
    if (!containsWholePhrase(cleanName, selectedIngredient.query)) return false
  } else if (selectedGroup) {
    const grp = INGREDIENT_GROUPS.find(g => g.id === selectedGroup)
    if (grp && !matchesWholeKeywords(dish, grp.keywords)) return false
  }

  // Bộ lọc nhiều nguyên liệu chi tiết (trong hộp thoại Bộ lọc): món ăn phải chứa TẤT CẢ các nguyên liệu đã chọn
  if (Array.isArray(multiIngredients) && multiIngredients.length > 0) {
    const hasAllSelected = multiIngredients.every(item => dishContainsIngredient(dish, item.query))
    if (!hasAllSelected) return false
  }

  if (timeRange !== 'all') {
    const range = TIME_RANGES.find(r => r.id === timeRange)
    if (range) {
      if (range.min !== undefined && mins < range.min) return false
      if (range.max !== undefined && range.max !== Infinity && mins > range.max) return false
    }
  }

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
  const { parallaxStyle, handleMouseMove, handleMouseLeave } = useHeroParallax()

  const [query, setQuery] = useState(initialQuery)
  const [debouncedQ, setDebouncedQ] = useState(initialQuery.trim())
  const [dishTypeId, setDishTypeId] = useState('all')
  const [methodId, setMethodId] = useState('all')
  const [timeRange, setTimeRange] = useState('all')
  // Dải 6 nhóm phía trên: chọn đơn 1 nhóm chính + 1 nguyên liệu con
  const [selectedGroup, setSelectedGroup] = useState(null)
  const [selectedIngredient, setSelectedIngredient] = useState(null)
  // Bộ lọc nâng cao (mở từ nút "Bộ lọc"): chọn NHIỀU nguyên liệu chi tiết để lọc món có tất cả nguyên liệu đó
  const [multiIngredients, setMultiIngredients] = useState([])
  const [ingSearch, setIngSearch] = useState('')
  const [page, setPage] = useState(1)

  const [filterPanelOpen, setFilterPanelOpen] = useState(false)
  const [openAccordions, setOpenAccordions] = useState({
    type: true,
    time: false,
    method: false,
    ingredients: true,
  })

  const [apiDishTypes, setApiDishTypes] = useState([])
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

    return () => {
      active = false
    }
  }, [])

  // Đóng hộp thoại Bộ lọc khi nhấn phím Escape
  useEffect(() => {
    if (!filterPanelOpen) return undefined
    const onKey = e => {
      if (e.key === 'Escape') setFilterPanelOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [filterPanelOpen])

  // Danh sách nguyên liệu con theo đúng 1 nhóm nguyên liệu chính đang được chọn
  const activeGroupObj = useMemo(
    () => (selectedGroup ? INGREDIENT_GROUPS.find(g => g.id === selectedGroup) || null : null),
    [selectedGroup]
  )
  const activeSubIngredients = useMemo(
    () => (activeGroupObj ? activeGroupObj.subIngredients : []),
    [activeGroupObj]
  )

  // Đối chiếu dị ứng từ hồ sơ gia đình theo từng nhóm nguyên liệu
  const groupAllergiesMap = useMemo(() => {
    const map = {}
    INGREDIENT_GROUPS.forEach(grp => {
      map[grp.id] = getGroupAllergyWarnings(grp, members)
    })
    return map
  }, [members])

  const hasMultiIngredients = multiIngredients.length > 0
  const hasIngredientFilters = Boolean(selectedGroup || selectedIngredient || hasMultiIngredients)
  // Chỉ dùng truy vấn đa từ khóa khi chọn cả nhóm (chưa chọn nguyên liệu con)
  const needsGroupMultiQuery = Boolean(selectedGroup && !selectedIngredient && !hasMultiIngredients)

  // Luôn bật lọc client chuẩn nguyên từ khi chọn nhóm/nguyên liệu hoặc lọc khoảng thời gian
  const hasClientSideFilters =
    hasIngredientFilters ||
    timeRange === '15-30' ||
    timeRange === '30-60' ||
    timeRange === 'over60'

  const needsDeepPool =
    !hasIngredientFilters && (timeRange === 'over60' || timeRange === '30-60')

  // Truy vấn trực tiếp trên toàn kho 2.496+ công thức và lọc nghiêm ngặt theo nguyên từ tiếng Việt
  useEffect(() => {
    let active = true
    const selectedTimeObj = TIME_RANGES.find(t => t.id === timeRange)
    const baseParams = {
      dish_type_id: dishTypeId !== 'all' ? Number(dishTypeId) : undefined,
      cooking_method_id: methodId !== 'all' ? Number(methodId) : undefined,
      max_cook_time: selectedTimeObj?.maxApi,
    }

    setLoading(true)

    const dedupeItems = chunks => {
      const seen = new Map()
      chunks.flat().forEach(item => {
        if (item?.id != null && !seen.has(item.id)) {
          seen.set(item.id, item)
        }
      })
      const merged = Array.from(seen.values())
      return {
        items: merged,
        meta: { page: 1, limit: merged.length, total_items: merged.length, total_pages: 1 },
      }
    }

    let fetchPromise
    if (hasMultiIngredients) {
      // Khi chọn nhiều nguyên liệu chi tiết: truy vấn song song theo từng nguyên liệu đã chọn
      // rồi giữ lại các món ăn chứa ĐỒNG THỜI tất cả nguyên liệu đã chọn (cả tên món lẫn bảng nguyên liệu).
      const queries = [...new Set(multiIngredients.map(i => i.query).filter(Boolean))].slice(0, 4)
      const tasks = queries.flatMap((kw, idx) =>
        (idx === 0 ? [1, 2, 3] : [1, 2]).map(p =>
          recipesApi
            .list({ ...baseParams, q: kw, page: p, limit: 100 })
            .then(res => res.items || [])
            .catch(() => [])
        )
      )
      fetchPromise = Promise.all(tasks).then(dedupeItems)
    } else if (needsGroupMultiQuery && activeGroupObj) {
      fetchPromise = Promise.all(
        activeGroupObj.serverQueries.map(kw =>
          recipesApi
            .list({ ...baseParams, q: kw, page: 1, limit: 100 })
            .then(res => res.items || [])
            .catch(() => [])
        )
      ).then(dedupeItems)
    } else if (selectedIngredient?.query) {
      fetchPromise = Promise.all([1, 2].map(p =>
        recipesApi
          .list({ ...baseParams, q: selectedIngredient.query, page: p, limit: 100 })
          .then(res => res.items || [])
          .catch(() => [])
      )).then(dedupeItems)
    } else if (needsDeepPool) {
      fetchPromise = Promise.all([1, 2, 3].map(p =>
        recipesApi
          .list({ ...baseParams, q: debouncedQ || undefined, page: p, limit: 100 })
          .then(res => res.items || [])
          .catch(() => [])
      )).then(dedupeItems)
    } else {
      fetchPromise = recipesApi.list({
        ...baseParams,
        q: debouncedQ || undefined,
        page: hasClientSideFilters ? 1 : page,
        limit: hasClientSideFilters ? 100 : PAGE_LIMIT,
      })
    }

    fetchPromise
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
  }, [
    debouncedQ,
    dishTypeId,
    methodId,
    timeRange,
    page,
    hasClientSideFilters,
    hasMultiIngredients,
    multiIngredients,
    needsGroupMultiQuery,
    needsDeepPool,
    activeGroupObj,
    selectedIngredient,
    registerDishInCache,
    reloadTick,
  ])

  // Lọc danh sách nguyên liệu chi tiết theo từ khóa tìm kiếm trong hộp thoại Bộ lọc (chia theo đúng 6 nhóm)
  const filteredIngredientGroups = useMemo(() => {
    const qNorm = normalizeExactName(ingSearch)
    return INGREDIENT_GROUPS.map(grp => ({
      id: grp.id,
      label: grp.label,
      items: qNorm
        ? grp.subIngredients.filter(
            item =>
              normalizeExactName(item.label).includes(qNorm) ||
              normalizeExactName(item.query).includes(qNorm) ||
              normalizeExactName(grp.label).includes(qNorm)
          )
        : grp.subIngredients,
    })).filter(grp => grp.items.length > 0)
  }, [ingSearch])

  const processedResults = useMemo(() => {
    const sourcePool = usingFallback ? fallbackDishes : rawApiItems

    const filtered = sourcePool.filter(dish => {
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
        selectedGroup,
        selectedIngredient,
        multiIngredients,
        timeRange,
        extraQuery: hasIngredientFilters || usingFallback ? debouncedQ : '',
      })
    })

    // Khi người dùng tìm đúng chính xác tên một món ăn (VD: "Cánh gà chiên giòn"),
    // chỉ trả về đúng món ăn đó; còn nếu tìm từ khóa chung (VD: "gà") thì hiển thị toàn bộ món khớp.
    const exactNeedle = normalizeExactName(debouncedQ)
    if (exactNeedle && !hasIngredientFilters) {
      const exactMatches = filtered.filter(
        dish => normalizeExactName(stripDishEmoji(dish?.name || '')) === exactNeedle
      )
      if (exactMatches.length > 0) {
        return {
          items: exactMatches,
          totalItems: exactMatches.length,
          totalPages: 1,
          currentPage: 1,
        }
      }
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
    selectedGroup,
    selectedIngredient,
    multiIngredients,
    timeRange,
    hasClientSideFilters,
    hasIngredientFilters,
    debouncedQ,
    page,
    meta,
  ])

  // Số bộ lọc đang bật trong hộp thoại Bộ lọc (Loại món + Thời gian + Cách nấu + Nguyên liệu chi tiết)
  const panelFilterCount =
    (dishTypeId !== 'all' ? 1 : 0) +
    (methodId !== 'all' ? 1 : 0) +
    (timeRange !== 'all' ? 1 : 0) +
    multiIngredients.length

  const activeFilterCount =
    (debouncedQ ? 1 : 0) +
    panelFilterCount +
    (selectedGroup ? 1 : 0) +
    (selectedIngredient ? 1 : 0)

  const hasAnyFilter = activeFilterCount > 0

  const resetAllFilters = useCallback(() => {
    if (!usingFallback) setLoading(true)
    setQuery('')
    setDebouncedQ('')
    setDishTypeId('all')
    setMethodId('all')
    setTimeRange('all')
    setSelectedGroup(null)
    setSelectedIngredient(null)
    setMultiIngredients([])
    setIngSearch('')
    setPage(1)
  }, [usingFallback])

  const resetPanelFilters = useCallback(() => {
    setDishTypeId('all')
    setMethodId('all')
    setTimeRange('all')
    setMultiIngredients([])
    setIngSearch('')
    setPage(1)
  }, [])

  /** Chỉ cho phép chọn duy nhất 1 nhóm trong 6 nhóm chính; đổi nhóm sẽ tự xóa nguyên liệu con cũ. */
  function toggleGroup(groupId) {
    setPage(1)
    setSelectedIngredient(null)
    setSelectedGroup(prev => (prev === groupId ? null : groupId))
  }

  /** Chỉ cho phép chọn duy nhất 1 nguyên liệu con trong dải 6 nhóm phía trên. */
  function toggleIngredient(item) {
    const normalized =
      typeof item === 'string' ? { label: item, query: item.toLowerCase() } : item
    setPage(1)
    setSelectedIngredient(prev => (prev?.label === normalized.label ? null : normalized))
  }

  /** Chọn / bỏ chọn NHIỀU nguyên liệu chi tiết trong hộp thoại Bộ lọc (lọc món chứa tất cả nguyên liệu đã chọn). */
  function toggleMultiIngredient(item) {
    setPage(1)
    setMultiIngredients(prev =>
      prev.some(x => x.label === item.label)
        ? prev.filter(x => x.label !== item.label)
        : [...prev, item]
    )
  }

  function toggleAccordion(key) {
    setOpenAccordions(prev => ({ ...prev, [key]: !prev[key] }))
  }

  function scrollToElement(id) {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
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

  // Chỉ hiển thị chip bộ lọc từ khóa & các tiêu chí đang bật từ nút Bộ lọc (không hiển thị chip của dải 6 nhóm phía trên)
  const activeChips = []
  if (debouncedQ) activeChips.push({ key: 'q', label: `Từ khóa: "${debouncedQ}"`, onRemove: () => { setQuery(''); setDebouncedQ(''); setPage(1) } })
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
  multiIngredients.forEach(item => {
    activeChips.push({
      key: `multi-${item.label}`,
      label: item.label,
      onRemove: () => toggleMultiIngredient(item),
    })
  })

  return (
    <section id="page-recipes" className="exp-page">
      {/* ── KHU VỰC 1: HERO BANNER GRADIENT ẤM + KEN BURNS + PARALLAX ── */}
      <section
        className="exp-hero"
        aria-label="Khám phá món ăn"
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
        </div>
      </section>

      {/* ── KHU VỰC 2: 6 NHÓM NGUYÊN LIỆU CHÍNH (CHỈ CHỌN 1) + NGUYÊN LIỆU CON THẬT TRONG DỰ ÁN (CHỈ CHỌN 1) ── */}
      <section id="explore-ingredients" className="exp-section" aria-label="Chọn nhóm nguyên liệu chính">
        <div className="exp-ing-grid" role="radiogroup" aria-label="Nhóm nguyên liệu chính">
          {INGREDIENT_GROUPS.map(grp => {
            const isSelected = selectedGroup === grp.id
            const warnings = groupAllergiesMap[grp.id] || []
            const allergyTooltip = warnings.map(w => `${w.memberName} dị ứng: ${w.allergy}`).join(' • ')
            return (
              <button
                key={grp.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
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

        {activeGroupObj && (
          <div className="exp-subing-bar" role="region" aria-label={`Nguyên liệu chi tiết trong nhóm ${activeGroupObj.label}`}>
            <div className="exp-subing-top">
              <span className="exp-subing-status">
                Tìm thấy <strong>{processedResults.totalItems.toLocaleString('vi-VN')}</strong> công thức
                {selectedIngredient
                  ? ` làm từ ${selectedIngredient.label}`
                  : ` thuộc nhóm ${activeGroupObj.label}`}
              </span>
              <button
                type="button"
                className="exp-clear-link"
                onClick={() => {
                  setSelectedGroup(null)
                  setSelectedIngredient(null)
                  setPage(1)
                }}
              >
                Bỏ chọn
              </button>
            </div>
            <div className="exp-subing-chips" role="radiogroup" aria-label="Chọn 1 nguyên liệu chi tiết">
              {activeSubIngredients.map(sub => {
                const isSubActive = selectedIngredient?.label === sub.label
                return (
                  <button
                    key={sub.label}
                    type="button"
                    role="radio"
                    aria-checked={isSubActive}
                    className={`exp-subing-chip${isSubActive ? ' is-active' : ''}`}
                    onClick={() => toggleIngredient(sub)}
                  >
                    {sub.label}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* ── KHU VỰC 3: KHO CÔNG THỨC FULL-WIDTH (ẢNH LỚN NHƯ TAB ĐÃ LƯU + NÚT BỘ LỌC KIỂU HÌNH 4) ── */}
      <div id="explore-results" className="exp-workspace exp-workspace--full">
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

              {/* Nút Bộ lọc thay thế hoàn toàn dropdown "Phù hợp nhất" (Hình 4) */}
              <button
                type="button"
                className={`exp-filter-trigger${panelFilterCount > 0 || filterPanelOpen ? ' is-active' : ''}`}
                aria-expanded={filterPanelOpen}
                aria-haspopup="dialog"
                onClick={() => setFilterPanelOpen(true)}
              >
                <span>Bộ lọc</span>
                {panelFilterCount > 0 && (
                  <span className="exp-filter-count">{panelFilterCount}</span>
                )}
                <SlidersHorizontal size={16} strokeWidth={2.1} aria-hidden="true" />
              </button>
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
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="exp-skeleton-card">
                  <div className="exp-skel-img" />
                  <div className="exp-skel-line exp-skel-line--sm" />
                  <div className="exp-skel-line exp-skel-line--lg" />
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
                          loading={idx < 8 ? 'eager' : 'lazy'}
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
                          <Heart size={22} strokeWidth={2} fill="currentColor" />
                        </button>
                      </div>

                      {/* Mô tả gọn nhẹ: chỉ hiển thị thời gian nấu bên trái và tên món bên dưới */}
                      <div className="exp-card-copy">
                        <div className="exp-card-top">
                          <span className="exp-card-meta">
                            <Clock size={11} strokeWidth={2} aria-hidden="true" />
                            {dish.time} phút
                          </span>
                        </div>
                        <h4 title={cleanName}>{cleanName}</h4>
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

      {/* ── HỘP THOẠI BỘ LỌC (4 TIÊU CHÍ: LOẠI MÓN, THỜI GIAN, CÁCH CHẾ BIẾN, NGUYÊN LIỆU CHI TIẾT CHỌN NHIỀU) ── */}
      {filterPanelOpen && (
        <div
          className="exp-fmodal-backdrop"
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget) setFilterPanelOpen(false)
          }}
        >
          <div className="exp-fmodal" role="dialog" aria-modal="true" aria-labelledby="exp-fmodal-title">
            <div className="exp-fmodal-head">
              <div className="exp-fmodal-title-wrap">
                <SlidersHorizontal size={18} strokeWidth={2.1} aria-hidden="true" />
                <h3 id="exp-fmodal-title">Bộ lọc món ăn</h3>
              </div>
              <button
                type="button"
                className="exp-fmodal-close"
                aria-label="Đóng bộ lọc"
                onClick={() => setFilterPanelOpen(false)}
              >
                <X size={18} strokeWidth={2.2} />
              </button>
            </div>

            <div className="exp-fmodal-body">
              {/* 1. Loại món ăn */}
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
                  <ChevronDown size={16} className={openAccordions.type ? 'is-open' : ''} />
                </button>
                {openAccordions.type && (
                  <div className="exp-fmodal-pills">
                    <button
                      type="button"
                      className={`exp-fmodal-pill${dishTypeId === 'all' ? ' is-active' : ''}`}
                      onClick={() => { setDishTypeId('all'); setPage(1) }}
                    >
                      Tất cả loại món
                    </button>
                    {apiDishTypes.map(dt => (
                      <button
                        key={dt.dish_type_id}
                        type="button"
                        className={`exp-fmodal-pill${dishTypeId === String(dt.dish_type_id) ? ' is-active' : ''}`}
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
                  <ChevronDown size={16} className={openAccordions.time ? 'is-open' : ''} />
                </button>
                {openAccordions.time && (
                  <div className="exp-fmodal-pills">
                    {TIME_RANGES.map(tr => (
                      <button
                        key={tr.id}
                        type="button"
                        className={`exp-fmodal-pill${timeRange === tr.id ? ' is-active' : ''}`}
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
                  <ChevronDown size={16} className={openAccordions.method ? 'is-open' : ''} />
                </button>
                {openAccordions.method && (
                  <div className="exp-fmodal-pills">
                    <button
                      type="button"
                      className={`exp-fmodal-pill${methodId === 'all' ? ' is-active' : ''}`}
                      onClick={() => { setMethodId('all'); setPage(1) }}
                    >
                      Mọi phương pháp
                    </button>
                    {COOKING_METHODS.map(cm => (
                      <button
                        key={cm.cooking_method_id}
                        type="button"
                        className={`exp-fmodal-pill${methodId === String(cm.cooking_method_id) ? ' is-active' : ''}`}
                        onClick={() => { setMethodId(String(cm.cooking_method_id)); setPage(1) }}
                      >
                        {cm.method_name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Nguyên liệu chi tiết (CHỌN NHIỀU NGUYÊN LIỆU — lọc món có tất cả các nguyên liệu đã chọn) */}
              <div className="exp-acc-item exp-acc-item--last">
                <button
                  type="button"
                  className="exp-acc-trigger"
                  aria-expanded={openAccordions.ingredients}
                  onClick={() => toggleAccordion('ingredients')}
                >
                  <span>
                    Nguyên liệu chi tiết
                    {multiIngredients.length > 0 && (
                      <em className="exp-acc-badge">{multiIngredients.length}</em>
                    )}
                  </span>
                  <ChevronDown size={16} className={openAccordions.ingredients ? 'is-open' : ''} />
                </button>
                {openAccordions.ingredients && (
                  <div className="exp-fmodal-ing-box">
                    <p className="exp-fmodal-hint">
                      Chọn nhiều nguyên liệu để tìm các món ăn có kết hợp tất cả nguyên liệu bạn chọn.
                    </p>

                    <div className="exp-fmodal-search">
                      <Search size={15} strokeWidth={2} aria-hidden="true" />
                      <input
                        type="text"
                        value={ingSearch}
                        onChange={e => setIngSearch(e.target.value)}
                        placeholder="Tìm nhanh nguyên liệu (gà, bò, sườn, cá hồi, cà chua, tôm...)"
                        aria-label="Tìm nguyên liệu chi tiết"
                      />
                      {ingSearch && (
                        <button
                          type="button"
                          className="exp-fmodal-search-clear"
                          aria-label="Xóa từ khóa nguyên liệu"
                          onClick={() => setIngSearch('')}
                        >
                          <X size={13} strokeWidth={2.2} />
                        </button>
                      )}
                    </div>

                    {multiIngredients.length > 0 && (
                      <div className="exp-fmodal-selected">
                        {multiIngredients.map(item => (
                          <button
                            key={item.label}
                            type="button"
                            className="exp-fmodal-pill is-active"
                            onClick={() => toggleMultiIngredient(item)}
                          >
                            <span>{item.label}</span>
                            <X size={12} strokeWidth={2.4} aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="exp-fmodal-groups">
                      {filteredIngredientGroups.length === 0 ? (
                        <p className="exp-fmodal-empty">Không tìm thấy nguyên liệu phù hợp.</p>
                      ) : (
                        filteredIngredientGroups.map(grp => (
                          <div key={grp.id} className="exp-fmodal-group">
                            <span className="exp-fmodal-group-label">{grp.label}</span>
                            <div className="exp-fmodal-pills">
                              {grp.items.map(item => {
                                const isPicked = multiIngredients.some(x => x.label === item.label)
                                return (
                                  <button
                                    key={item.label}
                                    type="button"
                                    aria-pressed={isPicked}
                                    className={`exp-fmodal-pill${isPicked ? ' is-active' : ''}`}
                                    onClick={() => toggleMultiIngredient(item)}
                                  >
                                    {isPicked && <Check size={12} strokeWidth={2.8} aria-hidden="true" />}
                                    <span>{item.label}</span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="exp-fmodal-foot">
              <button
                type="button"
                className="exp-fmodal-reset"
                onClick={resetPanelFilters}
                disabled={panelFilterCount === 0}
              >
                Đặt lại bộ lọc
              </button>
              <button
                type="button"
                className="exp-fmodal-apply"
                onClick={() => setFilterPanelOpen(false)}
              >
                Xem {processedResults.totalItems.toLocaleString('vi-VN')} món ăn
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
