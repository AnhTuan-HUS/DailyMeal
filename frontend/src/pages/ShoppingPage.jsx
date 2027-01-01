/**
 * @file pages/ShoppingPage.jsx
 * @description Trang Đi chợ ("The Smart Grocery Journal – Cuốn sổ đi chợ thông minh"):
 * Bố cục tạp chí mở toàn chiều rộng trên nền kem (#f2f4ec), lọc theo 4 quầy chợ thật từ PostgreSQL
 * (`Quầy rau củ`, `Quầy thịt cá`, `Quầy gia vị & đồ khô`, `Quầy đậu phụ & chế biến`),
 * ngăn Tủ lạnh đồng bộ thực tế `/api/v1/available-ingredients` có tìm kiếm nguyên liệu tiếng Việt theo từ,
 * và lưới 2 cột 68%/32% (Danh sách theo quầy bên trái + Sidebar Món ăn / Đi nhanh theo nhóm bên phải).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Refrigerator,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { GROCERY_GROUPS, classifyIngredient, groupByStall } from '@/utils/groceryStalls'
import { DB_REAL_UNITS, getAllowedUnitsForIngredient } from '@/utils/ingredientUnits'
import { getSlotDishIds } from '@/utils/mealPlan'
import { ingredientsApi } from '@/services'
import { stripDishEmoji } from '@/services/recipesApi'

// Bộ nhớ đệm toàn bộ danh mục nguyên liệu thật từ PostgreSQL (481+ nguyên liệu) dùng cho gợi ý tức thì
let cachedDbIngredients = null
let pendingDbIngredientsPromise = null

/** Chuẩn hóa chuỗi tiếng Việt về chữ thường không dấu để hỗ trợ tìm kiếm cả khi không gõ dấu. */
function normalizeViText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
}

/** Tách chuỗi thành mảng các từ độc lập theo ranh giới chữ cái Unicode (hỗ trợ đầy đủ dấu tiếng Việt). */
function tokenizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** Kiểm tra chuỗi có chứa dấu tiếng Việt hay không (để phân biệt chính xác `bò` vs `bơ`/`bột`). */
function hasVietnameseDiacritics(raw) {
  const lower = String(raw || '').toLowerCase()
  return lower !== normalizeViText(lower)
}

/**
 * Tải trọn bộ danh mục nguyên liệu thật từ `/api/v1/ingredients` (duyệt đủ mọi trang và lưu cache).
 *
 * @returns {Promise<Array>}
 */
async function loadAllDbIngredients() {
  if (Array.isArray(cachedDbIngredients) && cachedDbIngredients.length > 0) {
    return cachedDbIngredients
  }
  if (pendingDbIngredientsPromise) return pendingDbIngredientsPromise

  pendingDbIngredientsPromise = (async () => {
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
        const id = Number(item?.ingredient_id)
        const name = String(item?.ingredient_name || '').trim()
        if (!Number.isInteger(id) || id <= 0 || !name) return
        const lower = name.toLowerCase()
        if (seen.has(lower)) return
        seen.add(lower)
        const norm = normalizeViText(name)
        entries.push({
          ingredient_id: id,
          ingredient_name: name,
          food_group: String(item?.food_group || '').trim(),
          market_stall: String(item?.market_stall || '').trim(),
          lower,
          norm,
          words: tokenizeWords(lower),
          normWords: tokenizeWords(norm),
        })
      })

      if (entries.length > 0) {
        cachedDbIngredients = entries
      }
      return entries
    } catch {
      return []
    } finally {
      pendingDbIngredientsPromise = null
    }
  })()

  return pendingDbIngredientsPromise
}

/**
 * Lọc danh mục nguyên liệu thật theo từng từ tiếng Việt:
 * - Luôn kiểm tra khớp nguyên từ theo ranh giới chữ cái Unicode (giữ đúng dấu khi người dùng gõ có dấu,
 *   tránh lỗi `bò` ra `Bột mì`/`Bỏng ngô` hoặc `cá` ra `Cà chua`).
 * - Chỉ fallback khớp tiền tố cho từ cuối khi người dùng đang gõ dở và chưa có kết quả khớp trọn từ.
 * - Sắp xếp ưu tiên tên khớp chính xác -> bắt đầu bằng cụm từ -> bảng chữ cái tiếng Việt.
 *
 * @param {Array} catalog - Danh mục nguyên liệu đã chuẩn hóa từ PostgreSQL.
 * @param {string} rawQuery - Từ khóa người dùng đang gõ.
 * @param {number} [limit=20] - Số gợi ý tối đa trả về.
 * @returns {Array}
 */
function filterDbIngredientsByWord(catalog, rawQuery, limit = 20) {
  const trimmed = String(rawQuery || '').trim()
  if (!trimmed || !Array.isArray(catalog) || catalog.length === 0) return []

  const lowerQ = trimmed.toLowerCase()
  const useExactDiacritics = hasVietnameseDiacritics(lowerQ)
  const queryTokens = useExactDiacritics
    ? tokenizeWords(lowerQ)
    : tokenizeWords(normalizeViText(lowerQ))
  if (queryTokens.length === 0) return []

  const queryStr = queryTokens.join(' ')
  const exactMatches = []
  const prefixMatches = []

  for (const item of catalog) {
    const words = useExactDiacritics ? item.words : item.normWords
    const targetStr = useExactDiacritics ? item.lower : item.norm
    const allWhole = queryTokens.every(qt => words.includes(qt))

    if (allWhole) {
      const score = targetStr === queryStr ? 0 : targetStr.startsWith(queryStr) ? 1 : 2
      exactMatches.push({ item, score })
      continue
    }

    // Chỉ dùng tiền tố cho từ cuối cùng khi chưa có từ khóa hoàn chỉnh tương ứng
    const lastIdx = queryTokens.length - 1
    const allPrefix = queryTokens.every((qt, idx) =>
      idx === lastIdx ? words.some(w => w.startsWith(qt)) : words.includes(qt)
    )
    if (allPrefix) {
      prefixMatches.push(item)
    }
  }

  if (exactMatches.length > 0) {
    exactMatches.sort(
      (a, b) => a.score - b.score || a.item.ingredient_name.localeCompare(b.item.ingredient_name, 'vi')
    )
    return exactMatches.slice(0, limit).map(x => x.item)
  }

  prefixMatches.sort((a, b) => a.ingredient_name.localeCompare(b.ingredient_name, 'vi'))
  return prefixMatches.slice(0, limit)
}

function normalizeIngText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/^[\d.,/]+\s*\S*\s+/, '')
    .trim()
}

function parseQtyUnit(qtyRaw) {
  const str = String(qtyRaw || '').trim()
  const match = str.match(/^(\d+(?:[.,]\d+)?)(\s*)(.*)$/)
  if (!match) return null
  const num = Number(match[1].replace(',', '.'))
  if (!Number.isFinite(num) || num <= 0) return null
  const unit = match[3].trim()
  return { num, space: match[2], unit, unitKey: unit.toLowerCase() }
}

