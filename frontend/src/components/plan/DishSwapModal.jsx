/**
 * @file components/plan/DishSwapModal.jsx
 * @description Hộp thoại dùng chung cho 3 luồng chọn món trên trang Lên thực đơn (đồng bộ `MealCustomizeModal`):
 *  - `mode="replace"`: Tùy chỉnh đổi 1 món trong bữa.
 *  - `mode="add"`: Chọn 1 món thêm vào 1 bữa cụ thể.
 *  - `mode="manual"`: Tự lên thực đơn cả ngày với 3 tab Bữa sáng · Bữa trưa · Bữa tối —
 *    người dùng lần lượt tích chọn món cho từng bữa, bữa nào không chọn sẽ tự động để trống.
 *
 * Tất cả dữ liệu đều lấy 100% từ PostgreSQL (`/api/v1/recipes`, `/api/v1/ingredients`),
 * tự động ẩn gợi ý nguyên liệu không có món thật và lọc tức thì khi gõ từ khóa.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  Clock,
  Flame,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  X,
} from 'lucide-react'
import dishFallback from '@/assets/dish-fallback.svg'
import { ingredientsApi, recipesApi, recommendationsApi } from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { getDishAllergyMatches } from '@/utils/allergies'

/** Các tùy chọn thời gian nấu tối đa cho món thay thế / thêm mới. */
const SWAP_TIME_OPTIONS = [
  { value: 0, label: 'Tất cả' },
  { value: 20, label: '≤ 20 phút' },
  { value: 30, label: '≤ 30 phút' },
  { value: 45, label: '≤ 45 phút' },
]

/** 3 tab bữa ăn trong chế độ Tự lên thực đơn (`mode="manual"`). */
const MANUAL_MEAL_TABS = [
  { key: 'breakfast', label: 'Bữa sáng', Icon: Sunrise, tone: 'breakfast' },
  { key: 'lunch', label: 'Bữa trưa', Icon: Sun, tone: 'lunch' },
  { key: 'dinner', label: 'Bữa tối', Icon: Moon, tone: 'dinner' },
]

/** Danh mục nguyên liệu chi tiết phổ biến để đối chiếu cùng nguyên liệu thực từ DB. */
const DETAILED_INGREDIENT_CATALOG = [
  'Thịt bò',
  'Bắp bò',
  'Thăn bò',
  'Nạm bò',
  'Gân bò',
  'Ba chỉ bò',
  'Sườn bò',
  'Thịt bò bằm',
  'Bò viên',
  'Thịt heo',
  'Thịt ba chỉ',
  'Sườn non',
  'Sườn heo',
  'Thịt băm',
  'Chân giò',
  'Thịt gà',
  'Ức gà',
  'Cánh gà',
  'Đùi gà',
  'Chân gà',
  'Thịt vịt',
  'Cá hồi',
  'Cá lóc',
  'Cá thu',
  'Cá diêu hồng',
  'Cá basa',
  'Cá nục',
  'Chả cá',
  'Tôm',
  'Mực',
  'Cua',
  'Ngao',
  'Trứng gà',
  'Trứng cút',
  'Trứng muối',
  'Đậu hũ',
  'Cà chua',
  'Nấm',
  'Cà rốt',
  'Khoai tây',
  'Rau muống',
  'Bông cải',
  'Bí đỏ',
  'Dưa leo',
  'Măng',
  'Su su',
]

/** Các nguyên liệu gợi ý nhanh hiển thị khi ô tìm kiếm đang trống. */
const DEFAULT_VISIBLE_INGREDIENTS = [
  'Thịt bò',
  'Thịt heo',
  'Thịt ba chỉ',
  'Sườn non',
  'Thịt gà',
  'Cá hồi',
  'Cá lóc',
  'Tôm',
  'Trứng gà',
  'Đậu hũ',
  'Cà chua',
  'Nấm',
]

/** Thoát ký tự đặc biệt trước khi ghép biểu thức chính quy tiếng Việt. */
function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Kiểm tra khớp nguyên cụm từ theo ranh giới từ tiếng Việt
 * (tránh lỗi "cá" khớp nhầm vào "cánh gà" hoặc "bò" khớp nhầm vào "bó xôi").
 */
