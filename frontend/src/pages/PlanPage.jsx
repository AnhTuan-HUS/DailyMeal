/**
 * @file pages/PlanPage.jsx
 * @description Trang Lên thực đơn tuần của DailyMeal (bản tinh gọn & hoàn thiện):
 *   - Đẩy thẳng thanh lịch tuần lên sát đầu trang (không còn Hero Banner hay khối Gợi ý bữa tiếp theo thừa).
 *   - Trạng thái chờ trống thân thiện khi chưa lên thực đơn với nút "Gợi ý nhanh cho hôm nay" & "Tự lên thực đơn".
 *   - Hộp thoại Tùy chỉnh mâm cơm (Số người, Cơ cấu mâm Trưa/Tối, Thời gian nấu, Nguyên liệu ưu tiên & cần tránh).
 *   - Trình bày tách bạch 3 khung Bữa sáng (1 món nhẹ) · Bữa trưa (mâm 2–3 món có nhãn Món chính / Món canh / Món phụ)
 *     · Bữa tối (mâm 2–3 món riêng biệt), kèm khu vực đối chiếu Tủ lạnh & đẩy nguyên liệu sang Đi chợ.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  MoreHorizontal,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import kitchenFreshPhoto from '@/assets/landing-kitchen-fresh.jpg'
import { dishes as fallbackDishes } from '@/data/dishes'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { recipesApi, recommendationsApi } from '@/services'
import { getCalendarDateForWeekDay, getLocalDateStr, getWeekDates, getWeekKey } from '@/utils/date'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import { normalizeMealSlot } from '@/utils/mealPlan'
import { formatScaledQuantity, getScaledRawIngredients, scaleQuantityValue } from '@/utils/servings'
import { addQuantities, subtractFridgeQuantity } from '@/utils/quantityMath'
import { stripDishEmoji } from '@/services/recipesApi'
import MealSlotLogo from '@/components/common/MealSlotLogo'
import NutritionIncompleteModal from '@/components/family/NutritionIncompleteModal'
import MealCustomizeModal from '@/components/plan/MealCustomizeModal'
import DishSwapModal from '@/components/plan/DishSwapModal'
import EmptyMealStateCard from '@/components/plan/EmptyMealStateCard'
import MealDishRail from '@/components/plan/MealDishRail'
import RecipeQuickViewModal from '@/components/recipe/RecipeQuickViewModal'

const MEAL_SECTIONS = [
  {
    key: 'breakfast',
    label: 'Bữa sáng',
    short: 'Sáng',
    subtitle: 'Khởi đầu ngày mới đủ năng lượng',
    tone: 'breakfast',
  },
  {
    key: 'lunch',
    label: 'Bữa trưa',
    short: 'Trưa',
    subtitle: 'Mâm cơm gia đình đủ chất',
    tone: 'lunch',
  },
  {
    key: 'dinner',
    label: 'Bữa tối',
    short: 'Tối',
    subtitle: 'Bữa cơm sum vầy ấm cúng',
    tone: 'dinner',
  },
]

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']
const BOARD_WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật']
const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

/** Các từ khóa truy vấn thực tế trên PostgreSQL để lấy đúng món ăn sáng nhẹ Việt Nam. */
const BREAKFAST_DB_QUERIES = ['bún', 'phở', 'bánh mì', 'cháo', 'miến', 'xôi', 'bánh ướt', 'trứng ốp']

function getTodayIdx() {
  const dow = new Date().getDay()
  return dow === 0 ? 6 : dow - 1
}

/** Nhận diện chính xác món ăn sáng nhẹ (bún, phở, bánh mì, cháo, xôi, miến, bánh ướt, trứng ốp), loại trừ nhầm "cải bó xôi" / "canh ...". */
function isLightBreakfastDish(dish) {
  if (!dish) return false
  const name = stripDishEmoji(dish.name || '').toLowerCase()
  if (/cải bó xôi|^canh\s|^lẩu\s/.test(name)) return false
  return /(bánh mì|phở|bún|cháo|\bxôi\b|miến|hủ tiếu|bánh cuốn|bánh ướt|bánh bao|bánh xèo|mì xào|trứng ốp|nui)/.test(
    name
  )
}

/** Nhận diện vai trò món chính / món canh / món phụ dựa trên `dish_type_id` thật của PostgreSQL và tên món. */
function isMainDish(dish) {
  if (!dish) return false
  if (isLightBreakfastDish(dish)) return false
  if (Number(dish.dish_type_id) === 1 || dish.dishTypeName === 'main') return true
  return dish.type === 'man' || /(kho|rang|chiên|nướng|sườn|thịt|cá|gà|bò|tôm)/i.test(dish.name || '')
}

function isSoupDish(dish) {
  if (!dish) return false
  if (Number(dish.dish_type_id) === 2 || dish.dishTypeName === 'soup') return true
  return dish.type === 'canh' || /(^canh\s|\bcanh\b|\bsúp\b)/i.test(dish.name || '')
}

function isSideDish(dish) {
  if (!dish) return false
  if (isSoupDish(dish) || isLightBreakfastDish(dish)) return false
  if (Number(dish.dish_type_id) === 3 || dish.dishTypeName === 'side') return true
  return dish.type === 'rau' || /(xào|luộc|nộm|gỏi|salad|rau|đậu|cải|muối xổi)/i.test(dish.name || '')
}

/** Kiểm tra món ăn có chứa từ khóa nguyên liệu nào trong tên hoặc danh sách `rawIngredients`/`ingredients` hay không. */
function dishContainsAnyKeyword(dish, keywords) {
  if (!dish || !Array.isArray(keywords) || keywords.length === 0) return false
  const ingText = (dish.ingredients || [])
    .map(i => (typeof i === 'string' ? i : i?.ingredient_name || i?.name || ''))
    .join(' ')
  const rawText = (dish.rawIngredients || [])
    .map(i => i?.ingredient_name || '')
    .join(' ')
  const hay = `${stripDishEmoji(dish.name || '')} ${ingText} ${rawText}`.toLowerCase()
  return keywords.some(kw => {
    const clean = String(kw || '').trim().toLowerCase()
    return clean.length >= 2 && hay.includes(clean)
  })
}

function parseIngredientEntry(ing) {
  if (!ing) return null
  if (typeof ing === 'string') {
    const trimmed = ing.trim()
    if (!trimmed) return null
    const m = trimmed.match(/^([\d.,]+\s*\S+)\s+(.+)$/)
    if (m) {
      return { name: m[2].trim(), qty: m[1].trim(), label: trimmed, raw: ing }
    }
    return { name: trimmed, qty: '', label: trimmed, raw: ing }
  }
  if (typeof ing === 'object') {
    const name = String(ing.ingredient_name || ing.name || '').trim()
    if (!name) return null
    const qty = ing.quantity ? `${ing.quantity}${ing.unit ? ` ${ing.unit}` : ''}` : ''
    return { name, qty, label: qty ? `${name} (${qty})` : name, raw: ing }
  }
  return null
}

/**
 * Tổng hợp toàn bộ nguyên liệu từ các món trong ngày hoặc cả tuần, đã nhân định lượng theo đúng
 * số người ăn (`servings`) của từng ngày và tự động cộng dồn nếu nhiều món cùng dùng 1 nguyên liệu cùng đơn vị.
 *
 * @param {Array<{ dayMeals: object, servings: number }>} dayScopes - Danh sách ngày kèm số người ăn tương ứng.
 * @returns {Array<{ name: string, qty: string, label: string, raw: object | string }>}
 */