function formatQtyNum(val) {
  const rounded = Math.round(val * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : String(rounded)
}

function mergeGroupItems(items) {
  const merged = []
  const byKey = new Map()
  items.forEach(item => {
    const parsed = parseQtyUnit(item.qty)
    const normName = String(item.name || '').trim().toLowerCase()
    if (parsed && parsed.unitKey && normName) {
      const mergeKey = `${normName}__${parsed.unitKey}`
      const existing = byKey.get(mergeKey)
      if (existing) {
        existing._sum += parsed.num
        existing.qty = `${formatQtyNum(existing._sum)}${existing._space}${existing._unit}`
        existing.indices.push(item.idx)
        return
      }
      const entry = {
        ...item,
        qty: `${formatQtyNum(parsed.num)}${parsed.space}${parsed.unit}`,
        indices: [item.idx],
        _sum: parsed.num,
        _space: parsed.space,
        _unit: parsed.unit,
      }
      byKey.set(mergeKey, entry)
      merged.push(entry)
      return
    }
    merged.push({ ...item, indices: [item.idx] })
  })
  return merged
}

function buildMealContextLookup(weekPlan, catalogDishes, dishCache) {
  const dishById = { ...dishCache }
  if (Array.isArray(catalogDishes)) {
    catalogDishes.forEach(d => {
      if (d?.id && !dishById[d.id]) dishById[d.id] = d
    })
  }

  const plannedDishes = []
  const seenDishIds = new Set()
  if (Array.isArray(weekPlan)) {
    weekPlan.forEach(day => {
      if (!day) return
      ;['breakfast', 'lunch', 'dinner'].forEach(slot => {
        getSlotDishIds(day[slot]).forEach(id => {
          const dish = dishById[id]
          if (dish && !seenDishIds.has(dish.id)) {
            seenDishIds.add(dish.id)
            plannedDishes.push(dish)
          }
        })
      })
    })
  }

  const findMealsForIngredient = ingName => {
    const target = String(ingName || '').toLowerCase().trim()
    if (target.length < 2) return []
    const matched = []
    plannedDishes.forEach(dish => {
      if (!Array.isArray(dish.ingredients)) return
      const hit = dish.ingredients.some(rawIng => {
        const rawText =
          typeof rawIng === 'string'
            ? rawIng
            : rawIng?.ingredient_name || rawIng?.name || ''
        const lowerRaw = rawText.toLowerCase()
        const normRaw = normalizeIngText(rawText)
        return lowerRaw.includes(target) || (normRaw.length >= 2 && target.includes(normRaw))
      })
      if (hit) {
        matched.push({ id: dish.id, name: stripDishEmoji(dish.name) })
      }
    })
    return matched
  }

  return { plannedDishes, findMealsForIngredient }
}

/**
 * Trang Đi chợ thông minh & Quản lý Tủ lạnh gia đình.
 *
 * @param {{ onShowRecipe?: (id: string|number) => void, onNavigate?: (page: string) => void }} props
 * @returns {JSX.Element}
 */
export default function ShoppingPage({ onShowRecipe, onNavigate }) {
  const toast = useToast()
  const { isAuthenticated } = useAuth()
  const {
    ingredients,
    checked,
    checkIngredient,
    addIngredient,
    updateIngredient,
    removeIngredient,
    clearChecked,
    clearAllIngredients,
    fridgeItems,
    fridgeRecords,
    addFridgeItem,
    updateFridgeItem,
    removeFridgeItem,
    weekPlan,
    catalogDishes,
    dishCache,
  } = useApp()

  const [addOpen, setAddOpen] = useState(false)
  const [fridgeOpen, setFridgeOpen] = useState(false)
  const [completedOpen, setCompletedOpen] = useState(false)
  const [activeGroupTab, setActiveGroupTab] = useState('all')
  const [selectedDishId, setSelectedDishId] = useState(null)
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set())

  // Danh mục đầy đủ nguyên liệu thật từ PostgreSQL (dùng chung cho autocomplete Tủ lạnh & Thêm nguyên liệu)
  const [dbIngredients, setDbIngredients] = useState(() => cachedDbIngredients || [])

  // Form thêm nguyên liệu đi chợ (tự động gắn quầy chợ từ DB và lọc đơn vị thật theo nguyên liệu đang chọn)
  const [itemName, setItemName] = useState('')
  const [selectedIngredient, setSelectedIngredient] = useState(null)
  const [itemQty, setItemQty] = useState('1')
  const [itemUnit, setItemUnit] = useState('g')
  const [showSuggestions, setShowSuggestions] = useState(false)

  // Sửa nhanh số lượng & xác nhận xóa an toàn
  const [editingIdx, setEditingIdx] = useState(null)
  const [editingQty, setEditingQty] = useState('')
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState(null)
  const [confirmClearDone, setConfirmClearDone] = useState(false)
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  const [clearingAll, setClearingAll] = useState(false)

  // Thêm & sửa nguyên liệu sẵn có trong tủ lạnh (`/api/v1/available-ingredients`)
  const [fridgeName, setFridgeName] = useState('')
  const [selectedFridgeIngredient, setSelectedFridgeIngredient] = useState(null)
  const [fridgeQty, setFridgeQty] = useState('1')
  const [fridgeUnit, setFridgeUnit] = useState('g')
  const [showFridgeSuggestions, setShowFridgeSuggestions] = useState(false)
  const [savingFridgeAdd, setSavingFridgeAdd] = useState(false)
  const [editingFridgeId, setEditingFridgeId] = useState(null)
  const [editFridgeName, setEditFridgeName] = useState('')
  const [editFridgeQty, setEditFridgeQty] = useState('1')
  const [editFridgeUnit, setEditFridgeUnit] = useState('g')
  const [savingFridgeEdit, setSavingFridgeEdit] = useState(false)

  const nameInputRef = useRef(null)
  const suggestWrapRef = useRef(null)
  const fridgeNameInputRef = useRef(null)
  const fridgeSuggestWrapRef = useRef(null)
  const fridgeDrawerRef = useRef(null)

  // Nạp trọn bộ danh mục nguyên liệu từ DB khi mở form Thêm nguyên liệu hoặc ngăn Tủ lạnh
  useEffect(() => {
    if (!addOpen && !fridgeOpen) return
    if (dbIngredients.length > 0) return
    let alive = true
    loadAllDbIngredients().then(list => {
      if (alive && list.length > 0) setDbIngredients(list)
    })
    return () => {
      alive = false
    }
  }, [addOpen, fridgeOpen, dbIngredients.length])

  const { plannedDishes, findMealsForIngredient } = useMemo(
    () => buildMealContextLookup(weekPlan, catalogDishes, dishCache),
    [weekPlan, catalogDishes, dishCache]
  )

  const nonEmptyGroups = useMemo(() => {
    const grouped = groupByStall(ingredients)
    return grouped
      .map(g => ({
        ...g,
        items: mergeGroupItems(g.items.filter(item => !checked.has(item.idx))),
      }))
      .filter(g => g.items.length > 0)
  }, [ingredients, checked])

  const completedItems = useMemo(() => {
    const list = []
    ingredients.forEach((item, idx) => {
      if (checked.has(idx)) {
        const groupKey = classifyIngredient(item[0], item[2])
        const groupLabel = GROCERY_GROUPS.find(g => g.key === groupKey)?.label || 'Quầy gia vị & đồ khô'
        list.push({ name: item[0], qty: item[1], groupLabel, idx })
      }
    })
    return mergeGroupItems(list)
  }, [ingredients, checked])

  const remaining = useMemo(
    () => nonEmptyGroups.reduce((sum, g) => sum + g.items.length, 0),
    [nonEmptyGroups]
  )
  const bought = completedItems.length
  const total = remaining + bought
  const pct = total > 0 ? Math.round((bought / total) * 100) : 0

  // Thống kê các món ăn trong thực đơn gắn với nguyên liệu đang đi chợ
  const menuDishesSummary = useMemo(() => {
    const counts = new Map()
    nonEmptyGroups.forEach(g => {
      g.items.forEach(item => {
        const refs = findMealsForIngredient(item.name)
        refs.forEach(dish => {
          const cur = counts.get(dish.id) || { id: dish.id, name: dish.name, needCount: 0 }
          cur.needCount += 1
          counts.set(dish.id, cur)
        })
      })
    })
    if (counts.size > 0) {
      return Array.from(counts.values()).sort((a, b) => b.needCount - a.needCount)
    }
    return plannedDishes.slice(0, 5).map(d => ({
      id: d.id,
      name: stripDishEmoji(d.name),
      needCount: 0,
    }))
  }, [nonEmptyGroups, findMealsForIngredient, plannedDishes])

  const activeDishFilter = useMemo(
    () => (selectedDishId ? menuDishesSummary.find(d => d.id === selectedDishId) || null : null),
    [selectedDishId, menuDishesSummary]
  )

  const activeGroupLabel = useMemo(
    () => GROCERY_GROUPS.find(g => g.key === activeGroupTab)?.label || '',
    [activeGroupTab]
  )

  const visibleGroups = useMemo(() => {
    const base =
      activeGroupTab === 'all'
        ? nonEmptyGroups
        : nonEmptyGroups.filter(g => g.key === activeGroupTab)
    if (!activeDishFilter) return base
    return base
      .map(g => ({
        ...g,
        items: g.items.filter(item =>
          findMealsForIngredient(item.name).some(ref => ref.id === activeDishFilter.id)
        ),
      }))
      .filter(g => g.items.length > 0)
  }, [nonEmptyGroups, activeGroupTab, activeDishFilter, findMealsForIngredient])

  // Tổng hợp tần suất đơn vị thật theo từng `ingredient_id` từ các công thức đã nạp trong dự án
  const recipeUnitsByIngId = useMemo(() => {
    const countMap = new Map()
    const collectDish = dish => {
      if (!Array.isArray(dish?.ingredients)) return
      dish.ingredients.forEach(ing => {
        if (!ing || typeof ing !== 'object') return
        const id = Number(ing.ingredient_id)
        const unit = String(ing.unit || '').trim().toLowerCase()
        if (!Number.isInteger(id) || id <= 0 || !unit) return
        if (!countMap.has(id)) countMap.set(id, new Map())
        const unitCounts = countMap.get(id)
        unitCounts.set(unit, (unitCounts.get(unit) || 0) + 1)
      })
    }
    if (Array.isArray(catalogDishes)) catalogDishes.forEach(collectDish)
    if (dishCache && typeof dishCache === 'object') Object.values(dishCache).forEach(collectDish)

    const ranked = new Map()
    countMap.forEach((unitCounts, id) => {
      const sorted = Array.from(unitCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([unit]) => unit)
      ranked.set(id, sorted)
    })
    return ranked
  }, [catalogDishes, dishCache])

  // Gợi ý nguyên liệu thật theo từng từ tiếng Việt cho form Thêm nguyên liệu đi chợ (tối đa 20 mục)
  const addSuggestions = useMemo(
    () => filterDbIngredientsByWord(dbIngredients, itemName, 20),
    [dbIngredients, itemName]
  )

  // Nguyên liệu đang khớp (ưu tiên nguyên liệu đã chọn, fallback khớp tên chính xác trong DB)
  const matchedAddIngredient = useMemo(() => {
    if (selectedIngredient) return selectedIngredient
    const lower = itemName.trim().toLowerCase()
    if (!lower) return null
    return dbIngredients.find(it => it.lower === lower) || null
  }, [selectedIngredient, itemName, dbIngredients])

  // Danh sách đơn vị thật đã cố định & lọc đúng theo nguyên liệu đang chọn trong DB
  const addAllowedUnits = useMemo(
    () => getAllowedUnitsForIngredient(matchedAddIngredient, recipeUnitsByIngId),
    [matchedAddIngredient, recipeUnitsByIngId]
  )

  // Tự đồng bộ đơn vị mặc định khi danh sách đơn vị hợp lệ thay đổi theo nguyên liệu
  const effectiveItemUnit = addAllowedUnits.includes(itemUnit) ? itemUnit : addAllowedUnits[0]

  // Gợi ý nguyên liệu thật theo từ & lọc đơn vị thật cho thanh thêm vào Tủ lạnh
  const fridgeSuggestions = useMemo(
    () => filterDbIngredientsByWord(dbIngredients, fridgeName, 20),
    [dbIngredients, fridgeName]
  )

  const matchedFridgeIngredient = useMemo(() => {
    if (selectedFridgeIngredient) return selectedFridgeIngredient
    const lower = fridgeName.trim().toLowerCase()
    if (!lower) return null
    return dbIngredients.find(it => it.lower === lower) || null
  }, [selectedFridgeIngredient, fridgeName, dbIngredients])

  const fridgeAllowedUnits = useMemo(
    () => getAllowedUnitsForIngredient(matchedFridgeIngredient, recipeUnitsByIngId),
    [matchedFridgeIngredient, recipeUnitsByIngId]
  )

  const effectiveFridgeUnit = fridgeAllowedUnits.includes(fridgeUnit) ? fridgeUnit : fridgeAllowedUnits[0]

  // Chỉ tự focus ô nhập tên 1 lần duy nhất khi mở form Thêm nguyên liệu (tránh chạy lại khi chọn gợi ý gây nhấp nháy)
  useEffect(() => {
    if (!addOpen) return undefined
    const focusTimer = setTimeout(() => nameInputRef.current?.focus(), 40)
    return () => clearTimeout(focusTimer)
  }, [addOpen])

  // Đóng dropdown gợi ý khi bấm ra ngoài hoặc nhấn Escape (Thêm nguyên liệu)
  useEffect(() => {
    if (!addOpen) return undefined
    function onDocClick(e) {
      if (suggestWrapRef.current && !suggestWrapRef.current.contains(e.target)) {
        setShowSuggestions(false)
      }
    }
    function onKeyEsc(e) {
      if (e.key === 'Escape') {
        if (showSuggestions) setShowSuggestions(false)
        else setAddOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyEsc)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyEsc)
    }
  }, [addOpen, showSuggestions])

  // Chỉ tự focus ô tìm nguyên liệu 1 lần duy nhất khi mở ngăn Tủ lạnh (không chạy lại khi đóng/mở gợi ý)
  useEffect(() => {
    if (!fridgeOpen) return undefined
    const focusTimer = setTimeout(() => fridgeNameInputRef.current?.focus(), 40)
    return () => clearTimeout(focusTimer)
  }, [fridgeOpen])

  // Đóng dropdown gợi ý Tủ lạnh khi bấm ra ngoài hoặc nhấn Escape
  useEffect(() => {
    if (!fridgeOpen) return undefined
    function onDocClick(e) {
      if (fridgeSuggestWrapRef.current && !fridgeSuggestWrapRef.current.contains(e.target)) {
        setShowFridgeSuggestions(false)
      }
    }
    function onKeyEsc(e) {
      if (e.key === 'Escape') {
        if (showFridgeSuggestions) setShowFridgeSuggestions(false)
        else setFridgeOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyEsc)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyEsc)
    }
  }, [fridgeOpen, showFridgeSuggestions])

  function toggleGroupCollapse(groupKey) {
    setCollapsedGroups(prev => {
      const next = new Set(prev)
      if (next.has(groupKey)) next.delete(groupKey)
      else next.add(groupKey)
      return next
    })
  }

  function handleNameChange(val) {
    setItemName(val)
    setSelectedIngredient(null)
    setShowSuggestions(Boolean(val.trim()))
  }

  function handlePickSuggestion(item) {
    setItemName(item.ingredient_name)
    setSelectedIngredient(item)
    // Tự chọn đơn vị thật mặc định đầu tiên của nguyên liệu vừa chọn trong DB
    const units = getAllowedUnitsForIngredient(item, recipeUnitsByIngId)
    if (units.length > 0) setItemUnit(units[0])
    setShowSuggestions(false)
  }

  function handleAddSubmit(e) {
    e.preventDefault()
    const cleanName = itemName.trim()
    if (!cleanName) {
      toast('Nhập tên nguyên liệu trước nhé')
      nameInputRef.current?.focus()
      return
    }
    // Tự động lấy đúng `ingredient_id` và `market_stall` thật từ bảng `ingredient` của DB
    const matched = matchedAddIngredient
    const finalName = matched?.ingredient_name || cleanName
    const finalIngId = matched?.ingredient_id || null
    const finalGroup = classifyIngredient(finalName, matched?.market_stall)

    const cleanQty = itemQty.trim() || '1'
    const fullQty = effectiveItemUnit ? `${cleanQty} ${effectiveItemUnit}` : cleanQty
    addIngredient(finalName, fullQty, finalGroup, finalIngId)
    toast(`Đã thêm "${finalName}" (${fullQty}) vào sổ đi chợ`)
    setItemName('')
    setSelectedIngredient(null)
    setItemQty('1')
    setItemUnit('g')
    setShowSuggestions(false)
    nameInputRef.current?.focus()
  }

  function startEditQty(item) {
    setEditingIdx(item.idx)
    setEditingQty(item.qty || '')
    setConfirmDeleteIdx(null)
  }

  function saveEditQty(item) {
    const clean = editingQty.trim() || '1 g'
    updateIngredient(item.idx, { qty: clean })
    const extras = (item.indices || []).slice(1).sort((a, b) => b - a)
    extras.forEach(extraIdx => removeIngredient(extraIdx))
    setEditingIdx(null)
    toast(`Đã cập nhật "${item.name}" (${clean})`)
  }

  function handleConfirmDelete(item) {
    const toDelete = [...(item.indices || [item.idx])].sort((a, b) => b - a)
    toDelete.forEach(targetIdx => removeIngredient(targetIdx))
    setConfirmDeleteIdx(null)
    toast(`Đã xóa "${item.name}" khỏi sổ đi chợ`)
  }

  function handleToggleCheckGroupItem(item, checkedVal) {
    const targets = item.indices && item.indices.length > 0 ? item.indices : [item.idx]
    targets.forEach(targetIdx => checkIngredient(targetIdx, checkedVal))
  }

  function jumpToGroup(groupKey) {
    setSelectedDishId(null)
    setActiveGroupTab('all')
    setCollapsedGroups(prev => {
      if (!prev.has(groupKey)) return prev
      const next = new Set(prev)
      next.delete(groupKey)
      return next
    })
    requestAnimationFrame(() => {
      document.getElementById(`sj-group-${groupKey}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }

  function handleClearDone() {
    clearChecked()
    setConfirmClearDone(false)
    toast('Đã dọn sạch nguyên liệu đã mua')
  }

  /** Xóa sạch toàn bộ nguyên liệu hiện có trong sổ đi chợ (đồng bộ xóa lên Backend). */
  async function handleConfirmClearAll() {
    if (clearingAll) return
    setClearingAll(true)
    try {
      await clearAllIngredients()
      setConfirmClearAll(false)
      setSelectedDishId(null)
      setActiveGroupTab('all')
      toast('Đã xóa toàn bộ nguyên liệu trong sổ đi chợ')
    } finally {
      setClearingAll(false)
    }
  }

  /** Chọn 1 nguyên liệu từ gợi ý DB trong thanh thêm Tủ lạnh và tự lọc đơn vị tương ứng. */
  function handlePickFridgeSuggestion(item) {
    setFridgeName(item.ingredient_name)
    setSelectedFridgeIngredient(item)
    const units = getAllowedUnitsForIngredient(item, recipeUnitsByIngId)
    if (units.length > 0) setFridgeUnit(units[0])
    setShowFridgeSuggestions(false)
  }

  /**
   * Thêm hoặc cập nhật nguyên liệu có sẵn vào Tủ lạnh (`/api/v1/available-ingredients`).
   * Luôn giải mã đúng `ingredient_id` từ danh mục PostgreSQL, chờ kết quả lưu thật rồi mới báo toast.
   */
  async function handleFridgeAddSubmit(e) {
    e.preventDefault()
    if (savingFridgeAdd) return
    const raw = fridgeName.trim()
    if (!raw) {
      toast('Nhập tên nguyên liệu nhà bạn đang có sẵn nhé')
      fridgeNameInputRef.current?.focus()
      return
    }

    const qtyNum = Number(String(fridgeQty).replace(',', '.'))
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      toast('Số lượng nguyên liệu không hợp lệ')
      return
    }

    // Tự ghép đúng bản ghi trong bảng `ingredient` nếu người dùng nhấn Enter trực tiếp
    let matched = matchedFridgeIngredient
    if (!matched) {
      const catalog = dbIngredients.length > 0 ? dbIngredients : await loadAllDbIngredients()
      if (catalog.length > 0 && dbIngredients.length === 0) setDbIngredients(catalog)
      const lower = raw.toLowerCase()
      matched = catalog.find(it => it.lower === lower) || filterDbIngredientsByWord(catalog, raw, 1)[0] || null
    }

    const targetName = matched?.ingredient_name || raw
    const targetIngId = matched?.ingredient_id || null
    const unitToSave = effectiveFridgeUnit || 'g'

    setSavingFridgeAdd(true)
    try {
      const res = await addFridgeItem(targetName, {
        ingredient_id: targetIngId,
        quantity: qtyNum,
        unit: unitToSave,
      })

      if (!res?.ok) {
        toast(res?.message || 'Không tìm thấy nguyên liệu trong danh mục. Hãy chọn từ gợi ý.')
        setShowFridgeSuggestions(true)
        fridgeNameInputRef.current?.focus()
        return
      }

      const savedName = res.record?.ingredient_name || targetName
      const savedId = res.record?.ingredient_id || targetIngId

      // Nếu đúng nguyên liệu này đang nằm trong sổ đi chợ chưa mua -> tự gạch mua xong
      const foundIdx = ingredients.findIndex((item, idx) => {
        if (checked.has(idx)) return false
        const tupleId = Number(item[3])
        if (savedId && Number.isInteger(tupleId) && tupleId === savedId) return true
        return String(item[0] || '').trim().toLowerCase() === savedName.toLowerCase()
      })

      if (foundIdx !== -1) {
        checkIngredient(foundIdx, true, { autoAddToFridge: false })
        toast(`Đã lưu "${savedName}" vào tủ lạnh và gạch khỏi sổ đi chợ`)
      } else if (res.updated) {
        toast(`Đã cập nhật "${savedName}" (${qtyNum} ${unitToSave}) trong tủ lạnh`)
      } else {
        toast(`Đã thêm "${savedName}" (${qtyNum} ${unitToSave}) vào tủ lạnh`)
      }

      setFridgeName('')
      setSelectedFridgeIngredient(null)
      setFridgeQty('1')
      setFridgeUnit('g')
      setShowFridgeSuggestions(false)
      fridgeNameInputRef.current?.focus()
    } finally {
      setSavingFridgeAdd(false)
    }
  }

  /** Mở form sửa nhanh số lượng và đơn vị cho 1 thực phẩm trong tủ lạnh. */
  function startEditFridgeItem(rec) {
    if (!rec?.ingredient_id) return
    setEditingFridgeId(rec.ingredient_id)
    setEditFridgeName(rec.ingredient_name || '')
    setEditFridgeQty(String(rec.quantity ?? 1))
    setEditFridgeUnit(rec.unit || 'phần')
  }

  /** Lưu thay đổi thực phẩm tủ lạnh lên Backend (`PUT /api/v1/available-ingredients/{id}`). */
  async function handleSaveFridgeEdit(e) {
    e.preventDefault()
    if (!editingFridgeId || savingFridgeEdit) return
    const qtyNum = Number(editFridgeQty)
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      toast('Số lượng thực phẩm không hợp lệ')
      return
    }
    setSavingFridgeEdit(true)
    try {
      await updateFridgeItem(editingFridgeId, {
        quantity: qtyNum,
        unit: editFridgeUnit || 'g',
      })
      toast(`Đã cập nhật "${editFridgeName}" trong tủ lạnh`)
      setEditingFridgeId(null)
    } catch (err) {
      toast(err?.message || 'Không thể cập nhật thực phẩm trong tủ lạnh')
    } finally {
      setSavingFridgeEdit(false)
    }
  }

  /** Xóa 1 nguyên liệu khỏi tủ lạnh và báo kết quả rõ ràng. */
  async function handleDeleteFridgeRecord(rec) {
    if (editingFridgeId === rec.ingredient_id) setEditingFridgeId(null)
    const ok = await removeFridgeItem(rec.ingredient_id)
    if (ok) toast(`Đã bỏ "${rec.ingredient_name}" khỏi tủ lạnh`)
    else toast('Không thể xóa nguyên liệu khỏi tủ lạnh lúc này')
  }

  // Số lượng nguyên liệu hiển thị trên nút Tủ lạnh
  const fridgeCount = isAuthenticated ? fridgeRecords.length : fridgeItems.length

  // Lọc đơn vị thật hợp lệ cho nguyên liệu đang sửa trong tủ lạnh (giữ kèm đơn vị hiện có nếu đã lưu trước đó)
  const editUnitOptions = useMemo(() => {
    const rec = fridgeRecords.find(r => r.ingredient_id === editingFridgeId) || null
    const base = rec
      ? getAllowedUnitsForIngredient(rec, recipeUnitsByIngId)
      : DB_REAL_UNITS
    if (editFridgeUnit && !base.includes(editFridgeUnit)) {
      return [editFridgeUnit, ...base]
    }
    return base
  }, [fridgeRecords, editingFridgeId, editFridgeUnit, recipeUnitsByIngId])

  return (
    <section id="page-shopping" className="sj-page">
      {/* KHU VỰC ĐI CHỢ MỞ TOÀN CHIỀU RỘNG */}
      <div className="sj-journal">
        {/* Thanh điều khiển lọc theo 4 quầy chợ thật từ DB + thao tác nhanh */}
        <div className="sj-toolbar">
          <div className="sj-mobile-progress" aria-hidden="true">
            <span>
              {total === 0 ? 'Sổ trống' : `Đã chọn mua ${bought}/${total} nguyên liệu`}
            </span>
            <div className="sj-progress-bar">
              <div className="sj-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div className="sj-toolbar-row">
            {/* Bộ lọc 4 quầy chợ thật khớp 100% cột `ingredient.market_stall` trong PostgreSQL */}
            <nav className="sj-filter-tabs" aria-label="Lọc theo quầy chợ">
              <button
                type="button"
                className={activeGroupTab === 'all' ? 'is-active' : ''}
                onClick={() => setActiveGroupTab('all')}
              >
                Tất cả
              </button>
              {GROCERY_GROUPS.map(g => (
                <button
                  key={g.key}
                  type="button"
                  className={activeGroupTab === g.key ? 'is-active' : ''}
                  onClick={() => setActiveGroupTab(g.key)}
                >
                  {g.label}
                </button>
              ))}
            </nav>

            <div className="sj-toolbar-actions">
              {/* Chỉ hiển thị chức năng Xóa hết khi trong sổ đi chợ còn nguyên liệu */}
              {total > 0 && (
                confirmClearAll ? (
                  <div className="sj-confirm-del sj-confirm-clear-all">
                    <button
                      type="button"
                      className="sj-del-yes"
                      disabled={clearingAll}
                      onClick={handleConfirmClearAll}
                    >
                      {clearingAll ? 'Đang xóa…' : 'Xác nhận xóa hết'}
                    </button>
                    <button
                      type="button"
                      className="sj-del-no"
                      disabled={clearingAll}
                      onClick={() => setConfirmClearAll(false)}
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="sj-btn-danger-ghost"
                    onClick={() => setConfirmClearAll(true)}
                    title="Xóa toàn bộ nguyên liệu trong sổ đi chợ"
                  >
                    <Trash2 size={14} strokeWidth={2} />
                    <span>Xóa hết</span>
                  </button>
                )
              )}

              <button
                type="button"
                className={`sj-btn-ghost${fridgeOpen ? ' is-open' : ''}`}
                onClick={() => setFridgeOpen(o => !o)}
                aria-expanded={fridgeOpen}
              >
                <Refrigerator size={15} strokeWidth={2} />
                <span>Tủ lạnh ({fridgeCount})</span>
              </button>

              <button
                type="button"
                className="sj-btn-accent"
                onClick={() => setAddOpen(o => !o)}
                aria-expanded={addOpen}
              >
                <Plus size={15} strokeWidth={2.2} />
                <span>Thêm nguyên liệu</span>
              </button>
            </div>
          </div>
        </div>

        {/* Ngăn Tủ lạnh (thanh tìm & thêm đồng bộ với Thêm nguyên liệu + hiển thị, sửa và xóa nguyên liệu) */}
        {fridgeOpen && (
          <div className="sj-drawer" ref={fridgeDrawerRef}>
            <div className="sj-drawer-head">
              <div>
                <strong>Tủ lạnh có sẵn</strong>
                <p>Danh sách nguyên liệu đang có sẵn trong tủ lạnh (tự động cập nhật khi bạn tích đã mua ở sổ đi chợ).</p>
              </div>
              <button
                type="button"
                className="sj-icon-close"
                aria-label="Đóng tủ lạnh"
                onClick={() => setFridgeOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {/* Thanh tìm kiếm & thêm nhanh vào tủ lạnh (đồng bộ thiết kế, tìm theo từ & lọc đơn vị thật từ DB) */}
            <form className="sj-add-fields" onSubmit={handleFridgeAddSubmit}>
              <div className="sj-field sj-field-name" ref={fridgeSuggestWrapRef}>
                <label htmlFor="sj-fridge-input-name">Tên nguyên liệu</label>
                <div className="sj-input-box">
                  <Search size={15} strokeWidth={2} className="sj-input-ico" aria-hidden="true" />
                  <input
                    ref={fridgeNameInputRef}
                    id="sj-fridge-input-name"
                    type="text"
                    value={fridgeName}
                    onChange={e => {
                      setFridgeName(e.target.value)
                      setSelectedFridgeIngredient(null)
                      setShowFridgeSuggestions(Boolean(e.target.value.trim()))
                    }}
                    onFocus={() => {
                      if (!selectedFridgeIngredient && fridgeName.trim()) setShowFridgeSuggestions(true)
                    }}
                    placeholder="Ví dụ: Thịt gà ta, Thịt bò, Cà chua..."
                    autoComplete="off"
                  />
                </div>

                {showFridgeSuggestions && fridgeName.trim() && (
                  <div className="sj-suggest-box" role="listbox">
                    {fridgeSuggestions.length > 0 ? (
                      fridgeSuggestions.map(s => (
                        <button
                          key={s.ingredient_id}
                          type="button"
                          role="option"
                          className="sj-suggest-row"
                          onMouseDown={e => {
                            e.preventDefault()
                            handlePickFridgeSuggestion(s)
                          }}
                        >
                          <div>
                            <strong>{s.ingredient_name}</strong>
                            <span>{s.food_group}</span>
                          </div>
                          <small>{s.market_stall}</small>
                        </button>
                      ))
                    ) : (
                      <div className="sj-suggest-status is-warn">
                        Không tìm thấy nguyên liệu phù hợp trong danh mục.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="sj-field">
                <label htmlFor="sj-fridge-input-qty">Số lượng</label>
                <input
                  id="sj-fridge-input-qty"
                  type="text"
                  value={fridgeQty}
                  onChange={e => setFridgeQty(e.target.value)}
                  placeholder="1"
                />
              </div>

              <div className="sj-field">
                <label htmlFor="sj-fridge-input-unit">Đơn vị</label>
                <select
                  id="sj-fridge-input-unit"
                  value={effectiveFridgeUnit}
                  onChange={e => setFridgeUnit(e.target.value)}
                >
                  {fridgeAllowedUnits.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>

              <div className="sj-add-submit">
                <button type="submit" className="sj-btn-primary" disabled={savingFridgeAdd}>
                  <Plus size={15} strokeWidth={2.2} />
                  <span>{savingFridgeAdd ? 'Đang lưu…' : 'Thêm'}</span>
                </button>
              </div>
            </form>

            {isAuthenticated ? (
              fridgeRecords.length > 0 ? (
                <div className="sj-fridge-chips">
                  {fridgeRecords.map(rec => (
                    <span key={rec.ingredient_id} className="sj-fridge-chip">
                      <span>
                        {rec.ingredient_name} ({rec.quantity} {rec.unit})
                      </span>
                      <button
                        type="button"
                        className="sj-fridge-chip-edit"
                        aria-label={`Sửa ${rec.ingredient_name} trong tủ lạnh`}
                        title="Sửa số lượng / đơn vị"
                        onClick={() => startEditFridgeItem(rec)}
                      >
                        <Pencil size={11} strokeWidth={2.2} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Bỏ ${rec.ingredient_name} khỏi tủ lạnh`}
                        title="Xóa khỏi tủ lạnh"
                        onClick={() => handleDeleteFridgeRecord(rec)}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="sj-fridge-empty">
                  Tủ lạnh hiện chưa có nguyên liệu nào. Khi bạn tích đã mua ở sổ đi chợ, nguyên liệu sẽ tự động lưu tại đây.
                </p>
              )
            ) : fridgeItems.length > 0 ? (
              <div className="sj-fridge-chips">
                {fridgeItems.map(item => (
                  <span key={item} className="sj-fridge-chip">
                    <span>{item}</span>
                    <button
                      type="button"
                      aria-label={`Bỏ ${item} khỏi tủ lạnh`}
                      onClick={() => removeFridgeItem(item)}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="sj-fridge-empty">
                Tủ lạnh hiện chưa có nguyên liệu nào. Khi bạn tích đã mua ở sổ đi chợ, nguyên liệu sẽ tự động lưu tại đây.
              </p>
            )}

            {/* Thanh chỉnh sửa nhanh số lượng & đơn vị của 1 thực phẩm tủ lạnh */}
            {isAuthenticated && editingFridgeId && (
              <form className="sj-fridge-edit-bar" onSubmit={handleSaveFridgeEdit}>
                <span className="sj-fridge-edit-label">
                  Đang sửa: <strong>{editFridgeName}</strong>
                </span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="sj-fridge-qty"
                  value={editFridgeQty}
                  onChange={e => setEditFridgeQty(e.target.value)}
                  aria-label="Sửa số lượng trong tủ lạnh"
                />
                <select
                  className="sj-fridge-unit"
                  value={editFridgeUnit}
                  onChange={e => setEditFridgeUnit(e.target.value)}
                  aria-label="Sửa đơn vị trong tủ lạnh"
                >
                  {editUnitOptions.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
                <div className="sj-fridge-edit-actions">
                  <button type="submit" className="sj-btn-accent" disabled={savingFridgeEdit}>
                    {savingFridgeEdit ? 'Đang lưu…' : 'Lưu'}
                  </button>
                  <button
                    type="button"
                    className="sj-btn-ghost"
                    onClick={() => setEditingFridgeId(null)}
                  >
                    Hủy
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Form Thêm nguyên liệu (Inline trong sổ trên Desktop / Bottom Sheet trên Mobile) */}
        {addOpen && (
          <>
            <div
              className="sj-sheet-backdrop"
              aria-hidden="true"
              onClick={() => setAddOpen(false)}
            />
            <form
              className="sj-add-sheet"
              onSubmit={handleAddSubmit}
              role="dialog"
              aria-label="Thêm nguyên liệu"
            >
              <div className="sj-drawer-head">
                <strong>Thêm nguyên liệu mới</strong>
                <button
                  type="button"
                  className="sj-icon-close"
                  aria-label="Đóng"
                  onClick={() => setAddOpen(false)}
                >
                  <X size={17} />
                </button>
              </div>

              <div className="sj-add-fields">
                <div className="sj-field sj-field-name" ref={suggestWrapRef}>
                  <label htmlFor="sj-input-name">Tên nguyên liệu</label>
                  <div className="sj-input-box">
                    <Search size={15} strokeWidth={2} className="sj-input-ico" aria-hidden="true" />
                    <input
                      ref={nameInputRef}
                      id="sj-input-name"
                      type="text"
                      value={itemName}
                      onChange={e => handleNameChange(e.target.value)}
                      onFocus={() => {
                        if (!selectedIngredient && itemName.trim()) setShowSuggestions(true)
                      }}
                      placeholder="Ví dụ: Thịt bò, Cà chua, Trứng gà..."
                      autoComplete="off"
                    />
                  </div>

                  {showSuggestions && itemName.trim() && (
                    <div className="sj-suggest-box" role="listbox">
                      {addSuggestions.length > 0 ? (
                        addSuggestions.map(s => (
                          <button
                            key={s.ingredient_id}
                            type="button"
                            role="option"
                            className="sj-suggest-row"
                            onMouseDown={e => {
                              e.preventDefault()
                              handlePickSuggestion(s)
                            }}
                          >
                            <div>
                              <strong>{s.ingredient_name}</strong>
                              <span>{s.food_group}</span>
                            </div>
                            <small>{s.market_stall}</small>
                          </button>
                        ))
                      ) : (
                        <div className="sj-suggest-status">
                          Không có gợi ý trùng khớp — bạn vẫn có thể bấm Thêm.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="sj-field">
                  <label htmlFor="sj-input-qty">Số lượng</label>
                  <input
                    id="sj-input-qty"
                    type="text"
                    value={itemQty}
                    onChange={e => setItemQty(e.target.value)}
                    placeholder="1"
                  />
                </div>

                <div className="sj-field">
                  <label htmlFor="sj-input-unit">Đơn vị</label>
                  <select
                    id="sj-input-unit"
                    value={effectiveItemUnit}
                    onChange={e => setItemUnit(e.target.value)}
                  >
                    {addAllowedUnits.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>

                <div className="sj-add-submit">
                  <button type="submit" className="sj-btn-primary">
                    <Plus size={15} strokeWidth={2.2} />
                    <span>Thêm</span>
                  </button>
                </div>
              </div>
            </form>
          </>
        )}

        {/* Nội dung chính của Cuốn sổ */}
        {total === 0 ? (
          <div className="sj-empty">
            <h2>Sổ đi chợ đang trống</h2>
            <p>
              Hãy thêm nguyên liệu phát sinh hoặc lấy tự động toàn bộ nguyên liệu từ thực đơn tuần của gia đình.
            </p>
            <div className="sj-empty-actions">
              <button type="button" className="sj-btn-primary" onClick={() => setAddOpen(true)}>
                <Plus size={15} strokeWidth={2} />
                <span>Thêm nguyên liệu</span>
              </button>
              {onNavigate && (
                <button
                  type="button"
                  className="sj-link-action"
                  onClick={() => onNavigate('plan')}
                >
                  <span>Đi tới Lên thực đơn</span>
                  <ArrowRight size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="sj-layout">
            {/* CỘT TRÁI (68%): DANH SÁCH NGUYÊN LIỆU MỞ + ĐÃ MUA */}
            <div className="sj-main-col">
              {activeDishFilter && (
                <div className="sj-active-dish-bar">
                  <span>
                    Đang lọc nguyên liệu cho món <strong>{activeDishFilter.name}</strong>
                  </span>
                  <div className="sj-active-dish-actions">
                    {onShowRecipe && (
                      <button
                        type="button"
                        className="sj-active-dish-recipe"
                        onClick={() => onShowRecipe(activeDishFilter.id)}
                      >
                        Xem công thức
                      </button>
                    )}
                    <button
                      type="button"
                      className="sj-active-dish-clear"
                      onClick={() => setSelectedDishId(null)}
                    >
                      Hiện tất cả
                    </button>
                  </div>
                </div>
              )}

              {visibleGroups.length === 0 ? (
                <div className="sj-all-done">
                  <p>
                    {activeDishFilter
                      ? `Không còn nguyên liệu chưa mua cho món "${activeDishFilter.name}".`
                      : activeGroupTab !== 'all'
                        ? `Không có nguyên liệu cần mua ở "${activeGroupLabel}".`
                        : 'Mọi nguyên liệu cần thiết đã được chọn mua xong.'}
                  </p>
                </div>
              ) : (
                <div className="sj-groups">
                  {visibleGroups.map(group => {
                    const isCollapsed = collapsedGroups.has(group.key)
                    return (
                      <section
                        key={group.key}
                        id={`sj-group-${group.key}`}
                        className="sj-group"
                        aria-labelledby={`sj-g-${group.key}`}
                      >
                        <button
                          type="button"
                          className="sj-group-head"
                          onClick={() => toggleGroupCollapse(group.key)}
                          aria-expanded={!isCollapsed}
                        >
                          <span className="sj-group-title-wrap">
                            {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                            <h2 id={`sj-g-${group.key}`}>{group.label}</h2>
                          </span>
                          <span className="sj-group-count">{group.items.length} món</span>
                        </button>

                        {!isCollapsed && (
                          <ul className="sj-rows">
                            {group.items.map(item => {
                              const mealRefs = findMealsForIngredient(item.name)
                              const isEditing = editingIdx === item.idx
                              const isConfirmDel = confirmDeleteIdx === item.idx
                              return (
                                <li key={item.idx} className="sj-row">
                                  <div className="sj-row-left">
                                    <button
                                      type="button"
                                      className="sj-check-hit"
                                      onClick={() => handleToggleCheckGroupItem(item, true)}
                                      aria-label={`Đánh dấu đã mua ${item.name}`}
                                    >
                                      <span className="sj-circle" aria-hidden="true" />
                                      <span className="sj-item-name">{item.name}</span>
                                    </button>

                                    {mealRefs.length > 0 && (
                                      <div className="sj-meal-context">
                                        <span>Phục vụ:</span>
                                        {mealRefs.slice(0, 2).map((dish, mIdx) => (
                                          <span key={dish.id}>
                                            {mIdx > 0 && ', '}
                                            {onShowRecipe ? (
                                              <button
                                                type="button"
                                                className="sj-meal-link"
                                                onClick={() => onShowRecipe(dish.id)}
                                              >
                                                {dish.name}
                                              </button>
                                            ) : (
                                              dish.name
                                            )}
                                          </span>
                                        ))}
                                        {mealRefs.length > 2 && <span> +{mealRefs.length - 2} món</span>}
                                      </div>
                                    )}
                                  </div>

                                  <div className="sj-row-right">
                                    {isEditing ? (
                                      <form
                                        className="sj-qty-edit"
                                        onSubmit={e => {
                                          e.preventDefault()
                                          saveEditQty(item)
                                        }}
                                      >
                                        <input
                                          type="text"
                                          autoFocus
                                          value={editingQty}
                                          onChange={e => setEditingQty(e.target.value)}
                                          onKeyDown={e => {
                                            if (e.key === 'Escape') setEditingIdx(null)
                                          }}
                                          aria-label={`Sửa số lượng ${item.name}`}
                                        />
                                        <button type="submit" className="sj-qty-save">Lưu</button>
                                        <button
                                          type="button"
                                          className="sj-qty-cancel"
                                          onClick={() => setEditingIdx(null)}
                                        >
                                          Hủy
                                        </button>
                                      </form>
                                    ) : (
                                      <button
                                        type="button"
                                        className="sj-qty-btn"
                                        onClick={() => startEditQty(item)}
                                        title="Bấm để sửa số lượng hoặc quầy chợ"
                                      >
                                        {item.qty}
                                      </button>
                                    )}

                                    {isConfirmDel ? (
                                      <div className="sj-confirm-del">
                                        <button
                                          type="button"
                                          className="sj-del-yes"
                                          onClick={() => handleConfirmDelete(item)}
                                        >
                                          Xóa?
                                        </button>
                                        <button
                                          type="button"
                                          className="sj-del-no"
                                          onClick={() => setConfirmDeleteIdx(null)}
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        className="sj-del-btn"
                                        onClick={() => {
                                          setConfirmDeleteIdx(item.idx)
                                          setEditingIdx(null)
                                        }}
                                        aria-label={`Xóa ${item.name}`}
                                        title="Xóa nguyên liệu"
                                      >
                                        <Trash2 size={15} strokeWidth={1.8} />
                                      </button>
                                    )}
                                  </div>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </section>
                    )
                  })}
                </div>
              )}

              {/* F. COMPLETED ITEMS ("Đã mua – X nguyên liệu") */}
              {completedItems.length > 0 && (
                <section className="sj-completed" aria-label="Nguyên liệu đã mua">
                  <div className="sj-completed-head">
                    <button
                      type="button"
                      className="sj-completed-toggle"
                      onClick={() => setCompletedOpen(o => !o)}
                      aria-expanded={completedOpen}
                    >
                      {completedOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                      <span>Đã mua – {completedItems.length} nguyên liệu</span>
                    </button>

                    {confirmClearDone ? (
                      <div className="sj-confirm-del">
                        <button type="button" className="sj-del-yes" onClick={handleClearDone}>
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          className="sj-del-no"
                          onClick={() => setConfirmClearDone(false)}
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="sj-clear-done"
                        onClick={() => setConfirmClearDone(true)}
                      >
                        Xóa đã mua
                      </button>
                    )}
                  </div>

                  {completedOpen && (
                    <ul className="sj-rows sj-rows--done">
                      {completedItems.map(item => (
                        <li key={item.idx} className="sj-row is-done">
                          <button
                            type="button"
                            className="sj-check-hit"
                            onClick={() => handleToggleCheckGroupItem(item, false)}
                            aria-label={`Bỏ đánh dấu đã mua ${item.name}`}
                          >
                            <span className="sj-circle is-checked" aria-hidden="true">
                              <Check size={12} strokeWidth={2.6} />
                            </span>
                            <span className="sj-done-copy">
                              <strong className="sj-item-name">{item.name}</strong>
                              <small>{item.groupLabel}</small>
                            </span>
                          </button>
                          <span className="sj-done-qty">{item.qty}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>

            {/* CỘT PHẢI (32%, STICKY): MÓN ĂN TRONG THỰC ĐƠN & ĐI NHANH THEO QUẦY */}
            <aside className="sj-side-col" aria-label="Thông tin hỗ trợ đi chợ">
              <div className="sj-side-panel">
                {/* Khối 1: Món ăn trong thực đơn */}
                <div className="sj-side-block">
                  <div className="sj-side-head">
                    <h3>Món ăn trong thực đơn</h3>
                    {menuDishesSummary.length > 0 && (
                      <span>{menuDishesSummary.length} món</span>
                    )}
                  </div>

                  {menuDishesSummary.length > 0 ? (
                    <ul className="sj-side-list">
                      {menuDishesSummary.slice(0, 6).map(dish => {
                        const isActive = selectedDishId === dish.id
                        return (
                          <li key={dish.id}>
                            <button
                              type="button"
                              className={`sj-side-dish-btn${isActive ? ' is-active' : ''}`}
                              onClick={() =>
                                setSelectedDishId(cur => (cur === dish.id ? null : dish.id))
                              }
                            >
                              <span className="sj-side-dish-name">{dish.name}</span>
                              {dish.needCount > 0 && (
                                <span className="sj-side-count">{dish.needCount} nguyên liệu</span>
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <div className="sj-side-empty">
                      <p>Chưa có món ăn nào từ thực đơn tuần gắn với danh sách.</p>
                      {onNavigate && (
                        <button
                          type="button"
                          className="sj-side-link"
                          onClick={() => onNavigate('plan')}
                        >
                          Mở Lên thực đơn
                          <ArrowRight size={13} strokeWidth={2} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Khối 2: Đi nhanh theo quầy */}
                <div className="sj-side-block">
                  <div className="sj-side-head">
                    <h3>Đi nhanh theo quầy</h3>
                    {remaining > 0 && <span>Còn {remaining}</span>}
                  </div>

                  {nonEmptyGroups.length > 0 ? (
                    <ul className="sj-side-list">
                      {nonEmptyGroups.map(g => (
                        <li key={g.key}>
                          <button
                            type="button"
                            className="sj-side-jump-btn"
                            onClick={() => jumpToGroup(g.key)}
                          >
                            <span>{g.label}</span>
                            <span className="sj-side-count">{g.items.length}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="sj-side-note">Đã chọn mua đủ tất cả các quầy.</p>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </section>
  )
}