function containsWholePhrase(text, phrase) {
  const hay = String(text || '').toLowerCase()
  const needle = String(phrase || '').trim().toLowerCase()
  if (!hay || !needle) return false
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(needle)}(?=$|[^\\p{L}\\p{N}])`, 'u')
  return pattern.test(hay)
}

/** Kiểm tra món ăn có chứa nguyên liệu (khớp nguyên từ trên tên món HOẶC danh sách nguyên liệu thật của công thức). */
function dishContainsIngredient(dish, ingredientName) {
  if (!dish || !ingredientName) return false
  const cleanName = stripDishEmoji(dish.name || '').toLowerCase()
  if (containsWholePhrase(cleanName, ingredientName)) return true
  if (Array.isArray(dish.rawIngredients)) {
    if (dish.rawIngredients.some(ri => containsWholePhrase(ri?.ingredient_name || '', ingredientName))) {
      return true
    }
  }
  if (Array.isArray(dish.ingredients)) {
    if (dish.ingredients.some(ing => containsWholePhrase(String(ing || ''), ingredientName))) {
      return true
    }
  }
  return false
}

/** Kiểm tra món ăn có khớp từ khóa tìm kiếm tự do (tên món, mô tả hoặc nguyên liệu). */
function dishMatchesSearchQuery(dish, query) {
  const kw = String(query || '').trim().toLowerCase()
  if (!kw) return true
  if (dishContainsIngredient(dish, kw)) return true
  const cleanName = stripDishEmoji(dish.name || '').toLowerCase()
  const desc = String(dish.desc || '').toLowerCase()
  if (!kw.includes(' ') && kw.length <= 3) {
    return containsWholePhrase(cleanName, kw) || containsWholePhrase(desc, kw)
  }
  return cleanName.includes(kw) || desc.includes(kw)
}

/** Viết hoa chữ cái đầu cho tên nguyên liệu lấy từ bảng `ingredient` / `recipe_ingredient`. */
function formatIngredientLabel(raw) {
  const clean = String(raw || '').trim()
  if (!clean) return ''
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

/**
 * Hộp thoại Tùy chỉnh đổi món / Thêm món / Tự lên thực đơn 3 bữa.
 *
 * @param {object} props
 * @param {boolean} props.open - Trạng thái hiển thị hộp thoại.
 * @param {'replace'|'add'|'manual'} [props.mode='replace'] - Chế độ đổi món, thêm món hay tự lên thực đơn 3 bữa.
 * @param {string} [props.dayLabel] - Tên thứ đang chọn (VD: `Thứ Sáu`).
 * @param {'breakfast'|'lunch'|'dinner'} [props.mealKey='lunch'] - Khóa bữa ăn (cho chế độ `replace` / `add`).
 * @param {string} [props.mealLabel] - Nhãn bữa ăn hiển thị (VD: `Bữa sáng`, `Bữa trưa`).
 * @param {object|null} [props.currentDish] - Món hiện tại đang được đổi (nếu có).
 * @param {Array<number|string>} [props.excludeIds] - Danh sách ID món đã xuất hiện trong ngày.
 * @param {Array<object>} [props.candidatesPool] - Kho món cục bộ đã nạp sẵn.
 * @param {Array<object>} [props.members] - Danh sách thành viên gia đình để kiểm tra dị ứng.
 * @param {number[]} [props.familyProfileIds] - Danh sách `profile_id` gọi Recommendation API.
 * @param {boolean} [props.isAuthenticated] - Trạng thái đăng nhập.
 * @param {() => void} props.onClose - Callback đóng hộp thoại.
 * @param {(dish: object) => void} [props.onSelectDish] - Callback xác nhận 1 món (`replace` / `add`).
 * @param {(mealsMap: { breakfast: object[], lunch: object[], dinner: object[] }) => void} [props.onSaveManualPlan] - Callback lưu thực đơn 3 bữa (`manual`).
 */
export default function DishSwapModal({
  open,
  mode = 'replace',
  dayLabel = 'Hôm nay',
  mealKey = 'lunch',
  mealLabel = 'Bữa ăn',
  currentDish = null,
  excludeIds = [],
  candidatesPool = [],
  members = [],
  familyProfileIds = [],
  isAuthenticated = false,
  onClose,
  onSelectDish,
  onSaveManualPlan,
}) {
  const isManual = mode === 'manual'
  const isReplace = mode === 'replace'

  const [searchText, setSearchText] = useState('')
  const [maxCookTime, setMaxCookTime] = useState(0)
  const [onlySafeFamily, setOnlySafeFamily] = useState(true)

  // Chế độ Tự lên thực đơn (`mode="manual"`): tab bữa đang chọn + danh sách món đã tích cho từng bữa Sáng/Trưa/Tối
  const [manualMealTab, setManualMealTab] = useState('breakfast')
  const [manualSelections, setManualSelections] = useState({
    breakfast: [],
    lunch: [],
    dinner: [],
  })

  // Danh sách nguyên liệu đã tích chọn + gợi ý nguyên liệu từ `/api/v1/ingredients`
  const currentDishId = currentDish?.id ?? null
  const modalSyncKey = open ? `${mode}:${mealKey}:${currentDishId ?? ''}` : 'closed'
  const [prevModalSyncKey, setPrevModalSyncKey] = useState(modalSyncKey)
  const [selectedIngredients, setSelectedIngredients] = useState([])
  const [rawRemoteIngSuggestions, setRawRemoteIngSuggestions] = useState([])
  const [settledIngKw, setSettledIngKw] = useState('')

  // Danh sách món truy vấn trực tiếp từ `/api/v1/recipes` + món người dùng đang chọn (chế độ 1 món)
  const [remoteDishes, setRemoteDishes] = useState([])
  const [loadingDishes, setLoadingDishes] = useState(false)
  const [selectedDish, setSelectedDish] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Đặt lại bộ lọc và lựa chọn mỗi khi mở modal
  if (modalSyncKey !== prevModalSyncKey) {
    setPrevModalSyncKey(modalSyncKey)
    if (open) {
      setSearchText('')
      setMaxCookTime(0)
      setOnlySafeFamily(true)
      setManualMealTab('breakfast')
      setManualSelections({ breakfast: [], lunch: [], dinner: [] })
      setSelectedIngredients([])
      setRawRemoteIngSuggestions([])
      setSettledIngKw('')
      setSelectedDish(null)
      setSubmitting(false)
    }
  }

  // Đóng nhanh hộp thoại bằng phím Escape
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

  const trimmedIngKw = searchText.trim()
  const remoteIngSuggestions = useMemo(
    () => (open && trimmedIngKw.length >= 1 ? rawRemoteIngSuggestions : []),
    [open, trimmedIngKw, rawRemoteIngSuggestions]
  )
  const loadingIngs = Boolean(open && trimmedIngKw.length >= 1 && settledIngKw !== trimmedIngKw)

  // Truy vấn danh sách nguyên liệu từ `/api/v1/ingredients` theo ô tìm kiếm chính
  useEffect(() => {
    if (!open || trimmedIngKw.length < 1) {
      return undefined
    }
    let active = true
    const timer = setTimeout(() => {
      ingredientsApi
        .list({ q: trimmedIngKw, limit: 60 })
        .then(({ items }) => {
          if (!active) return
          const names = (items || [])
            .map(it => formatIngredientLabel(it?.ingredient_name))
            .filter(Boolean)
          setRawRemoteIngSuggestions(names)
        })
        .catch(() => {
          if (active) setRawRemoteIngSuggestions([])
        })
        .finally(() => {
          if (active) setSettledIngKw(trimmedIngKw)
        })
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, trimmedIngKw])

  // Truy vấn trực tiếp `/api/v1/recipes` theo từ khóa tìm kiếm, nguyên liệu đã tích chọn và thời gian nấu
  useEffect(() => {
    if (!open) return undefined
    let active = true
    const timer = setTimeout(async () => {
      setLoadingDishes(true)
      try {
        const kw = searchText.trim()
        const maxTimeParam = maxCookTime > 0 ? maxCookTime : undefined
        const requests = []

        if (kw) {
          requests.push(recipesApi.list({ q: kw, max_time: maxTimeParam, limit: 100 }))
        }
        if (selectedIngredients.length > 0) {
          selectedIngredients.slice(0, 3).forEach(ing => {
            requests.push(recipesApi.list({ q: ing, max_time: maxTimeParam, limit: 100 }))
          })
        }
        if (requests.length === 0) {
          requests.push(recipesApi.list({ max_time: maxTimeParam, limit: 48 }))
        }

        const settled = await Promise.allSettled(requests)
        if (!active) return
        const merged = new Map()
        settled.forEach(res => {
          if (res.status === 'fulfilled' && Array.isArray(res.value?.items)) {
            res.value.items.forEach(d => {
              if (d?.id) merged.set(d.id, d)
            })
          }
        })
        setRemoteDishes(Array.from(merged.values()))
      } catch {
        if (active) setRemoteDishes([])
      } finally {
        if (active) setLoadingDishes(false)
      }
    }, 180)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, searchText, selectedIngredients, maxCookTime])

  // Hợp nhất dữ liệu trực tiếp từ API + kho món cục bộ, áp dụng lọc thời gian & an toàn dị ứng
  const baseEligibleDishes = useMemo(() => {
    const map = new Map()
    ;[...remoteDishes, ...(candidatesPool || [])].forEach(d => {
      if (d?.id && !map.has(d.id)) map.set(d.id, d)
    })

    return Array.from(map.values()).filter(dish => {
      if (isReplace && currentDishId && dish.id === currentDishId) return false
      if (maxCookTime > 0 && (Number(dish.time) || 30) > maxCookTime) return false
      if (onlySafeFamily && getDishAllergyMatches(dish, members).length > 0) return false
      return true
    })
  }, [remoteDishes, candidatesPool, isReplace, currentDishId, maxCookTime, onlySafeFamily, members])

  // Tập món thỏa mãn TẤT CẢ nguyên liệu người dùng đã tích chọn
  const dishesMatchingSelected = useMemo(() => {
    if (selectedIngredients.length === 0) return baseEligibleDishes
    return baseEligibleDishes.filter(dish =>
      selectedIngredients.every(ing => dishContainsIngredient(dish, ing))
    )
  }, [baseEligibleDishes, selectedIngredients])

  // Danh sách món hiển thị cuối cùng
  const filteredDishes = useMemo(() => {
    const kw = searchText.trim()
    const list = kw
      ? dishesMatchingSelected.filter(dish => dishMatchesSearchQuery(dish, kw))
      : dishesMatchingSelected

    const limitCount = kw || selectedIngredients.length > 0 ? 60 : 24
    return [...list]
      .sort((a, b) => {
        const aUsed = excludeIds.includes(a.id) ? 1 : 0
        const bUsed = excludeIds.includes(b.id) ? 1 : 0
        if (aUsed !== bUsed) return aUsed - bUsed
        return (Number(a.time) || 30) - (Number(b.time) || 30)
      })
      .slice(0, limitCount)
  }, [dishesMatchingSelected, searchText, selectedIngredients.length, excludeIds])

  // Chỉ giữ lại các gợi ý nguyên liệu THỰC SỰ CÓ MÓN trong dữ liệu
  const visibleIngredientOptions = useMemo(() => {
    const kw = searchText.trim().toLowerCase()

    const candidateNames = new Map()
    const registerCandidate = raw => {
      const label = formatIngredientLabel(raw)
      if (!label || label.length > 36) return
      const key = label.toLowerCase()
      if (!candidateNames.has(key)) candidateNames.set(key, label)
    }

    if (!kw) {
      DEFAULT_VISIBLE_INGREDIENTS.forEach(registerCandidate)
    } else {
      baseEligibleDishes.forEach(dish => {
        if (!Array.isArray(dish.rawIngredients)) return
        dish.rawIngredients.forEach(ri => {
          const nm = String(ri?.ingredient_name || '').trim()
          if (nm && containsWholePhrase(nm, kw)) registerCandidate(nm)
        })
      })
      DETAILED_INGREDIENT_CATALOG.forEach(name => {
        if (containsWholePhrase(name, kw)) registerCandidate(name)
      })
      remoteIngSuggestions.forEach(name => {
        if (containsWholePhrase(name, kw)) registerCandidate(name)
      })
    }

    const scored = []
    candidateNames.forEach((label, key) => {
      const isChecked = selectedIngredients.some(s => s.toLowerCase() === key)
      const poolToCount = isChecked
        ? baseEligibleDishes
        : selectedIngredients.length > 0
          ? dishesMatchingSelected
          : baseEligibleDishes
      let count = 0
      for (let i = 0; i < poolToCount.length; i += 1) {
        if (dishContainsIngredient(poolToCount[i], label)) count += 1
      }
      if (count > 0 || isChecked) {
        scored.push({ label, count, isChecked })
      }
    })

    return scored
      .sort((a, b) => {
        if (a.isChecked !== b.isChecked) return a.isChecked ? -1 : 1
        if (b.count !== a.count) return b.count - a.count
        return a.label.length - b.label.length
      })
      .slice(0, 16)
  }, [searchText, baseEligibleDishes, dishesMatchingSelected, remoteIngSuggestions, selectedIngredients])

  if (!open) return null

  const activeManualList = manualSelections[manualMealTab] || []
  const activeManualMeta = MANUAL_MEAL_TABS.find(t => t.key === manualMealTab) || MANUAL_MEAL_TABS[0]
  const totalManualCount =
    manualSelections.breakfast.length + manualSelections.lunch.length + manualSelections.dinner.length

  function toggleIngredient(name) {
    const clean = String(name || '').trim()
    if (!clean) return
    const key = clean.toLowerCase()
    setSelectedIngredients(prev =>
      prev.some(item => item.toLowerCase() === key)
        ? prev.filter(item => item.toLowerCase() !== key)
        : [...prev, clean]
    )
    setSelectedDish(null)
  }

  /** Thêm hoặc gỡ một món khỏi bữa ăn đang mở trong chế độ Tự lên thực đơn 3 bữa. */
  function toggleManualDish(dish) {
    if (!dish?.id) return
    setManualSelections(prev => {
      const current = prev[manualMealTab] || []
      const exists = current.some(d => d.id === dish.id)
      return {
        ...prev,
        [manualMealTab]: exists ? current.filter(d => d.id !== dish.id) : [...current, dish],
      }
    })
  }

  function removeManualDish(targetMealKey, dishId) {
    setManualSelections(prev => ({
      ...prev,
      [targetMealKey]: (prev[targetMealKey] || []).filter(d => d.id !== dishId),
    }))
  }

  function handleResetFilters() {
    setSearchText('')
    setMaxCookTime(0)
    setOnlySafeFamily(true)
    setSelectedIngredients([])
    setSelectedDish(null)
    if (isManual) {
      setManualSelections({ breakfast: [], lunch: [], dinner: [] })
    }
  }

  /** Lưu kết quả tùy theo chế độ đang mở (`manual` 3 bữa hoặc `replace`/`add` 1 món). */
  async function handleSaveSwap() {
    if (submitting) return

    if (isManual) {
      if (totalManualCount === 0) return
      onSaveManualPlan?.(manualSelections)
      return
    }

    if (selectedDish?.id) {
      onSelectDish?.(selectedDish)
      return
    }

    setSubmitting(true)
    try {
      const freshPool = filteredDishes.filter(d => !excludeIds.includes(d.id))
      if (freshPool.length > 0) {
        const picked = freshPool[Math.floor(Math.random() * Math.min(5, freshPool.length))]
        onSelectDish?.(picked)
        return
      }
      if (filteredDishes.length > 0) {
        onSelectDish?.(filteredDishes[0])
        return
      }

      if (isAuthenticated) {
        const recs = await recommendationsApi.recommendDishes({
          profile_ids: familyProfileIds.length > 0 ? familyProfileIds : undefined,
          exclude_recipe_ids: [...excludeIds, currentDish?.id].filter(Boolean),
          limit: 6,
        })
        const validRec = (recs || []).find(r => r?.recipe?.id)
        if (validRec?.recipe) {
          onSelectDish?.(validRec.recipe)
          return
        }
      }

      const fallback = (candidatesPool || []).find(d => d?.id && d.id !== currentDish?.id)
      if (fallback) onSelectDish?.(fallback)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="mcm-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget && !submitting) onClose?.()
      }}
    >
      <div
        className="mcm-dialog dsm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsm-dialog-title"
      >
        {/* Tiêu đề hộp thoại đồng bộ với Modal Tùy chỉnh mâm cơm */}
        <header className="mcm-head">
          <div className="mcm-head-copy">
            <div className="mcm-title-row">
              {isReplace ? (
                <RefreshCw size={19} strokeWidth={2.2} className="mcm-title-ico" aria-hidden="true" />
              ) : (
                <SlidersHorizontal size={19} strokeWidth={2.2} className="mcm-title-ico" aria-hidden="true" />
              )}
              <h2 id="dsm-dialog-title">
                {isManual
                  ? 'Tự lên thực đơn'
                  : isReplace
                    ? 'Tùy chỉnh đổi món ăn'
                    : 'Chọn món thêm vào bữa ăn'}
              </h2>
              <span className="dsm-slot-pill">
                {isManual ? dayLabel : `${dayLabel} · ${mealLabel}`}
              </span>
            </div>
            <p className="mcm-subtitle">
              {isManual
                ? 'Chọn lần lượt các món cho Bữa sáng, Bữa trưa và Bữa tối. Bữa nào không chọn sẽ để trống.'
                : isReplace
                  ? 'Tìm theo tên món hoặc nguyên liệu, tích chọn lọc nhanh rồi chọn món thay thế và nhấn Lưu.'
                  : 'Tìm theo tên món hoặc nguyên liệu, tích chọn lọc nhanh để thêm món phù hợp vào bữa ăn.'}
            </p>
          </div>
          <button
            type="button"
            className="mcm-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại chọn món"
          >
            <X size={19} strokeWidth={2} />
          </button>
        </header>

        {/* Nội dung tìm kiếm, tab 3 bữa (nếu manual), tích chọn lọc nguyên liệu & danh sách món */}
        <div className="mcm-body dsm-body">
          {/* Chế độ Tự lên thực đơn: 3 tab Bữa sáng · Bữa trưa · Bữa tối để chọn tuần tự */}
          {isManual && (
            <section className="mcm-section dsm-manual-section">
              <div className="dsm-manual-tabs" role="tablist" aria-label="Chọn bữa để thêm món">
                {MANUAL_MEAL_TABS.map(tab => {
                  const TabIcon = tab.Icon
                  const pickedCount = (manualSelections[tab.key] || []).length
                  const active = manualMealTab === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`dsm-manual-tab dsm-manual-tab--${tab.tone}${active ? ' is-active' : ''}`}
                      onClick={() => setManualMealTab(tab.key)}
                    >
                      <span className="dsm-manual-tab-ico" aria-hidden="true">
                        <TabIcon size={15} strokeWidth={2.2} />
                      </span>
                      <span className="dsm-manual-tab-copy">
                        <strong>{tab.label}</strong>
                        <small>{pickedCount > 0 ? `${pickedCount} món` : 'Để trống'}</small>
                      </span>
                    </button>
                  )
                })}
              </div>

              {activeManualList.length > 0 && (
                <div className="dsm-manual-picked-strip" aria-label={`Các món đã chọn cho ${activeManualMeta.label}`}>
                  <span className="dsm-manual-picked-label">
                    Đã chọn cho {activeManualMeta.label}:
                  </span>
                  <div className="dsm-manual-picked-chips">
                    {activeManualList.map(dish => (
                      <button
                        key={dish.id}
                        type="button"
                        className="dsm-manual-picked-chip"
                        onClick={() => removeManualDish(manualMealTab, dish.id)}
                        title={`Bỏ ${stripDishEmoji(dish.name)}`}
                      >
                        <span>{stripDishEmoji(dish.name)}</span>
                        <X size={12} strokeWidth={2.4} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Ngữ cảnh món đang thay thế */}
          {isReplace && currentDish && (
            <div className="dsm-current-strip">
              <img
                src={sanitizeFoodImageUrl(currentDish.img, currentDish.id)}
                alt={stripDishEmoji(currentDish.name)}
                onError={e => {
                  e.currentTarget.onerror = null
                  e.currentTarget.src = dishFallback
                }}
              />
              <div className="dsm-current-info">
                <span className="dsm-current-kicker">Món hiện tại đang đổi</span>
                <strong>{stripDishEmoji(currentDish.name)}</strong>
              </div>
              <span className="dsm-current-meta">
                {currentDish.time} phút · {currentDish.cal}
              </span>
            </div>
          )}

          {/* 1. Ô tìm kiếm duy nhất (tên món hoặc nguyên liệu) + Khối tích chọn lọc ngay bên dưới */}
          <section className="mcm-section">
            <div className="dsm-search-box">
              <Search size={16} strokeWidth={2.1} className="dsm-search-ico" aria-hidden="true" />
              <input
                type="text"
                value={searchText}
                onChange={e => {
                  setSearchText(e.target.value)
                  setSelectedDish(null)
                }}
                placeholder="Tìm nhanh theo tên món ăn hoặc nguyên liệu (VD: bò, cá kho, canh chua, phở gà)..."
                aria-label="Tìm tên món ăn hoặc nguyên liệu"
              />
              {searchText && (
                <button
                  type="button"
                  className="dsm-search-clear"
                  onClick={() => setSearchText('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X size={14} strokeWidth={2.2} />
                </button>
              )}
            </div>

            {selectedIngredients.length > 0 && (
              <div className="dsm-selected-ings" aria-label="Nguyên liệu đang lọc">
                {selectedIngredients.map(ing => (
                  <button
                    key={ing}
                    type="button"
                    className="dsm-selected-pill"
                    onClick={() => toggleIngredient(ing)}
                    title={`Bỏ lọc ${ing}`}
                  >
                    <Check size={12} strokeWidth={2.6} aria-hidden="true" />
                    <span>{ing}</span>
                    <X size={12} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}

            {(visibleIngredientOptions.length > 0 || loadingIngs) && (
              <div className="dsm-ing-suggest-wrap">
                <div className="dsm-ing-suggest-head">
                  <span>
                    {searchText.trim()
                      ? `Nguyên liệu có trong dữ liệu khớp “${searchText.trim()}”`
                      : 'Nguyên liệu phổ biến — tích chọn để lọc'}
                  </span>
                  {(loadingIngs || loadingDishes) && (
                    <span className="dsm-ing-loading">Đang tìm...</span>
                  )}
                </div>

                {visibleIngredientOptions.length > 0 && (
                  <div className="dsm-ing-check-grid" role="group" aria-label="Danh sách tích chọn lọc nguyên liệu">
                    {visibleIngredientOptions.map(({ label, isChecked }) => (
                      <button
                        key={label}
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        className={`dsm-ing-check-item${isChecked ? ' is-checked' : ''}`}
                        onClick={() => toggleIngredient(label)}
                      >
                        <span className="dsm-ing-checkbox" aria-hidden="true">
                          {isChecked && <Check size={11} strokeWidth={3} />}
                        </span>
                        <span className="dsm-ing-name">{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. Thời gian nấu tối đa & Bộ lọc an toàn gia đình */}
          <section className="mcm-section">
            <div className="dsm-inline-head">
              <h3 className="mcm-label mcm-label--with-ico">
                <Clock size={15} strokeWidth={2} aria-hidden="true" />
                <span>Thời gian nấu tối đa:</span>
              </h3>
              <button
                type="button"
                className={`dsm-safe-toggle${onlySafeFamily ? ' is-active' : ''}`}
                onClick={() => {
                  setOnlySafeFamily(prev => !prev)
                  setSelectedDish(null)
                }}
                aria-pressed={onlySafeFamily}
              >
                <ShieldCheck size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>An toàn dị ứng gia đình</span>
              </button>
            </div>

            <div className="mcm-time-pills" role="radiogroup" aria-label="Chọn thời gian nấu tối đa">
              {SWAP_TIME_OPTIONS.map(opt => {
                const active = maxCookTime === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`mcm-time-pill${active ? ' is-active' : ''}`}
                    onClick={() => {
                      setMaxCookTime(opt.value)
                      setSelectedDish(null)
                    }}
                  >
                    {active && <Check size={13} strokeWidth={2.5} aria-hidden="true" />}
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 3. Lưới món ăn phù hợp từ dữ liệu thực tế */}
          <section className="mcm-section dsm-results-section">
            <div className="dsm-results-head">
              <h3 className="mcm-label">
                {isManual ? `Chọn món cho ${activeManualMeta.label}` : 'Gợi ý món phù hợp'}
              </h3>
              <span className="dsm-results-hint">
                {loadingDishes
                  ? 'Đang tìm món trong kho dữ liệu...'
                  : isManual
                    ? 'Bấm chọn nhiều món rồi chuyển sang tab bữa khác, xong nhấn Lưu'
                    : 'Chọn 1 món bên dưới hoặc bấm Lưu để đổi theo bộ lọc'}
              </span>
            </div>

            {filteredDishes.length > 0 ? (
              <div className="dsm-dish-grid">
                {filteredDishes.map(dish => {
                  const isPicked = isManual
                    ? activeManualList.some(d => d.id === dish.id)
                    : selectedDish?.id === dish.id
                  const allergyHits = getDishAllergyMatches(dish, members)
                  const cleanName = stripDishEmoji(dish.name)
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      className={`dsm-dish-card${isPicked ? ' is-selected' : ''}`}
                      onClick={() => {
                        if (isManual) toggleManualDish(dish)
                        else setSelectedDish(prev => (prev?.id === dish.id ? null : dish))
                      }}
                      onDoubleClick={() => {
                        if (!isManual) onSelectDish?.(dish)
                      }}
                    >
                      <img
                        src={sanitizeFoodImageUrl(dish.img, dish.id)}
                        alt={cleanName}
                        onError={e => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = dishFallback
                        }}
                      />
                      <div className="dsm-dish-info">
                        <strong>{cleanName}</strong>
                        <span className="dsm-dish-meta">
                          <span>
                            <Clock size={11} strokeWidth={2} aria-hidden="true" />
                            {dish.time}p
                          </span>
                          <span>
                            <Flame size={11} strokeWidth={2} aria-hidden="true" />
                            {dish.cal}
                          </span>
                        </span>
                        {allergyHits.length > 0 ? (
                          <span className="dsm-dish-badge is-warn">
                            Lưu ý: {allergyHits[0].allergy}
                          </span>
                        ) : (
                          <span className="dsm-dish-badge is-safe">Phù hợp gia đình</span>
                        )}
                      </div>
                      <span className={`dsm-dish-check${isPicked ? ' is-active' : ''}`} aria-hidden="true">
                        {isPicked && <Check size={13} strokeWidth={2.8} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="dsm-empty-state">
                <p>
                  {loadingDishes
                    ? 'Đang tải danh sách món ăn phù hợp...'
                    : 'Không tìm thấy món phù hợp với bộ lọc hiện tại.'}
                </p>
                {!loadingDishes && (
                  <button type="button" className="dsm-empty-reset" onClick={handleResetFilters}>
                    Đặt lại bộ lọc
                  </button>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Chân hộp thoại chuẩn đồng bộ với Modal Tùy chỉnh mâm cơm và nút chính "Lưu" */}
        <footer className="mcm-foot">
          <button
            type="button"
            className="mcm-reset-btn"
            onClick={handleResetFilters}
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
              onClick={handleSaveSwap}
              disabled={
                submitting ||
                (isManual
                  ? totalManualCount === 0
                  : !selectedDish && filteredDishes.length === 0 && !isAuthenticated)
              }
            >
              {isManual || selectedDish ? (
                <Check size={15} strokeWidth={2.4} aria-hidden="true" />
              ) : (
                <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Đang lưu…'
                  : isManual && totalManualCount > 0
                    ? `Lưu (${totalManualCount} món)`
                    : 'Lưu'}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
