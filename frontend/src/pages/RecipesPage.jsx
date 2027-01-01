/**
 * @file pages/RecipesPage.jsx
 * @description Trang Khám phá món ăn (Interactive Food Explorer — Eldorado Stone Editorial × DailyMeal).
 * Tinh gọn chiều cao Hero & nhóm nguyên liệu để người dùng tiếp cận nhanh kho công thức,
 * đồng nhất lưới 12 thẻ món ăn chuẩn xác và tối ưu trải nghiệm bộ lọc Accordion.
 */
import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  Check,
  Clock,
  Flame,
  Heart,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react'
import catMainPhoto from '@/assets/cat-main.jpg'
import catSoupPhoto from '@/assets/cat-soup.jpg'
import catStirfryPhoto from '@/assets/cat-stirfry.jpg'
import catStaplePhoto from '@/assets/cat-staple.jpg'
import catAppetizerPhoto from '@/assets/cat-appetizer.jpg'
import catDessertPhoto from '@/assets/cat-dessert.jpg'
import exploreHeroBannerPhoto from '@/assets/explore-search-hero-banh-chung.jpg'
import HeaderSearchBox from '@/components/layout/HeaderSearchBox'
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
import RecipeQuickViewModal from '@/components/recipe/RecipeQuickViewModal'

const PAGE_LIMIT = 12

/**
 * 6 thẻ danh mục loại món ăn phía trên đầu trang Khám phá món ăn — đồng bộ 100% bảng `dish_type` trong PostgreSQL.
 * Chỉ hiển thị ảnh nền editorial & tiêu đề ngắn gọn (không có phụ đề).
 */
const DISH_TYPE_TILES = [
  { id: '1', label: 'Món mặn', photo: catMainPhoto },
  { id: '2', label: 'Món canh', photo: catSoupPhoto },
  { id: '3', label: 'Món xào', photo: catStirfryPhoto },
  { id: '4', label: 'Món tinh bột', photo: catStaplePhoto },
  { id: '5', label: 'Khai vị', photo: catAppetizerPhoto },
  { id: '6', label: 'Tráng miệng', photo: catDessertPhoto },
]

/** Danh sách gọn các nguyên liệu chính phổ biến hiển thị mặc định trong Bộ lọc món ăn. */
const CORE_FILTER_INGREDIENTS = [
  { label: 'Gà', query: 'gà' },
  { label: 'Thịt bò', query: 'bò' },
  { label: 'Thịt heo', query: 'thịt heo' },
  { label: 'Thịt ba chỉ', query: 'ba chỉ' },
  { label: 'Sườn', query: 'sườn' },
  { label: 'Cá hồi', query: 'cá hồi' },
  { label: 'Cá lóc', query: 'cá lóc' },
  { label: 'Tôm', query: 'tôm' },
  { label: 'Trứng gà', query: 'trứng gà' },
  { label: 'Đậu hũ', query: 'đậu hũ' },
  { label: 'Cà chua', query: 'cà chua' },
  { label: 'Nấm', query: 'nấm' },
]