function collectIngredientsForMeals(dayScopes) {
  const byKey = new Map()

  ;(dayScopes || []).forEach(({ dayMeals, servings }) => {
    MEAL_SECTIONS.forEach(ms => {
      const slotItems = dayMeals?.[ms.key] || []
      slotItems.forEach(({ dish }) => {
        if (!dish) return
        const scaledSource = getScaledRawIngredients(dish, servings)
        scaledSource.forEach(raw => {
          const parsed = parseIngredientEntry(raw)
          if (!parsed) return
          const key = parsed.name.toLowerCase()
          const existing = byKey.get(key)

          if (!existing) {
            byKey.set(key, {
              ...parsed,
              numericQty:
                typeof raw === 'object' && raw !== null && Number.isFinite(Number(raw.quantity))
                  ? Number(raw.quantity)
                  : null,
              unit: typeof raw === 'object' && raw !== null ? String(raw.unit || '').trim() : '',
            })
            return
          }

          // Cộng dồn định lượng chuẩn khi cùng nguyên liệu và cùng hệ đơn vị (`g ↔ kg`, `ml ↔ lít`, hoặc cùng đơn vị)
          if (
            typeof raw === 'object' &&
            raw !== null &&
            existing.numericQty !== null &&
            Number.isFinite(Number(raw.quantity))
          ) {
            const combined = addQuantities(
              existing.numericQty,
              existing.unit,
              Number(raw.quantity),
              String(raw.unit || '').trim()
            )
            if (combined) {
              const summed = scaleQuantityValue(combined.quantity, 1)
              if (summed !== null) {
                existing.numericQty = summed
                existing.unit = combined.unit
                const qtyText = [formatScaledQuantity(summed), combined.unit].filter(Boolean).join(' ')
                existing.qty = qtyText
                existing.label = qtyText ? `${existing.name} (${qtyText})` : existing.name
                if (typeof existing.raw === 'object' && existing.raw !== null) {
                  existing.raw = { ...existing.raw, quantity: summed, unit: combined.unit }
                }
              }
            }
          }
        })
      })
    })
  })

  return Array.from(byKey.values()).map(({ name, qty, label, raw }) => ({ name, qty, label, raw }))
}

/** Tính thống kê số bữa đã có món, tổng số món, tổng thời gian nấu và tổng kcal của một ngày. */
function getDayStats(dayMeals) {
  let mealCount = 0
  let dishCount = 0
  let time = 0
  let cal = 0
  MEAL_SECTIONS.forEach(ms => {
    const list = dayMeals?.[ms.key] || []
    if (list.length > 0) mealCount++
    list.forEach(({ dish }) => {
      if (!dish) return
      dishCount++
      time += Number(dish.time) || 0
      cal += parseInt(dish.cal, 10) || 0
    })
  })
  return { mealCount, dishCount, time, cal }
}

function getMealBlockStats(slotItems) {
  let time = 0
  let cal = 0
  ;(slotItems || []).forEach(({ dish }) => {
    if (!dish) return
    time += Number(dish.time) || 0
    cal += parseInt(dish.cal, 10) || 0
  })
  return { count: (slotItems || []).length, time, cal }
}

function isIngredientInFridge(name, fridgeItems) {
  const key = String(name || '').toLowerCase().trim()
  if (!key || !Array.isArray(fridgeItems) || fridgeItems.length === 0) return false
  return fridgeItems.some(f => {
    const fk = String(f || '').toLowerCase().trim()
    if (!fk) return false
    if (fk === key) return true
    return key.length >= 3 && fk.length >= 3 && (key.includes(fk) || fk.includes(key))
  })
}

/** Chấm điểm ứng viên theo đúng các tiêu chí có thật trong CSDL (thời gian nấu + nguyên liệu ưu tiên). */
function scoreCandidateByRealPrefs(dish, prefs) {
  let score = Math.random() * 5
  const time = Number(dish.time) || 30

  if (prefs.preferredIngredients?.length > 0 && dishContainsAnyKeyword(dish, prefs.preferredIngredients)) {
    score += 60
  }
  if (prefs.structure === 'quick') {
    // Mâm cơm ăn nhanh: ưu tiên mạnh các món ≤ 15p để dễ ghép cặp 2 món có tổng thời gian ≤ 30 phút
    if (time <= 15) score += 32
    else if (time <= 20) score += 16
    else score -= 45
  } else if (prefs.maxCookTime > 0) {
    if (time <= prefs.maxCookTime) score += 24
    else score -= 30
  }
  return score
}