/** Tập nguyên liệu phổ biến có thật trong CSDL (dùng để gợi ý nhanh khi người dùng gõ trong Bộ lọc). */
const ALL_VERIFIED_SUB_INGREDIENTS = [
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
  { label: 'Trứng cút', query: 'trứng cút' },
  { label: 'Trứng gà', query: 'trứng gà' },
  { label: 'Trứng muối', query: 'trứng muối' },
  { label: 'Trứng vịt', query: 'trứng vịt' },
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
  { label: 'Tôm', query: 'tôm' },
  { label: 'Cua', query: 'cua' },
  { label: 'Mực', query: 'mực' },
  { label: 'Hàu', query: 'hàu' },
  { label: 'Bạch tuộc', query: 'bạch tuộc' },
  { label: 'Ốc', query: 'ốc' },
  { label: 'Sò', query: 'sò' },
  { label: 'Ngao', query: 'ngao' },
  { label: 'Đậu hũ', query: 'đậu hũ' },
  { label: 'Mè / Vừng', query: 'mè' },
  { label: 'Đậu phụ', query: 'đậu phụ' },
  { label: 'Đậu phộng', query: 'đậu phộng' },
  { label: 'Hạt sen', query: 'hạt sen' },
  { label: 'Đậu xanh', query: 'đậu xanh' },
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

function matchesAllClientFilters(dish, { multiIngredients, timeRange, extraQuery }) {
  const hay = getDishSearchHaystack(dish)
  const mins = Number(dish?.time) || 20

  if (extraQuery && !hay.includes(extraQuery.toLowerCase())) {
    return false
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

export default function RecipesPage({ onShowRecipe, initialQuery = '' }) {
  const { registerDishInCache, saved, toggleSave } = useApp()
  const toast = useToast()

  const [query, setQuery] = useState(initialQuery)
  const [debouncedQ, setDebouncedQ] = useState(initialQuery.trim())
  const [dishTypeId, setDishTypeId] = useState('all')
  const [methodId, setMethodId] = useState('all')
  const [timeRange, setTimeRange] = useState('all')
  // Bộ lọc nâng cao (mở từ nút "Bộ lọc"): chọn NHIỀU nguyên liệu chi tiết để lọc món có tất cả nguyên liệu đó
  const [multiIngredients, setMultiIngredients] = useState([])
  const [ingSearch, setIngSearch] = useState('')
  const [remoteIngState, setRemoteIngState] = useState({ query: '', items: [] })
  const [page, setPage] = useState(1)

  const [filterPanelOpen, setFilterPanelOpen] = useState(false)
  // Hộp thoại xem nhanh công thức khi người dùng bấm vào thẻ món trên trang Khám phá món ăn
  const [quickViewDish, setQuickViewDish] = useState(null)

  const [apiDishTypes, setApiDishTypes] = useState([])
  const [rawApiItems, setRawApiItems] = useState([])
  const [meta, setMeta] = useState({ page: 1, limit: PAGE_LIMIT, total_items: 0, total_pages: 1 })
  const [settledFetchKey, setSettledFetchKey] = useState('')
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

  const hasMultiIngredients = multiIngredients.length > 0
  const hasIngredientFilters = hasMultiIngredients

  // Bật lọc client khi chọn nguyên liệu chi tiết hoặc lọc khoảng thời gian
  const hasClientSideFilters =
    hasIngredientFilters ||
    timeRange === '15-30' ||
    timeRange === '30-60' ||
    timeRange === 'over60'

  const needsDeepPool =
    !hasIngredientFilters && (timeRange === 'over60' || timeRange === '30-60')

  const multiIngSignature = useMemo(
    () => multiIngredients.map(i => i.query).join(','),
    [multiIngredients]
  )
  const fetchKey = [
    debouncedQ,
    dishTypeId,
    methodId,
    timeRange,
    hasClientSideFilters ? 1 : page,
    multiIngSignature,
    reloadTick,
  ].join('|')
  const loading = !usingFallback && settledFetchKey !== fetchKey

  // Truy vấn trực tiếp trên toàn kho 2.496+ công thức theo loại món (`dish_type_id`), cách nấu, thời gian và nguyên liệu
  useEffect(() => {
    let active = true
    const selectedTimeObj = TIME_RANGES.find(t => t.id === timeRange)
    const baseParams = {
      dish_type_id: dishTypeId !== 'all' ? Number(dishTypeId) : undefined,
      cooking_method_id: methodId !== 'all' ? Number(methodId) : undefined,
      max_cook_time: selectedTimeObj?.maxApi,
    }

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
        registerDishInCache(res.items)
      })
      .catch(err => {
        if (!active) return
        setRawApiItems([])
        setErrorMsg(err?.message || 'Không thể kết nối máy chủ công thức nấu ăn.')
      })
      .finally(() => {
        if (active) setSettledFetchKey(fetchKey)
      })

    return () => {
      active = false
    }
  }, [
    fetchKey,
    debouncedQ,
    dishTypeId,
    methodId,
    timeRange,
    page,
    hasClientSideFilters,
    hasMultiIngredients,
    multiIngredients,
    needsDeepPool,
    registerDishInCache,
    reloadTick,
  ])

  const trimmedIngSearch = ingSearch.trim()
  const remoteIngOptions = useMemo(
    () =>
      filterPanelOpen && trimmedIngSearch && remoteIngState.query === trimmedIngSearch
        ? remoteIngState.items
        : [],
    [filterPanelOpen, trimmedIngSearch, remoteIngState]
  )
  const loadingIngSuggest = Boolean(
    filterPanelOpen && trimmedIngSearch && remoteIngState.query !== trimmedIngSearch
  )

  // Truy vấn gợi ý nguyên liệu thật từ các công thức PostgreSQL khi người dùng gõ vào ô tìm nguyên liệu
  useEffect(() => {
    const kw = trimmedIngSearch
    if (!filterPanelOpen || kw.length < 1) return undefined
    let active = true
    const timer = setTimeout(() => {
      recipesApi
        .list({ q: kw, limit: 60 })
        .then(({ items }) => {
          if (!active) return
          const counts = new Map()
          ;(items || []).forEach(dish => {
            if (!Array.isArray(dish?.rawIngredients)) return
            dish.rawIngredients.forEach(ri => {
              const rawName = String(ri?.ingredient_name || '').trim()
              if (!rawName || rawName.length > 32) return
              if (!containsWholePhrase(rawName, kw)) return
              const label = rawName.charAt(0).toUpperCase() + rawName.slice(1)
              const key = label.toLowerCase()
              counts.set(key, {
                label,
                query: rawName.toLowerCase(),
                count: (counts.get(key)?.count || 0) + 1,
              })
            })
          })
          const sorted = Array.from(counts.values())
            .sort((a, b) => b.count - a.count || a.label.length - b.label.length)
            .slice(0, 14)
            .map(({ label, query: q }) => ({ label, query: q }))
          setRemoteIngState({ query: kw, items: sorted })
        })
        .catch(() => {
          if (active) setRemoteIngState({ query: kw, items: [] })
        })
    }, 200)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [filterPanelOpen, trimmedIngSearch])

  // Danh sách nguyên liệu hiển thị gọn trong Bộ lọc:
  // - Khi ô tìm kiếm trống: chỉ hiện 12 nguyên liệu chính phổ biến (không liệt kê tràn lan 60+ mục).
  // - Khi người dùng gõ từ khóa: gợi ý các nguyên liệu khớp thật trong CSDL + danh mục chuẩn.
  const visibleFilterIngredients = useMemo(() => {
    const qNorm = normalizeExactName(ingSearch)
    if (!qNorm) return CORE_FILTER_INGREDIENTS

    const seen = new Map()
    const addOpt = item => {
      const key = normalizeExactName(item.label)
      if (!key || seen.has(key)) return
      seen.set(key, item)
    }

    ALL_VERIFIED_SUB_INGREDIENTS.forEach(item => {
      if (
        normalizeExactName(item.label).includes(qNorm) ||
        normalizeExactName(item.query).includes(qNorm)
      ) {
        addOpt(item)
      }
    })
    remoteIngOptions.forEach(addOpt)
    return Array.from(seen.values()).slice(0, 16)
  }, [ingSearch, remoteIngOptions])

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

  const activeFilterCount = (debouncedQ ? 1 : 0) + panelFilterCount

  const hasAnyFilter = activeFilterCount > 0

  const resetAllFilters = useCallback(() => {
    setQuery('')
    setDebouncedQ('')
    setDishTypeId('all')
    setMethodId('all')
    setTimeRange('all')
    setMultiIngredients([])
    setIngSearch('')
    setPage(1)
  }, [])

  const resetPanelFilters = useCallback(() => {
    setDishTypeId('all')
    setMethodId('all')
    setTimeRange('all')
    setMultiIngredients([])
    setIngSearch('')
    setPage(1)
  }, [])

  /** Chọn hoặc bỏ chọn 1 trong 6 danh mục loại món ăn thật (`dish_type_id` trong PostgreSQL). */
  function toggleDishTypeTile(typeId) {
    setPage(1)
    setDishTypeId(prev => (prev === typeId ? 'all' : typeId))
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

  /** Cuộn mượt tới khối mục tiêu và bù trừ chiều cao header dính phía trên để tiêu đề hiển thị ngay đầu khung. */
  function scrollToElement(id) {
    const el = document.getElementById(id)
    if (!el) return
    const stickyHeader = document.querySelector('.topbar-sticky')
    const offset = (stickyHeader?.offsetHeight || 136) + 12
    const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset)
    window.scrollTo({ top: targetY, behavior: 'smooth' })
  }

  function changePage(nextPage) {
    if (nextPage < 1 || nextPage > processedResults.totalPages || nextPage === page) return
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
    setReloadTick(t => t + 1)
  }

  const pageNumbers = []
  const startP = Math.max(1, processedResults.currentPage - 2)
  const endP = Math.min(processedResults.totalPages, startP + 4)
  for (let p = startP; p <= endP; p++) pageNumbers.push(p)

  /** Cập nhật từ khóa tìm kiếm trực tiếp từ thanh tìm kiếm trên banner Khám phá món ăn. */
  const handleBannerSearch = useCallback(nextQuery => {
    setPage(1)
    setQuery(String(nextQuery || ''))
  }, [])

  return (
    <section id="page-recipes" className="exp-page">
      {/* ── KHỐI ĐẦU TRANG KHÁM PHÁ: BANNER TÌM KIẾM EDITORIAL GỖ TỐI + 6 DANH MỤC LOẠI MÓN ĂN ── */}
      <div className="exp-top-cluster">
        {/* Banner tìm kiếm đồng bộ phong cách nền gỗ tối & ánh sáng ẩm thực Việt với 6 ô danh mục bên dưới */}
        <section className="exp-search-hero" aria-label="Tìm kiếm món ăn yêu thích">
          <div className="exp-search-hero-bg-wrap" aria-hidden="true">
            <img
              src={exploreHeroBannerPhoto}
              alt=""
              className="exp-search-hero-bg"
              loading="eager"
            />
            <div className="exp-search-hero-scrim" />
          </div>

          <div className="exp-search-hero-content">
            <h2>Khám phá món ăn yêu thích</h2>
            <p>Tìm kiếm món ăn, nguyên liệu hoặc theo loại món...</p>
            <HeaderSearchBox
              variant="explore"
              activeQuery={query}
              activePage="recipes"
              onSearch={handleBannerSearch}
              placeholder="Ví dụ: canh chua, thịt kho, món chay..."
            />
          </div>
        </section>

        {/* 6 danh mục loại món ăn thật trong DB (chỉ tiêu đề, không phụ đề) */}
        <section id="explore-ingredients" className="exp-section" aria-label="Chọn loại món ăn">
          <div className="exp-ing-grid" role="radiogroup" aria-label="Loại món ăn">
            {DISH_TYPE_TILES.map(tile => {
              const isSelected = dishTypeId === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`exp-ing-tile${isSelected ? ' is-selected' : ''}`}
                  onClick={() => toggleDishTypeTile(tile.id)}
                >
                  <img
                    src={tile.photo}
                    alt=""
                    loading="eager"
                  />
                  <div className="exp-ing-scrim" aria-hidden="true" />
                  {isSelected && (
                    <span className="exp-ing-check" aria-hidden="true">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                  <div className="exp-ing-copy">
                    <strong>{tile.label}</strong>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>

      {/* ── KHU VỰC 3: KHO CÔNG THỨC FULL-WIDTH (ẢNH LỚN NHƯ TAB ĐÃ LƯU + NÚT BỘ LỌC KIỂU HÌNH 4) ── */}
      <div id="explore-results" className="exp-workspace exp-workspace--full">
        <div className="exp-results-col">
          <div className="exp-results-header">
            <div>
              <span className="exp-eyebrow">KHO CÔNG THỨC</span>
              <h3>Món ngon dành cho bạn</h3>
            </div>

            <div className="exp-results-controls">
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
                      className="exp-card"
                      onClick={() => setQuickViewDish(dish)}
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

                      {/* Phần chân thẻ trắng đồng bộ với thẻ món ở Trang chủ: thời gian nấu + kcal + tên món */}
                      <div className="exp-card-copy">
                        <div className="exp-card-top">
                          <span className="exp-card-meta">
                            <Clock size={13} strokeWidth={2} aria-hidden="true" />
                            {dish.time} phút
                          </span>
                          {dish.cal && (
                            <span className="exp-card-meta">
                              <Flame size={13} strokeWidth={2} aria-hidden="true" />
                              {dish.cal}
                            </span>
                          )}
                        </div>
                        <h4 title={cleanName}>
                          <button
                            type="button"
                            className="hm-card-title-btn"
                            onClick={e => {
                              e.stopPropagation()
                              setQuickViewDish(dish)
                            }}
                          >
                            {cleanName}
                          </button>
                        </h4>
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
              {/* 1. Nguyên liệu chi tiết (luôn mở sẵn) */}
              <div className="exp-acc-item">
                <div className="exp-acc-trigger" style={{ cursor: 'default' }}>
                  <span>
                    Nguyên liệu chi tiết
                    {multiIngredients.length > 0 && (
                      <em className="exp-acc-badge">{multiIngredients.length}</em>
                    )}
                  </span>
                </div>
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
                    <div className="exp-fmodal-group">
                      <span className="exp-fmodal-group-label">
                        {ingSearch.trim()
                          ? loadingIngSuggest
                            ? `Đang gợi ý nguyên liệu khớp “${ingSearch.trim()}”...`
                            : `Gợi ý nguyên liệu khớp “${ingSearch.trim()}”`
                          : 'Nguyên liệu chính phổ biến'}
                      </span>
                      {visibleFilterIngredients.length === 0 ? (
                        <p className="exp-fmodal-empty">Không tìm thấy nguyên liệu phù hợp.</p>
                      ) : (
                        <div className="exp-fmodal-pills">
                          {visibleFilterIngredients.map(item => {
                            const isPicked = multiIngredients.some(
                              x => normalizeExactName(x.label) === normalizeExactName(item.label)
                            )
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
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Loại món ăn (luôn mở sẵn) */}
              <div className="exp-acc-item">
                <div className="exp-acc-trigger" style={{ cursor: 'default' }}>
                  <span>
                    Loại món ăn
                    {dishTypeId !== 'all' && <em className="exp-acc-badge">1</em>}
                  </span>
                </div>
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
              </div>

              {/* 3. Thời gian chế biến (luôn mở sẵn) */}
              <div className="exp-acc-item">
                <div className="exp-acc-trigger" style={{ cursor: 'default' }}>
                  <span>
                    Thời gian chế biến
                    {timeRange !== 'all' && <em className="exp-acc-badge">1</em>}
                  </span>
                </div>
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
              </div>

              {/* 4. Cách chế biến (luôn mở sẵn) */}
              <div className="exp-acc-item exp-acc-item--last">
                <div className="exp-acc-trigger" style={{ cursor: 'default' }}>
                  <span>
                    Cách chế biến
                    {methodId !== 'all' && <em className="exp-acc-badge">1</em>}
                  </span>
                </div>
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
                onClick={() => {
                  setFilterPanelOpen(false)
                  setTimeout(() => scrollToElement('explore-results'), 80)
                }}
              >
                Xem món ăn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại xem nhanh công thức (bấm "Bắt đầu vào bếp" từ Khám phá luôn mặc định 1 người ăn) */}
      <RecipeQuickViewModal
        recipeId={quickViewDish?.id || null}
        initialDish={quickViewDish}
        onClose={() => setQuickViewDish(null)}
        onStartCook={id => onShowRecipe(id, { source: 'explore' })}
      />
    </section>
  )
}