export default function PlanPage({ onShowRecipe, onNavigate }) {
  const toast = useToast()
  const { isAuthenticated } = useAuth()
  const {
    catalogDishes,
    catalogError,
    reloadCatalog,
    dishCache,
    registerDishInCache,
    getPlanForWeek,
    loadWeekPlan,
    saveDayPlan,
    saveWeekPlan,
    getDayServings,
    setDayServings,
    setWeekMeal,
    addDishToWeekMeal,
    replaceDishInWeekMeal,
    removeWeekMeal,
    clearDayMeals,
    clearWeekMeals,
    addBulkIngredients,
    fridgeItems,
    fridgeRecords,
    toggleFridgeItem,
    members,
    incompleteMembers,
    setFocusedMemberId,
  } = useApp()

  const todayIdx = useMemo(() => getTodayIdx(), [])
  const [weekOffset, setWeekOffset] = useState(0)
  const [viewMode, setViewMode] = useState('day') // 'day' | 'week'
  const [activeDay, setActiveDay] = useState(todayIdx)
  const [weekMenuOpen, setWeekMenuOpen] = useState(false)
  const [pendingSuggestAction, setPendingSuggestAction] = useState(null)
  const [customizeModal, setCustomizeModal] = useState(null) // { mode: 'day'|'week', dayIdx: number } | null
  const [customSubmitting, setCustomSubmitting] = useState(false)
  const weekMenuRef = useRef(null)

  // Modal Tùy chỉnh đổi / thêm 1 món trong bữa: `{ dayIdx, mealKey, dishIndex, mode: 'replace'|'add', role }`
  const [pickerTarget, setPickerTarget] = useState(null)
  // Hộp thoại xem nhanh thông tin món ăn khi bấm trực tiếp vào thẻ món trên tab Lên thực đơn
  const [quickViewDish, setQuickViewDish] = useState(null)

  const familyProfileIds = useMemo(
    () =>
      (members || [])
        .map(m => Number(m?.profileId ?? m?.profile_id))
        .filter(id => Number.isInteger(id) && id > 0),
    [members]
  )

  useEffect(() => {
    // Khi người dùng bấm nút từ Trang chủ: gợi ý nhanh, tự lên thực đơn, chỉnh sửa hôm nay hoặc nhảy thẳng tới 1 bữa cụ thể
    try {
      const pending = sessionStorage.getItem('dm_plan_open_action')
      if (!pending) return
      if (
        pending === 'suggest-today' ||
        pending === 'manual-today' ||
        pending === 'focus-today' ||
        pending.startsWith('focus-meal:')
      ) {
        sessionStorage.removeItem('dm_plan_open_action')
        setViewMode('day')
        setWeekOffset(0)
        setActiveDay(todayIdx)
        if (pending === 'suggest-today') {
          setCustomizeModal({ mode: 'day', dayIdx: todayIdx })
        } else if (pending === 'manual-today') {
          setPickerTarget({ dayIdx: todayIdx, mealKey: 'breakfast', dishIndex: 0, mode: 'manual', role: null })
        } else if (pending === 'focus-today' || pending.startsWith('focus-meal:')) {
          const targetId =
            pending === 'focus-today'
              ? 'plan-day-stage'
              : `plan-meal-${pending.slice('focus-meal:'.length)}`
          setTimeout(() => {
            const el = document.getElementById(targetId)
            if (!el) return
            const stickyHeader = document.querySelector('.topbar-sticky')
            const offset = (stickyHeader?.offsetHeight || 136) + 12
            const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset)
            window.scrollTo({ top: targetY, behavior: 'smooth' })
          }, 120)
        }
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
  }, [todayIdx])

  useEffect(() => {
    if (!weekMenuOpen) return undefined
    function handleOutside(e) {
      if (weekMenuRef.current && !weekMenuRef.current.contains(e.target)) {
        setWeekMenuOpen(false)
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setWeekMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [weekMenuOpen])

  const weekKey = useMemo(() => getWeekKey(weekOffset), [weekOffset])
  const dates = useMemo(() => getWeekDates(weekOffset), [weekOffset])

  // Tự tải thực đơn tuần tương ứng từ PostgreSQL (`/api/v1/meal-plans`) mỗi khi người dùng chuyển tuần
  useEffect(() => {
    if (isAuthenticated && weekKey) {
      loadWeekPlan(weekKey)
    }
  }, [isAuthenticated, weekKey, loadWeekPlan])
  const activeDateKey = useMemo(
    () => getCalendarDateForWeekDay(weekKey, activeDay) || getLocalDateStr(),
    [weekKey, activeDay]
  )
  // Số người ăn thực tế của ngày đang xem (độc lập hoàn toàn với số thành viên trong Gia đình)
  const activeDayServings = getDayServings(activeDateKey)
  const activePool = catalogDishes.length > 0 ? catalogDishes : fallbackDishes

  const resolveDish = id => {
    if (!id) return null
    return dishCache[id] || activePool.find(d => d.id === id) || null
  }

  const rawWeekPlan = getPlanForWeek(weekKey)

  /** Chuẩn hóa 7 ngày × 3 bữa về mảng `{ id, role, dish }` đồng nhất cho cả bữa 1 món lẫn mâm 2–3 món. */
  const resolvedPlan = useMemo(() => {
    return WEEKDAYS.map((_, idx) => {
      const entry = rawWeekPlan?.[idx] || {}
      const out = {}
      MEAL_SECTIONS.forEach(ms => {
        out[ms.key] = normalizeMealSlot(entry[ms.key], ms.key)
          .map(slotItem => {
            const dish = resolveDish(slotItem.id)
            return dish ? { id: slotItem.id, role: slotItem.role, dish } : null
          })
          .filter(Boolean)
      })
      return out
    })
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [rawWeekPlan, dishCache, activePool])

  const familyAllergies = useMemo(() => getUniqueAllergies(members), [members])

  const weekAllergies = useMemo(() => {
    return resolvedPlan.map(dayMeals => {
      const byMeal = {}
      let hasAny = false
      MEAL_SECTIONS.forEach(ms => {
        const hits = []
        ;(dayMeals[ms.key] || []).forEach(({ dish }) => {
          getDishAllergyMatches(dish, members).forEach(hit => {
            if (!hits.some(x => x.memberName === hit.memberName && x.allergy === hit.allergy && x.dishId === dish.id)) {
              hits.push({ ...hit, dishId: dish.id, dishName: stripDishEmoji(dish.name) })
            }
          })
        })
        byMeal[ms.key] = hits
        if (hits.length > 0) hasAny = true
      })
      return { byMeal, hasAny }
    })
  }, [resolvedPlan, members])

  const totalWeekDishes = useMemo(
    () => resolvedPlan.reduce((sum, day) => sum + getDayStats(day).dishCount, 0),
    [resolvedPlan]
  )

  const currentDayMeals = resolvedPlan[activeDay]
  const currentDayStats = getDayStats(currentDayMeals)
  const currentDayAllergies = weekAllergies[activeDay]
  const isViewingToday = weekOffset === 0 && activeDay === todayIdx

  const dayAllergySummaries = useMemo(() => {
    const list = []
    MEAL_SECTIONS.forEach(ms => {
      const hits = currentDayAllergies?.byMeal?.[ms.key] || []
      if (hits.length > 0) {
        const details = hits.map(h => `${h.dishName} (${h.memberName} kiêng ${h.allergy})`).join(', ')
        list.push(`${ms.label}: ${details}`)
      }
    })
    return list
  }, [currentDayAllergies])

  const prepIngredients = useMemo(() => {
    const scopeMeals =
      viewMode === 'week'
        ? resolvedPlan.map((dayMeals, idx) => ({
            dayMeals,
            servings: getDayServings(getCalendarDateForWeekDay(weekKey, idx) || activeDateKey),
          }))
        : [{ dayMeals: currentDayMeals, servings: activeDayServings }]
    return collectIngredientsForMeals(scopeMeals)
  }, [viewMode, resolvedPlan, currentDayMeals, weekKey, activeDateKey, activeDayServings, getDayServings])

  // Đối chiếu định lượng thực tế với Tủ lạnh: chỉ tính là "đủ trong tủ lạnh" khi tồn kho >= lượng cần dùng
  const prepBreakdown = useMemo(() => {
    const inFridge = []
    const toBuy = []
    const hasServerFridge = Array.isArray(fridgeRecords) && fridgeRecords.length > 0

    prepIngredients.forEach(item => {
      if (hasServerFridge) {
        const rawObj = typeof item.raw === 'object' && item.raw !== null ? item.raw : null
        const rawId = Number(rawObj?.ingredient_id)
        const lowerName = String(item.name || '').trim().toLowerCase()
        const rec =
          (Number.isInteger(rawId) && rawId > 0
            ? fridgeRecords.find(r => Number(r.ingredient_id) === rawId)
            : null) ||
          fridgeRecords.find(r => String(r.ingredient_name || '').trim().toLowerCase() === lowerName) ||
          null

        if (rec && rawObj && Number.isFinite(Number(rawObj.quantity))) {
          const diff = subtractFridgeQuantity(
            Number(rawObj.quantity),
            String(rawObj.unit || 'g'),
            Number(rec.quantity ?? 0),
            String(rec.unit || 'g')
          )
          if (diff.compatible && diff.coveredFully) {
            inFridge.push(item)
            return
          }
        }
        toBuy.push(item)
        return
      }

      if (isIngredientInFridge(item.name, fridgeItems)) {
        inFridge.push(item)
      } else {
        toBuy.push(item)
      }
    })
    return { inFridge, toBuy }
  }, [prepIngredients, fridgeItems, fridgeRecords])

  /** Mở hộp thoại Tùy chỉnh mâm cơm (dùng chung cho nút Gợi ý nhanh ngày & Gợi ý thực đơn tuần). */
  function openCustomizeForAction(action) {
    if (!action) return
    setCustomizeModal({
      mode: action.type === 'week' ? 'week' : 'day',
      dayIdx: action.dayIdx ?? activeDay,
    })
  }

  /**
   * Sinh thực đơn cho 1 ngày hoặc cả tuần từ dữ liệu thực tế PostgreSQL + Recommendation API:
   *   - Bữa sáng: luôn là 1 món ăn nhẹ (bún, phở, bánh mì, cháo, xôi, miến, bánh ướt, trứng ốp).
   *   - Bữa trưa & Bữa tối:
   *       + `standard`: 3 món (`Món chính`, `Món canh`, `Món phụ`) mỗi bữa, không trùng giữa Trưa & Tối.
   *       + `two_dish`: 2 món (`Món chính`, `Món canh`) mỗi bữa.
   *       + `quick`: 2 món nấu gọn ≤ 25 phút mỗi bữa.
   */
  async function handleApplyCustomSuggestion(prefs) {
    if (!customizeModal || customSubmitting) return
    const { mode, dayIdx } = customizeModal
    setCustomSubmitting(true)

    try {
      const isQuickMode = prefs.structure === 'quick'
      const QUICK_TRAY_TOTAL_MAX = 30
      // Mâm cơm ăn nhanh: mỗi món tối đa 20p để có thể ghép cặp 2 món có TỔNG thời gian nấu ≤ 30 phút
      const effectiveMaxTime = isQuickMode
        ? 20
        : prefs.maxCookTime > 0
          ? prefs.maxCookTime
          : undefined

      // 1. Nạp song song ứng viên thật từ PostgreSQL (Bữa sáng nhẹ, Mặn, Canh, Phụ, Nguyên liệu ưu tiên) + Recommendation API
      const candidateMap = new Map()
      const breakfastMap = new Map()
      const registerBoth = (dish, isBreakfast = false) => {
        if (!dish?.id) return
        registerDishInCache(dish)
        if (!candidateMap.has(dish.id)) candidateMap.set(dish.id, dish)
        if (isBreakfast || isLightBreakfastDish(dish)) {
          if (!breakfastMap.has(dish.id)) breakfastMap.set(dish.id, dish)
        }
      }

      // Luân phiên 4 truy vấn món ăn sáng nhẹ mỗi lần bấm để bữa sáng đa dạng (bún, phở, bánh mì, cháo, xôi, miến...)
      const shuffledBreakfastQueries = [...BREAKFAST_DB_QUERIES].sort(() => Math.random() - 0.5).slice(0, 4)
      const parallelCalls = [
        // Các món ăn sáng thật trong DB
        ...shuffledBreakfastQueries.map(q =>
          recipesApi.list({ q, max_cook_time: effectiveMaxTime, page: 1, limit: 8 })
        ),
        // Món chính (1), Món canh (2), Món phụ (3) trực tiếp từ DB theo thời gian nấu
        recipesApi.list({ dish_type_id: 1, max_cook_time: isQuickMode ? 15 : effectiveMaxTime, page: 1, limit: 50 }),
        recipesApi.list({ dish_type_id: 2, max_cook_time: isQuickMode ? 15 : effectiveMaxTime, page: 1, limit: 45 }),
        recipesApi.list({ dish_type_id: 3, max_cook_time: isQuickMode ? 15 : effectiveMaxTime, page: 1, limit: 28 }),
        // Khi chọn Mâm ăn nhanh: nạp thêm món chính & món canh ≤ 20p để ghép cặp đa dạng (VD 20p + 10p = 30p)
        ...(isQuickMode
          ? [
              recipesApi.list({ dish_type_id: 1, max_cook_time: 20, page: 1, limit: 50 }),
              recipesApi.list({ dish_type_id: 2, max_cook_time: 20, page: 1, limit: 40 }),
            ]
          : []),
        // Tìm thêm món theo nguyên liệu ưu tiên người dùng nhập
        ...(prefs.preferredIngredients || []).slice(0, 3).map(ing =>
          recipesApi.list({ q: ing, max_cook_time: effectiveMaxTime, page: 1, limit: 12 })
        ),
      ]

      const recipeResults = await Promise.allSettled(parallelCalls)
      recipeResults.forEach((res, idx) => {
        if (res.status !== 'fulfilled' || !Array.isArray(res.value?.items)) return
        const fromBreakfastQuery = idx < shuffledBreakfastQueries.length
        res.value.items.forEach(item => {
          registerBoth(item, fromBreakfastQuery && isLightBreakfastDish(item))
        })
      })

      // Lấy thêm gợi ý cá nhân hóa từ Backend Recommendation API nếu đã đăng nhập
      const serverLunchCombos = []
      const serverDinnerCombos = []
      if (isAuthenticated) {
        const [lunchRes, dinnerRes] = await Promise.allSettled([
          recommendationsApi.recommendMealSets({
            person_count: prefs.personCount,
            profile_ids: familyProfileIds.length > 0 ? familyProfileIds : undefined,
            max_cook_time: effectiveMaxTime ? Math.max(10, effectiveMaxTime * 3) : undefined,
            meal_type: 'LUNCH',
            limit: mode === 'week' ? 7 : 3,
          }),
          recommendationsApi.recommendMealSets({
            person_count: prefs.personCount,
            profile_ids: familyProfileIds.length > 0 ? familyProfileIds : undefined,
            max_cook_time: effectiveMaxTime ? Math.max(10, effectiveMaxTime * 3) : undefined,
            meal_type: 'DINNER',
            limit: mode === 'week' ? 7 : 3,
          }),
        ])
        if (lunchRes.status === 'fulfilled' && Array.isArray(lunchRes.value)) {
          lunchRes.value.forEach(c => {
            serverLunchCombos.push(c)
            registerBoth(c.main_dish)
            registerBoth(c.soup_dish)
            registerBoth(c.side_dish)
          })
        }
        if (dinnerRes.status === 'fulfilled' && Array.isArray(dinnerRes.value)) {
          dinnerRes.value.forEach(c => {
            serverDinnerCombos.push(c)
            registerBoth(c.main_dish)
            registerBoth(c.soup_dish)
            registerBoth(c.side_dish)
          })
        }
      }

      activePool.forEach(d => registerBoth(d))

      // 2. Lọc cứng dị ứng gia đình + nguyên liệu người dùng muốn tránh
      const isSafeDish = d =>
        d &&
        getDishAllergyMatches(d, members).length === 0 &&
        !dishContainsAnyKeyword(d, prefs.avoidIngredients)

      const allPool = Array.from(candidateMap.values())
      const safeAll = allPool.filter(isSafeDish)
      const workingAll = safeAll.length >= 6 ? safeAll : allPool

      const safeBreakfasts = Array.from(breakfastMap.values()).filter(d => isSafeDish(d) && isLightBreakfastDish(d))
      const breakfastPool =
        safeBreakfasts.length > 0
          ? safeBreakfasts
          : workingAll.filter(d => (Number(d.time) || 30) <= 20)

      const rankedAll = [...workingAll].sort(
        (a, b) => scoreCandidateByRealPrefs(b, prefs) - scoreCandidateByRealPrefs(a, prefs)
      )
      const rankedBreakfasts = [...breakfastPool].sort(
        (a, b) => scoreCandidateByRealPrefs(b, prefs) - scoreCandidateByRealPrefs(a, prefs)
      )

      const pickUnique = (pool, usedSet, predicate) => {
        const hit = pool.find(d => !usedSet.has(d.id) && predicate(d))
        if (hit) {
          usedSet.add(hit.id)
          return hit
        }
        const anyFresh = pool.find(d => !usedSet.has(d.id))
        if (anyFresh) {
          usedSet.add(anyFresh.id)
          return anyFresh
        }
        return pool[0] || null
      }

      /**
       * Dựng 1 mâm cơm Trưa hoặc Tối:
       *  - `quick` (Mâm cơm ăn nhanh): ghép chặt 2 món (Món chính + Món canh/phụ) sao cho TỔNG thời gian nấu ≤ 30 phút.
       *  - `two_dish`: 2 món (Món chính + Món canh).
       *  - `standard`: 3 món chuẩn Việt (Món chính + Món canh + Món phụ).
       */
      const buildTray = (usedSet, preferredServerCombo) => {
        const tray = []
        const canUseServerDish = d => {
          if (!d || !isSafeDish(d) || usedSet.has(d.id)) return false
          if (effectiveMaxTime && (Number(d.time) || 30) > effectiveMaxTime) return false
          return true
        }

        // Nếu người dùng không yêu cầu nguyên liệu ưu tiên riêng, ưu tiên lấy thẳng món cân bằng từ Backend
        const useServerFirst = (prefs.preferredIngredients || []).length === 0 && preferredServerCombo

        if (isQuickMode) {
          const getMins = d => Number(d?.time) || 30

          // 1. Thử cặp combo từ Backend nếu tổng 2 món ≤ 30 phút
          if (
            useServerFirst &&
            canUseServerDish(preferredServerCombo.main_dish) &&
            canUseServerDish(preferredServerCombo.soup_dish) &&
            getMins(preferredServerCombo.main_dish) + getMins(preferredServerCombo.soup_dish) <= QUICK_TRAY_TOTAL_MAX
          ) {
            usedSet.add(preferredServerCombo.main_dish.id)
            usedSet.add(preferredServerCombo.soup_dish.id)
            return [
              { id: preferredServerCombo.main_dish.id, role: 'main' },
              { id: preferredServerCombo.soup_dish.id, role: 'soup' },
            ]
          }

          // 2. Ghép cặp (Món chính + Món canh) chưa dùng sao cho tổng thời gian ≤ 30 phút
          const quickMains = rankedAll.filter(d => isMainDish(d) && getMins(d) <= 20)
          const quickSoups = rankedAll.filter(d => isSoupDish(d) && getMins(d) <= 20)
          const quickSides = rankedAll.filter(d => isSideDish(d) && getMins(d) <= 20)

          const findQuickPair = (mainsList, secondsList, secondRole, allowReuseSecond = false) => {
            for (const m of mainsList) {
              if (usedSet.has(m.id)) continue
              const budget = QUICK_TRAY_TOTAL_MAX - getMins(m)
              const partner = secondsList.find(
                s => s.id !== m.id && (allowReuseSecond || !usedSet.has(s.id)) && getMins(s) <= budget
              )
              if (partner) {
                usedSet.add(m.id)
                usedSet.add(partner.id)
                return [
                  { id: m.id, role: 'main' },
                  { id: partner.id, role: secondRole },
                ]
              }
            }
            return null
          }

          const pairMainSoup =
            findQuickPair(quickMains, quickSoups, 'soup', false) ||
            findQuickPair(quickMains, quickSides, 'side', false) ||
            findQuickPair(quickMains, quickSoups, 'soup', true) ||
            findQuickPair(quickMains, quickSides, 'side', true)

          if (pairMainSoup) return pairMainSoup

          // 3. Dự phòng cuối: chọn bất kỳ 2 món khác nhau có tổng thời gian ≤ 30 phút
          const fastestAll = [...rankedAll].sort((a, b) => getMins(a) - getMins(b))
          for (let i = 0; i < fastestAll.length; i += 1) {
            for (let j = i + 1; j < fastestAll.length; j += 1) {
              if (getMins(fastestAll[i]) + getMins(fastestAll[j]) <= QUICK_TRAY_TOTAL_MAX) {
                usedSet.add(fastestAll[i].id)
                usedSet.add(fastestAll[j].id)
                return [
                  { id: fastestAll[i].id, role: 'main' },
                  { id: fastestAll[j].id, role: 'soup' },
                ]
              }
            }
          }
        }

        const mainDish =
          (useServerFirst && canUseServerDish(preferredServerCombo.main_dish)
            ? (usedSet.add(preferredServerCombo.main_dish.id), preferredServerCombo.main_dish)
            : null) || pickUnique(rankedAll, usedSet, isMainDish)

        const soupDish =
          (useServerFirst && canUseServerDish(preferredServerCombo.soup_dish)
            ? (usedSet.add(preferredServerCombo.soup_dish.id), preferredServerCombo.soup_dish)
            : null) || pickUnique(rankedAll, usedSet, isSoupDish)

        if (mainDish) tray.push({ id: mainDish.id, role: 'main' })
        if (soupDish) tray.push({ id: soupDish.id, role: 'soup' })

        if (prefs.structure === 'standard') {
          const sideDish =
            (useServerFirst && canUseServerDish(preferredServerCombo.side_dish)
              ? (usedSet.add(preferredServerCombo.side_dish.id), preferredServerCombo.side_dish)
              : null) || pickUnique(rankedAll, usedSet, isSideDish)
          if (sideDish) tray.push({ id: sideDish.id, role: 'side' })
        }

        return tray
      }

      if (mode === 'day') {
        const usedDay = new Set()
        const breakfastDish = pickUnique(rankedBreakfasts, usedDay, () => true)
        const lunchTray = buildTray(usedDay, serverLunchCombos[0])
        const dinnerTray = buildTray(usedDay, serverDinnerCombos[0])

        // Lưu trọn bộ 3 bữa & số người ăn của ngày trong 1 lời gọi `PUT /api/v1/meal-plans/days/{plan_date}`
        saveDayPlan(
          dayIdx,
          {
            breakfast: breakfastDish ? [{ id: breakfastDish.id, role: 'breakfast' }] : null,
            lunch: lunchTray,
            dinner: dinnerTray,
          },
          weekKey,
          prefs.personCount
        )
      } else {
        const usedWeek = new Set()
        const usedBreakfasts = new Set()
        const generatedWeek = []
        for (let d = 0; d < 7; d++) {
          if (usedWeek.size >= Math.max(6, rankedAll.length - 6)) usedWeek.clear()
          if (usedBreakfasts.size >= rankedBreakfasts.length) usedBreakfasts.clear()
          const bfDish = pickUnique(rankedBreakfasts, usedBreakfasts, () => true)
          if (bfDish) usedWeek.add(bfDish.id)
          const lunchTray = buildTray(usedWeek, serverLunchCombos[d])
          const dinnerTray = buildTray(usedWeek, serverDinnerCombos[d])

          generatedWeek.push({
            breakfast: bfDish ? [{ id: bfDish.id, role: 'breakfast' }] : null,
            lunch: lunchTray,
            dinner: dinnerTray,
          })
        }

        // Lưu trọn bộ 7 ngày & số người ăn của tuần trong 1 transaction `PUT /api/v1/meal-plans/week`
        saveWeekPlan(weekKey, generatedWeek, prefs.personCount)
      }

      setCustomizeModal(null)
      // Tự động cuộn mượt xuống đúng khung ngày (hoặc bảng tổng quan tuần) sau khi tạo / tùy chỉnh xong
      setTimeout(() => {
        const targetId = viewMode === 'week' ? 'plan-week-board' : 'plan-day-stage'
        const el = document.getElementById(targetId)
        if (!el) return
        const stickyHeader = document.querySelector('.topbar-sticky')
        const offset = (stickyHeader?.offsetHeight || 136) + 12
        const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset)
        window.scrollTo({ top: targetY, behavior: 'smooth' })
      }, 90)
    } finally {
      setCustomSubmitting(false)
    }
  }

  function handleRegenerateWeek() {
    if (incompleteMembers.length > 0) {
      setPendingSuggestAction({ type: 'week' })
      return
    }
    openCustomizeForAction({ type: 'week' })
  }

  function handleClearWeek() {
    clearWeekMeals(weekKey)
    toast('Đã làm trống thực đơn tuần để bạn tự chọn món')
  }

  function handleSuggestDay(dayIdx) {
    if (incompleteMembers.length > 0) {
      setPendingSuggestAction({ type: 'day', dayIdx })
      return
    }
    openCustomizeForAction({ type: 'day', dayIdx })
  }

  function handleSelectIncompleteMember(member) {
    setPendingSuggestAction(null)
    if (member?.id != null) setFocusedMemberId(member.id)
    if (onNavigate) onNavigate('family')
  }

  function handleContinueSuggestAnyway() {
    const action = pendingSuggestAction
    setPendingSuggestAction(null)
    openCustomizeForAction(action)
  }

  function handleClearDay(dayIdx) {
    clearDayMeals(dayIdx, weekKey)
    toast(`Đã xóa thực đơn ${WEEKDAYS[dayIdx]}`)
  }

  function handleRemoveDish(dayIdx, mealKey, dishIndex = null) {
    removeWeekMeal(dayIdx, mealKey, weekKey, dishIndex)
    const label = MEAL_SECTIONS.find(m => m.key === mealKey)?.label || 'bữa ăn'
    toast(
      dishIndex === null
        ? `Đã xóa toàn bộ ${label.toLowerCase()} ${WEEKDAYS[dayIdx]}`
        : `Đã gỡ món khỏi ${label.toLowerCase()} ${WEEKDAYS[dayIdx]}`
    )
  }

  /** Đẩy toàn bộ nguyên liệu của phạm vi đang xem sang Đi chợ (tự trừ đúng định lượng Tủ lạnh & cộng dồn sổ Đi chợ). */
  function handlePushMissingToShopping() {
    if (prepIngredients.length === 0) {
      toast('Thực đơn chưa có nguyên liệu để đẩy sang Đi chợ.')
      return
    }
    const rawList = prepIngredients.map(item => item.raw)
    const { addedCount, mergedCount, reducedFromFridge, skippedFromFridge } = addBulkIngredients(rawList)
    const parts = []
    if (addedCount > 0) parts.push(`thêm mới ${addedCount}`)
    if (mergedCount > 0) parts.push(`cộng dồn ${mergedCount}`)

    if (parts.length > 0) {
      const notes = []
      if (reducedFromFridge > 0) notes.push(`đã trừ lượng sẵn có của ${reducedFromFridge} nguyên liệu`)
      if (skippedFromFridge > 0) notes.push(`bỏ qua ${skippedFromFridge} nguyên liệu đã đủ trong tủ lạnh`)
      const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : ''
      toast(`Đã ${parts.join(' và ')} nguyên liệu vào sổ Đi chợ${suffix}.`)
    } else if (skippedFromFridge > 0) {
      toast('Toàn bộ nguyên liệu cần dùng đều đã có đủ trong tủ lạnh!')
    } else {
      toast('Các nguyên liệu cần mua đều đã được cập nhật trong sổ Đi chợ.')
    }
  }

  function handleToggleFridge(item) {
    const added = toggleFridgeItem(item.name)
    toast(
      added
        ? `Đã đánh dấu "${item.name}" có sẵn trong tủ lạnh`
        : `Đã bỏ "${item.name}" khỏi danh sách có sẵn`
    )
  }

  function openPicker(dayIdx, mealKey, { dishIndex = 0, mode = 'add', role = null } = {}) {
    setPickerTarget({ dayIdx, mealKey, dishIndex, mode, role })
  }

  /** Lưu 1 món (`mode="replace"`) hoặc nhiều món cùng lúc (`mode="add"`) vào bữa ăn đã chọn. */
  function handlePickDish(dishOrDishes) {
    if (!pickerTarget || !dishOrDishes) return
    const { dayIdx, mealKey, dishIndex, mode, role } = pickerTarget
    const pickedList = (Array.isArray(dishOrDishes) ? dishOrDishes : [dishOrDishes]).filter(d => d?.id)
    if (pickedList.length === 0) return

    registerDishInCache(pickedList)
    if (mode === 'replace') {
      replaceDishInWeekMeal(dayIdx, mealKey, dishIndex, pickedList[0].id, weekKey)
    } else if (pickedList.length === 1) {
      const existingCount = (resolvedPlan[dayIdx]?.[mealKey] || []).length
      const resolvedRole =
        mealKey === 'breakfast'
          ? 'breakfast'
          : role || (existingCount === 0 ? 'main' : existingCount === 1 ? 'soup' : 'side')
      addDishToWeekMeal(dayIdx, mealKey, pickedList[0].id, resolvedRole, weekKey)
    } else {
      // Thêm nhiều món cùng lúc trong 1 lời gọi `PUT /api/v1/meal-plans/days/{plan_date}` duy nhất
      const currentEntries = (resolvedPlan[dayIdx]?.[mealKey] || []).map(it => ({ id: it.id, role: it.role }))
      const existingIds = new Set(currentEntries.map(e => e.id))
      const merged = [...currentEntries]
      pickedList.forEach((dish, offset) => {
        if (existingIds.has(dish.id)) return
        existingIds.add(dish.id)
        const slotIndex = merged.length
        const resolvedRole =
          mealKey === 'breakfast'
            ? 'breakfast'
            : offset === 0 && role
              ? role
              : slotIndex === 0
                ? 'main'
                : slotIndex === 1
                  ? 'soup'
                  : 'side'
        merged.push({ id: dish.id, role: resolvedRole })
      })
      setWeekMeal(dayIdx, mealKey, merged, weekKey)
    }
    setPickerTarget(null)
  }

  /** Lưu kết quả Tự lên thực đơn 3 bữa (Sáng · Trưa · Tối) trong 1 lời gọi API nguyên tử. */
  function handleSaveManualPlan(mealsMap) {
    if (!pickerTarget || !mealsMap) return
    const { dayIdx } = pickerTarget
    const nextDayMeals = {}
    MEAL_SECTIONS.forEach(ms => {
      const pickedList = Array.isArray(mealsMap[ms.key]) ? mealsMap[ms.key] : []
      if (pickedList.length === 0) {
        nextDayMeals[ms.key] = null
        return
      }
      registerDishInCache(pickedList)
      nextDayMeals[ms.key] = pickedList.map((d, idx) => ({
        id: d.id,
        role: ms.key === 'breakfast' ? 'breakfast' : idx === 0 ? 'main' : idx === 1 ? 'soup' : 'side',
      }))
    })
    saveDayPlan(dayIdx, nextDayMeals, weekKey)
    setPickerTarget(null)
    setTimeout(() => {
      const el = document.getElementById('plan-day-stage')
      if (!el) return
      const stickyHeader = document.querySelector('.topbar-sticky')
      const offset = (stickyHeader?.offsetHeight || 136) + 12
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset), behavior: 'smooth' })
    }, 90)
  }

  /** Hợp nhất toàn bộ kho món cục bộ để truyền cho hộp thoại Tùy chỉnh đổi món ăn. */
  const swapCandidatesPool = useMemo(
    () =>
      Array.from(
        new Map([...Object.values(dishCache || {}), ...activePool].filter(d => d?.id).map(d => [d.id, d])).values()
      ),
    [activePool, dishCache]
  )

  const pickerCurrentDish = pickerTarget
    ? resolvedPlan[pickerTarget.dayIdx]?.[pickerTarget.mealKey]?.[pickerTarget.dishIndex]?.dish ?? null
    : null

  const pickerExcludeIds = useMemo(() => {
    if (!pickerTarget) return []
    return MEAL_SECTIONS.flatMap(ms =>
      (resolvedPlan[pickerTarget.dayIdx]?.[ms.key] || []).map(item => item.id)
    ).filter(Boolean)
  }, [pickerTarget, resolvedPlan])

  const pickerSlotLabel = pickerTarget
    ? MEAL_SECTIONS.find(m => m.key === pickerTarget.mealKey)?.label || ''
    : ''

  return (
    <section id="page-plan" className="mp2-page mp2-page--compact-top">
      {/* SECTION 1 – WEEKLY MEAL PLANNER (Đẩy sát lên đầu trang, phân bữa Sáng · Trưa · Tối rõ ràng) */}
      <section className="mp2-planner" aria-labelledby="mp2-planner-label">
        {catalogError && (
          <div className="mp2-error-bar mp2-error-bar--inline" role="alert">
            <span>{catalogError}</span>
            <button type="button" onClick={reloadCatalog}>
              Thử tải lại
            </button>
          </div>
        )}

        <div className="mp2-weekbar">
          <div className="mp2-week-nav" aria-label="Chọn tuần lập kế hoạch">
            <div className="mp2-week-group">
              <button
                type="button"
                className="mp2-week-ico"
                onClick={() => setWeekOffset(w => w - 1)}
                aria-label="Tuần trước"
                title="Tuần trước"
              >
                <ChevronLeft size={16} strokeWidth={2.2} />
              </button>

              <strong id="mp2-planner-label" className="mp2-week-range">
                Tuần {dates[0]} – {dates[6]}
              </strong>

              <button
                type="button"
                className="mp2-week-ico"
                onClick={() => setWeekOffset(w => w + 1)}
                aria-label="Tuần sau"
                title="Tuần sau"
              >
                <ChevronRight size={16} strokeWidth={2.2} />
              </button>
            </div>

            {weekOffset === 0 ? (
              <span className="mp2-week-badge">Tuần hiện tại</span>
            ) : (
              <button
                type="button"
                className="mp2-week-today-btn"
                onClick={() => {
                  setWeekOffset(0)
                  setActiveDay(todayIdx)
                }}
              >
                Hôm nay
              </button>
            )}
          </div>

          <div className="mp2-planner-tools">
            <div className="mp2-view-toggle" role="tablist" aria-label="Chế độ xem thực đơn">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'day'}
                className={viewMode === 'day' ? 'is-active' : ''}
                onClick={() => setViewMode('day')}
              >
                Theo ngày
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'week'}
                className={viewMode === 'week' ? 'is-active' : ''}
                onClick={() => setViewMode('week')}
              >
                Tổng quan tuần
              </button>
            </div>

            <button type="button" className="mp2-btn-primary mp2-btn-cta" onClick={handleRegenerateWeek}>
              <Sparkles size={14} strokeWidth={2} />
              <span>{totalWeekDishes > 0 ? 'Gợi ý lại tuần' : 'Gợi ý thực đơn tuần'}</span>
            </button>

            {totalWeekDishes > 0 && (
              <div className="mp2-more-wrap" ref={weekMenuRef}>
                <button
                  type="button"
                  className={`mp2-more-btn${weekMenuOpen ? ' is-open' : ''}`}
                  aria-label="Tùy chọn khác cho tuần"
                  aria-expanded={weekMenuOpen}
                  onClick={() => setWeekMenuOpen(o => !o)}
                >
                  <MoreHorizontal size={17} strokeWidth={2} />
                </button>
                {weekMenuOpen && (
                  <div className="mp2-more-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      className="mp2-more-danger"
                      onClick={() => {
                        setWeekMenuOpen(false)
                        handleClearWeek()
                      }}
                    >
                      <Trash2 size={14} strokeWidth={2} />
                      <span>Làm trống tuần</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 7 thẻ ngày tách rời (chỉ hiện ở chế độ Theo ngày; ở Tổng quan tuần 7 cột ngày đóng vai trò điều hướng trực tiếp) */}
        {viewMode === 'day' && (
          <div className="mp2-daystrip" role="tablist" aria-label="7 ngày trong tuần">
            {WEEKDAYS.map((day, idx) => {
              const isActive = idx === activeDay
              const isToday = weekOffset === 0 && idx === todayIdx
              const dayMeals = resolvedPlan[idx]
              const stats = getDayStats(dayMeals)
              const hasAllergy = weekAllergies[idx]?.hasAny
              return (
                <button
                  key={day}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`${day}, ${dates[idx]}: ${stats.mealCount}/3 bữa`}
                  title={`${day} (${dates[idx]}) · ${stats.mealCount}/3 bữa (${stats.dishCount} món)`}
                  className={`mp2-daytab${isActive ? ' is-active' : ''}${isToday ? ' is-today' : ''}${stats.dishCount === 0 ? ' is-empty' : ''}`}
                  onClick={() => {
                    setActiveDay(idx)
                    if (viewMode === 'week') setViewMode('day')
                  }}
                >
                  <span className="mp2-daytab-top">
                    <span className="mp2-daytab-short">{SHORT_DAYS[idx]}</span>
                    {isToday && <span className="mp2-today-tag">Hôm nay</span>}
                    {hasAllergy && (
                      <span
                        className="mp2-allergy-dot"
                        title="Có món cần lưu ý dị ứng gia đình"
                        aria-label="Cảnh báo dị ứng"
                      />
                    )}
                  </span>
                  <span className="mp2-daytab-date">{dates[idx]}</span>
                  <span className="mp2-meal-dots" aria-hidden="true">
                    {MEAL_SECTIONS.map(ms => {
                      const hasMeal = (dayMeals?.[ms.key] || []).length > 0
                      return (
                        <span
                          key={ms.key}
                          className={`mp2-meal-dot${hasMeal ? ' is-filled' : ''}`}
                        />
                      )
                    })}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {viewMode === 'day' ? (
          <div id="plan-day-stage" className="mp2-day-stage">
            <div className="mp2-day-stage-head">
              <div>
                <h2 className="mp2-day-heading">
                  {WEEKDAYS[activeDay]}, {dates[activeDay]}
                </h2>
                <p className="mp2-day-meta">
                  {currentDayStats.dishCount > 0
                    ? `${currentDayStats.mealCount}/3 bữa ăn · ${currentDayStats.dishCount} món · ~${currentDayStats.cal.toLocaleString('vi-VN')} kcal`
                    : 'Chưa có món ăn nào cho ngày này'}
                </p>
              </div>

              <div className="mp2-day-head-actions">
                {/* Bộ chọn số người ăn linh hoạt riêng cho ngày đang xem (độc lập với số thành viên Gia đình) */}
                <div className="mp2-servings-control" role="group" aria-label="Số người ăn cho ngày này">
                  <span className="mp2-servings-label">
                    <Users size={14} strokeWidth={2.1} aria-hidden="true" />
                    <span>Khẩu phần:</span>
                  </span>
                  <button
                    type="button"
                    className="mp2-servings-btn"
                    disabled={activeDayServings <= 1}
                    onClick={() => setDayServings(activeDateKey, activeDayServings - 1)}
                    aria-label="Giảm 1 người ăn"
                  >
                    <Minus size={13} strokeWidth={2.3} />
                  </button>
                  <strong className="mp2-servings-val">{activeDayServings} người</strong>
                  <button
                    type="button"
                    className="mp2-servings-btn"
                    disabled={activeDayServings >= 20}
                    onClick={() => setDayServings(activeDateKey, activeDayServings + 1)}
                    aria-label="Tăng 1 người ăn"
                  >
                    <Plus size={13} strokeWidth={2.3} />
                  </button>
                </div>

                {currentDayStats.dishCount > 0 && (
                  <>
                    <button
                      type="button"
                      className="mp2-filter-pill"
                      onClick={() => handleSuggestDay(activeDay)}
                    >
                      <span>Tùy chỉnh</span>
                      <SlidersHorizontal size={15} strokeWidth={2.1} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="mp2-link-muted"
                      onClick={() => handleClearDay(activeDay)}
                    >
                      Xóa ngày
                    </button>
                  </>
                )}
              </div>
            </div>

            {dayAllergySummaries.length > 0 && (
              <div className="mp2-allergy-banner" role="status">
                <AlertTriangle size={15} strokeWidth={2} />
                <span>
                  <strong>Lưu ý khẩu vị gia đình:</strong> {dayAllergySummaries.join(' · ')}
                </span>
              </div>
            )}

            {currentDayStats.dishCount === 0 ? (
              /* Trạng thái chờ trống thiết kế mới đồng bộ với Trang chủ DailyMeal */
              <EmptyMealStateCard
                dayLabel={isViewingToday ? 'hôm nay' : WEEKDAYS[activeDay]}
                eyebrow={isViewingToday ? 'THỰC ĐƠN HÔM NAY' : `THỰC ĐƠN ${WEEKDAYS[activeDay].toUpperCase()}`}
                onQuickSuggest={() => handleSuggestDay(activeDay)}
                onManualPlan={() => openPicker(activeDay, 'breakfast', { mode: 'manual' })}
              />
            ) : (
              /* 3 KHUNG BỮA ĂN TÁCH BẠCH RÕ RÀNG: BỮA SÁNG (1 món) · BỮA TRƯA (mâm 2–3 món) · BỮA TỐI (mâm 2–3 món) */
              <div className="mp2-meal-sections">
                {MEAL_SECTIONS.map(ms => {
                  const slotItems = currentDayMeals[ms.key] || []
                  const blockStats = getMealBlockStats(slotItems)
                  const isBreakfast = ms.key === 'breakfast'
                  const nextAddRole = isBreakfast
                    ? 'breakfast'
                    : slotItems.length === 0
                      ? 'main'
                      : slotItems.length === 1
                        ? 'soup'
                        : 'side'

                  return (
                    <section
                      key={ms.key}
                      id={`plan-meal-${ms.key}`}
                      className={`mp2-meal-block mp2-meal-block--${ms.tone}`}
                      aria-label={ms.label}
                    >
                      <header className="mp2-meal-block-head">
                        <div className="mp2-meal-block-title">
                          <span className={`mp2-meal-icon mp2-meal-icon--${ms.tone}`} aria-hidden="true">
                            <MealSlotLogo meal={ms.key} size={40} />
                          </span>
                          <div>
                            <div className="mp2-meal-title-line">
                              <h3>{ms.label}</h3>
                              <span className="mp2-meal-count-pill">
                                {blockStats.count === 0
                                  ? 'Chưa chọn món'
                                  : `${blockStats.count} món`}
                              </span>
                            </div>
                            <p className="mp2-meal-block-sub">
                              {blockStats.count > 0
                                ? `Tổng ${blockStats.time} phút chuẩn bị · ~${blockStats.cal.toLocaleString('vi-VN')} kcal`
                                : ms.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="mp2-meal-block-ops">
                          <button
                            type="button"
                            className="mp2-meal-op-btn"
                            onClick={() => openPicker(activeDay, ms.key, { mode: 'add', role: nextAddRole })}
                          >
                            <Plus size={14} strokeWidth={2.2} />
                            <span>Thêm món</span>
                          </button>
                          {slotItems.length > 0 && (
                            <button
                              type="button"
                              className="mp2-meal-op-clear"
                              onClick={() => handleRemoveDish(activeDay, ms.key, null)}
                              title={`Xóa toàn bộ ${ms.label.toLowerCase()}`}
                            >
                              Xóa bữa
                            </button>
                          )}
                        </div>
                      </header>

                      {slotItems.length === 0 ? (
                        <div className="mp2-meal-empty-row">
                          <span>Chưa có món cho {ms.label.toLowerCase()} {WEEKDAYS[activeDay]}.</span>
                          <button
                            type="button"
                            className="mp2-btn-outline mp2-btn-sm"
                            onClick={() => openPicker(activeDay, ms.key, { mode: 'add', role: nextAddRole })}
                          >
                            <Plus size={13} strokeWidth={2.2} />
                            <span>Thêm món</span>
                          </button>
                        </div>
                      ) : (
                        /* Dải thẻ kéo ngang không xuống dòng: bấm ảnh/tên món mở Xem nhanh, bấm "Công thức" sang Vào bếp */
                        <MealDishRail
                          mealKey={ms.key}
                          mealLabel={ms.label}
                          dayIdx={activeDay}
                          slotItems={slotItems}
                          members={members}
                          onOpenQuickView={dish => dish?.id && setQuickViewDish(dish)}
                          onShowRecipe={id => onShowRecipe(id, { source: 'plan', dateKey: activeDateKey })}
                          onOpenReplacePicker={(targetDay, targetMeal, dishIndex, role) =>
                            openPicker(targetDay, targetMeal, {
                              dishIndex,
                              mode: 'replace',
                              role,
                            })
                          }
                          onRemoveDish={handleRemoveDish}
                        />
                      )}
                    </section>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          /* Chế độ Tổng quan tuần: ma trận 7 cột × 4 hàng gọn trọn trong 1 khung màn hình, đồng đều không đánh dấu xanh ngày hôm nay */
          <div id="plan-week-board" className="mp2-week-board-scroll">
            <div className="mp2-week-board" role="region" aria-label="Tổng quan thực đơn 7 ngày trong tuần">
              {/* Hàng 1: Tiêu đề 7 ngày trong tuần */}
              {BOARD_WEEKDAYS.map((dayTitle, idx) => (
                <button
                  key={`head-${dayTitle}`}
                  type="button"
                  style={{ gridColumn: idx + 1, gridRow: 1 }}
                  className={`mp2-wb-col-head${idx === 6 ? ' is-last-col' : ''}`}
                  onClick={() => {
                    setActiveDay(idx)
                    setViewMode('day')
                  }}
                  title={`Xem chi tiết ${WEEKDAYS[idx]}, ${dates[idx]}`}
                >
                  <strong className="mp2-wb-day-title">
                    {dayTitle} ({dates[idx]})
                  </strong>
                </button>
              ))}

              {/* Hàng 2–4: Bữa sáng (row 2), Bữa trưa (row 3), Bữa tối (row 4) — đồng đều chiều cao theo từng hàng và vừa trọn 1 màn hình */}
              {MEAL_SECTIONS.map((ms, rowOffset) =>
                BOARD_WEEKDAYS.map((dayTitle, idx) => {
                  const slotItems = resolvedPlan[idx]?.[ms.key] || []

                  return (
                    <div
                      key={`cell-${ms.key}-${idx}`}
                      style={{ gridColumn: idx + 1, gridRow: rowOffset + 2 }}
                      className={`mp2-wb-cell${idx === 6 ? ' is-last-col' : ''}${rowOffset === 2 ? ' is-last-row' : ''}`}
                    >
                      <div
                        className={`mp2-wb-meal-card mp2-wb-meal-card--${ms.tone}${slotItems.length === 0 ? ' is-empty' : ''}`}
                      >
                        <div className="mp2-wb-meal-head">
                          <span className="mp2-wb-meal-label">
                            <span className={`mp2-wb-meal-dot is-${ms.tone}`} aria-hidden="true" />
                            <span>{ms.label}</span>
                          </span>
                        </div>

                        {slotItems.length === 0 ? (
                          <button
                            type="button"
                            className="mp2-wb-add-btn"
                            onClick={() =>
                              openPicker(idx, ms.key, {
                                mode: 'add',
                                role: ms.key === 'breakfast' ? 'breakfast' : 'main',
                              })
                            }
                          >
                            + Thêm món
                          </button>
                        ) : (
                          <ul className="mp2-wb-dish-list">
                            {slotItems.map((entry, dIdx) => {
                              const cleanName = stripDishEmoji(entry.dish.name)
                              return (
                                <li key={`${ms.key}-${entry.id}-${dIdx}`}>
                                  <button
                                    type="button"
                                    className="mp2-wb-dish-text"
                                    onClick={() => setQuickViewDish(entry.dish)}
                                    title={cleanName}
                                  >
                                    {cleanName}
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2 – KITCHEN PREPARATION ("Chuẩn bị cho căn bếp") */}
      <section className="mp2-kitchen" aria-labelledby="mp2-kitchen-heading">
        <div className="mp2-kitchen-split">
          <div className="mp2-kitchen-media">
            <img
              src={kitchenFreshPhoto}
              alt="Nguyên liệu tươi sạch chuẩn bị cho bữa cơm gia đình"
              loading="lazy"
            />
          </div>

          <div className="mp2-kitchen-body">
            <span className="mp2-eyebrow">CHUẨN BỊ CHO CĂN BẾP</span>
            <h2 id="mp2-kitchen-heading" className="mp2-sec-title">
              Chuẩn bị cho căn bếp
            </h2>
            <p className="mp2-kitchen-desc">
              {prepIngredients.length === 0
                ? 'Khi thực đơn đã có món, nguyên liệu sẽ tự động tổng hợp tại đây để bạn đối chiếu tủ lạnh và chuyển sang Đi chợ.'
                : `${prepIngredients.length} nguyên liệu cho ${viewMode === 'week' ? `tuần ${dates[0]} – ${dates[6]}` : `${WEEKDAYS[activeDay]}, ${dates[activeDay]} (${activeDayServings} người)`} · ${prepBreakdown.inFridge.length} đã có trong tủ lạnh · ${prepBreakdown.toBuy.length} cần mua.`}
            </p>

            {prepIngredients.length > 0 && (
              <ul className="mp2-ing-list" aria-label="Danh sách nguyên liệu đối chiếu tủ lạnh">
                {prepIngredients.slice(0, 12).map(item => {
                  const inFridge = isIngredientInFridge(item.name, fridgeItems)
                  return (
                    <li key={item.name}>
                      <button
                        type="button"
                        className={`mp2-ing-item${inFridge ? ' is-in-fridge' : ''}`}
                        onClick={() => handleToggleFridge(item)}
                        aria-pressed={inFridge}
                      >
                        <span className="mp2-ing-box" aria-hidden="true">
                          {inFridge && <Check size={11} strokeWidth={2.6} />}
                        </span>
                        <span className="mp2-ing-name">{item.label}</span>
                        {inFridge && <span className="mp2-ing-tag">Tủ lạnh</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="mp2-kitchen-actions">
              <button
                type="button"
                className="mp2-btn-primary"
                onClick={handlePushMissingToShopping}
                disabled={prepIngredients.length === 0}
              >
                <span>
                  {prepBreakdown.toBuy.length > 0
                    ? `Thêm ${prepBreakdown.toBuy.length} nguyên liệu vào Đi chợ`
                    : 'Đẩy nguyên liệu sang Đi chợ'}
                </span>
              </button>

              {onNavigate && (
                <button
                  type="button"
                  className="mp2-link-action"
                  onClick={() => onNavigate('shopping')}
                >
                  <span>Mở danh sách Đi chợ</span>
                  <ArrowRight size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Hộp thoại Tùy chỉnh đổi món / thêm món / tự lên thực đơn 3 bữa (mount có điều kiện để tự reset state sạch) */}
      {Boolean(pickerTarget) && (
        <DishSwapModal
          key={`${pickerTarget.mode}-${pickerTarget.dayIdx}-${pickerTarget.mealKey}-${pickerTarget.dishIndex ?? 0}`}
          open
          mode={pickerTarget.mode || 'replace'}
          dayLabel={WEEKDAYS[pickerTarget.dayIdx] || 'Hôm nay'}
          mealKey={pickerTarget.mealKey || 'lunch'}
          mealLabel={pickerSlotLabel}
          slotRole={pickerTarget.role || null}
          currentDish={pickerCurrentDish}
          excludeIds={pickerExcludeIds}
          candidatesPool={swapCandidatesPool}
          members={members}
          familyProfileIds={familyProfileIds}
          isAuthenticated={isAuthenticated}
          onClose={() => setPickerTarget(null)}
          onSelectDish={handlePickDish}
          onSaveManualPlan={handleSaveManualPlan}
        />
      )}

      {/* Modal Tùy chỉnh mâm cơm / thực đơn tuần gợi ý (chỉ giữ tiêu chí có thật trong DB) */}
      {Boolean(customizeModal) && (
        <MealCustomizeModal
          key={`${customizeModal.mode}-${customizeModal.dayIdx ?? 0}`}
          open
          mode={customizeModal.mode || 'day'}
          dayLabel={
            customizeModal.mode === 'day'
              ? customizeModal.dayIdx === todayIdx && weekOffset === 0
                ? 'hôm nay'
                : WEEKDAYS[customizeModal.dayIdx] || 'ngày đã chọn'
              : 'tuần này'
          }
          defaultPersonCount={
            customizeModal.mode === 'day'
              ? getDayServings(getCalendarDateForWeekDay(weekKey, customizeModal.dayIdx) || activeDateKey)
              : activeDayServings
          }
          defaultAvoidIngredients={familyAllergies}
          submitting={customSubmitting}
          onClose={() => setCustomizeModal(null)}
          onSubmit={handleApplyCustomSuggestion}
        />
      )}

      {/* Modal nhắc bổ sung năm sinh / giới tính cho hồ sơ cũ khi bấm gợi ý thực đơn (Issue #56) */}
      {pendingSuggestAction && incompleteMembers.length > 0 && (
        <NutritionIncompleteModal
          incompleteMembers={incompleteMembers}
          onClose={() => setPendingSuggestAction(null)}
          onSelectMember={handleSelectIncompleteMember}
          onContinueAnyway={handleContinueSuggestAnyway}
        />
      )}

      {/* Hộp thoại xem nhanh món ăn đồng bộ với Trang chủ & Khám phá món ăn (quy đổi định lượng theo số người ăn) */}
      <RecipeQuickViewModal
        recipeId={quickViewDish?.id || null}
        initialDish={quickViewDish}
        targetServings={activeDayServings}
        onClose={() => setQuickViewDish(null)}
        onStartCook={id => onShowRecipe(id, { source: 'plan', dateKey: activeDateKey })}
      />
    </section>
  )
}
