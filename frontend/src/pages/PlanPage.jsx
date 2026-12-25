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
  Clock,
  Moon,
  MoreHorizontal,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Zap,
} from 'lucide-react'
import kitchenFreshPhoto from '@/assets/landing-kitchen-fresh.jpg'
import { dishes as fallbackDishes } from '@/data/dishes'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { recipesApi, recommendationsApi } from '@/services'
import { getWeekDates, getWeekKey } from '@/utils/date'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import { normalizeMealSlot } from '@/utils/mealPlan'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import dishFallback from '@/assets/dish-fallback.svg'
import NutritionIncompleteModal from '@/components/family/NutritionIncompleteModal'
import MealCustomizeModal from '@/components/plan/MealCustomizeModal'
import DishSwapModal from '@/components/plan/DishSwapModal'

const MEAL_SECTIONS = [
  {
    key: 'breakfast',
    label: 'Bữa sáng',
    short: 'Sáng',
    subtitle: 'Khởi đầu ngày mới đủ năng lượng',
    Icon: Sunrise,
    tone: 'breakfast',
  },
  {
    key: 'lunch',
    label: 'Bữa trưa',
    short: 'Trưa',
    subtitle: 'Mâm cơm gia đình đủ chất',
    Icon: Sun,
    tone: 'lunch',
  },
  {
    key: 'dinner',
    label: 'Bữa tối',
    short: 'Tối',
    subtitle: 'Bữa cơm sum vầy ấm cúng',
    Icon: Moon,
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

/** Tổng hợp toàn bộ nguyên liệu (lọc trùng) từ tất cả các món trong ngày hoặc cả tuần. */
function collectIngredientsForMeals(daysList) {
  const seen = new Set()
  const items = []
  daysList.forEach(dayMeals => {
    MEAL_SECTIONS.forEach(ms => {
      const slotItems = dayMeals?.[ms.key] || []
      slotItems.forEach(({ dish }) => {
        if (!dish || !Array.isArray(dish.ingredients)) return
        const source =
          Array.isArray(dish.rawIngredients) && dish.rawIngredients.length > 0
            ? dish.rawIngredients
            : dish.ingredients
        source.forEach(raw => {
          const parsed = parseIngredientEntry(raw)
          if (!parsed) return
          const key = parsed.name.toLowerCase()
          if (!seen.has(key)) {
            seen.add(key)
            items.push(parsed)
          }
        })
      })
    })
  })
  return items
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

function matchesMealSlotHint(dish, mealKey, role) {
  if (!dish) return false
  if (mealKey === 'breakfast' || role === 'breakfast') return isLightBreakfastDish(dish) || (Number(dish.time) || 30) <= 20
  if (role === 'soup') return isSoupDish(dish)
  if (role === 'side') return isSideDish(dish)
  if (role === 'main') return isMainDish(dish)
  return isMainDish(dish) || isSoupDish(dish) || isSideDish(dish)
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

/** Minh họa SVG bếp gia đình thanh lịch cho trạng thái chưa có thực đơn (đồng bộ bảng màu DailyMeal). */
function EmptyMealIllustration() {
  return (
    <svg
      className="mp2-empty-illus"
      viewBox="0 0 240 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <ellipse cx="120" cy="78" rx="94" ry="44" fill="#F1F6EE" />
      <ellipse cx="120" cy="112" rx="76" ry="8" fill="#E3ECE0" />

      <rect x="128" y="20" width="70" height="5" rx="2.5" fill="#B5C4B7" />
      <circle cx="138" cy="22.5" r="2.2" fill="#5D7463" />
      <circle cx="163" cy="22.5" r="2.2" fill="#5D7463" />
      <circle cx="188" cy="22.5" r="2.2" fill="#5D7463" />
      <rect x="136.8" y="24" width="2.6" height="24" rx="1.3" fill="#B67C4E" />
      <path d="M132 48 C132 54 144 54 144 48 Z" fill="#C9D5CB" stroke="#4D6354" strokeWidth="1.6" />
      <rect x="161.8" y="24" width="2.6" height="19" rx="1.3" fill="#B67C4E" />
      <rect x="157" y="42" width="12" height="14" rx="2.2" fill="#DCE5DD" stroke="#4D6354" strokeWidth="1.6" />
      <line x1="160.5" y1="45" x2="160.5" y2="53" stroke="#6B7F71" strokeWidth="1.2" />
      <line x1="165.5" y1="45" x2="165.5" y2="53" stroke="#6B7F71" strokeWidth="1.2" />
      <rect x="186.8" y="24" width="2.6" height="22" rx="1.3" fill="#B67C4E" />
      <ellipse cx="188" cy="50" rx="6.5" ry="6.5" fill="#DCE5DD" stroke="#4D6354" strokeWidth="1.6" />
      <circle cx="186" cy="49" r="1" fill="#4D6354" />
      <circle cx="190" cy="49" r="1" fill="#4D6354" />
      <circle cx="188" cy="52" r="1" fill="#4D6354" />

      <g transform="rotate(-14 68 58)">
        <rect x="64" y="34" width="5" height="32" rx="2.5" fill="#D59A62" stroke="#6D4B2B" strokeWidth="1.5" />
        <ellipse cx="66.5" cy="34" rx="6.5" ry="9" fill="#E3AF79" stroke="#6D4B2B" strokeWidth="1.5" />
      </g>
      <g transform="rotate(6 82 54)">
        <rect x="79.5" y="36" width="3.5" height="28" rx="1.7" fill="#C48952" stroke="#6D4B2B" strokeWidth="1.4" />
        <ellipse cx="81.2" cy="31" rx="6.5" ry="9" fill="#F2F6F1" stroke="#4D6354" strokeWidth="1.5" />
        <path d="M77 28 C79 34 83.5 34 85.5 28" stroke="#4D6354" strokeWidth="1.2" />
      </g>
      <g transform="rotate(18 93 60)">
        <rect x="90" y="38" width="5" height="28" rx="2.2" fill="#D59A62" stroke="#6D4B2B" strokeWidth="1.5" />
        <rect x="86.5" y="31" width="12" height="12" rx="2.5" fill="#E3AF79" stroke="#6D4B2B" strokeWidth="1.5" />
      </g>
      <rect x="68" y="61" width="26" height="34" rx="5" fill="#F5D78E" stroke="#6D5730" strokeWidth="1.7" />
      <path d="M68 69 H94" stroke="#E0BC68" strokeWidth="2" />

      <path d="M111 66 C109 60 114 56 112 50" stroke="#9BB0A0" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M123 64 C121 57 126 53 124 47" stroke="#9BB0A0" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M135 66 C133 60 138 56 136 50" stroke="#9BB0A0" strokeWidth="1.8" strokeLinecap="round" />

      <path d="M92 84 C92 104 105 112 123 112 C141 112 154 104 154 84 Z" fill="#FFFFFF" stroke="#2D4A38" strokeWidth="1.9" />
      <ellipse cx="123" cy="84" rx="31" ry="8.5" fill="#F4C97A" stroke="#2D4A38" strokeWidth="1.9" />
      <circle cx="114" cy="84" r="3" fill="#468B57" />
      <circle cx="128" cy="82" r="2.6" fill="#D95F36" />
      <circle cx="134" cy="86" r="2.4" fill="#468B57" />
      <line x1="130" y1="84" x2="152" y2="69" stroke="#C58145" strokeWidth="4.2" strokeLinecap="round" />
      <line x1="130" y1="84" x2="152" y2="69" stroke="#6D4B2B" strokeWidth="1.2" strokeLinecap="round" />

      <circle cx="57" cy="96" r="12" fill="#DE5438" stroke="#6A291C" strokeWidth="1.7" />
      <path d="M53 85 C56 82 60 82 62 85 L57 88 Z" fill="#3B824F" />
      <circle cx="72" cy="103" r="9" fill="#FBF5E4" stroke="#8C7B5B" strokeWidth="1.6" />
      <path d="M72 94 C71 99 71 106 72 111" stroke="#D5C6A5" strokeWidth="1.3" />

      <circle cx="171" cy="86" r="8.5" fill="#3F8E54" stroke="#234F30" strokeWidth="1.6" />
      <circle cx="182" cy="84" r="9" fill="#4CA362" stroke="#234F30" strokeWidth="1.6" />
      <circle cx="177" cy="93" r="8" fill="#327A45" stroke="#234F30" strokeWidth="1.6" />
      <path d="M174 98 L180 98 L178 109 L174 109 Z" fill="#8CC48B" stroke="#234F30" strokeWidth="1.5" />

      <path d="M148 109 L186 99 C190 98 192 103 188 106 L151 114 C147 115 145 110 148 109 Z" fill="#EE8336" stroke="#7A3F15" strokeWidth="1.6" />
      <path d="M188 101 C193 96 196 97 194 102 C198 101 199 105 194 106" stroke="#3B824F" strokeWidth="1.8" strokeLinecap="round" />

      <path d="M90 112 C95 106 102 107 104 112 C99 116 93 116 90 112 Z" fill="#46965A" stroke="#234F30" strokeWidth="1.3" />
    </svg>
  )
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
    setWeekMeal,
    addDishToWeekMeal,
    replaceDishInWeekMeal,
    swapWeekMeal,
    removeWeekMeal,
    clearDayMeals,
    clearWeekMeals,
    addBulkIngredients,
    fridgeItems,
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

  const familyProfileIds = useMemo(
    () =>
      (members || [])
        .map(m => Number(m?.profileId ?? m?.profile_id))
        .filter(id => Number.isInteger(id) && id > 0),
    [members]
  )
  const personCount = Math.max(1, Math.min(20, members?.length || 1))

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
    const scopeMeals = viewMode === 'week' ? resolvedPlan : [currentDayMeals]
    return collectIngredientsForMeals(scopeMeals)
  }, [viewMode, resolvedPlan, currentDayMeals])

  const prepBreakdown = useMemo(() => {
    const inFridge = []
    const toBuy = []
    prepIngredients.forEach(item => {
      if (isIngredientInFridge(item.name, fridgeItems)) {
        inFridge.push(item)
      } else {
        toBuy.push(item)
      }
    })
    return { inFridge, toBuy }
  }, [prepIngredients, fridgeItems])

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

        setWeekMeal(dayIdx, 'breakfast', breakfastDish ? [{ id: breakfastDish.id, role: 'breakfast' }] : null, weekKey)
        setWeekMeal(dayIdx, 'lunch', lunchTray, weekKey)
        setWeekMeal(dayIdx, 'dinner', dinnerTray, weekKey)
      } else {
        const usedWeek = new Set()
        const usedBreakfasts = new Set()
        for (let d = 0; d < 7; d++) {
          if (usedWeek.size >= Math.max(6, rankedAll.length - 6)) usedWeek.clear()
          if (usedBreakfasts.size >= rankedBreakfasts.length) usedBreakfasts.clear()
          const bfDish = pickUnique(rankedBreakfasts, usedBreakfasts, () => true)
          if (bfDish) usedWeek.add(bfDish.id)
          const lunchTray = buildTray(usedWeek, serverLunchCombos[d])
          const dinnerTray = buildTray(usedWeek, serverDinnerCombos[d])

          setWeekMeal(d, 'breakfast', bfDish ? [{ id: bfDish.id, role: 'breakfast' }] : null, weekKey)
          setWeekMeal(d, 'lunch', lunchTray, weekKey)
          setWeekMeal(d, 'dinner', dinnerTray, weekKey)
        }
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

  function handlePushMissingToShopping() {
    if (prepBreakdown.toBuy.length === 0) {
      toast('Nguyên liệu cần dùng đã có sẵn trong tủ lạnh!')
      return
    }
    const rawList = prepBreakdown.toBuy.map(item => item.raw)
    const { addedCount, skippedFromFridge } = addBulkIngredients(rawList)
    if (addedCount > 0) {
      toast(
        skippedFromFridge > 0
          ? `Đã thêm ${addedCount} nguyên liệu vào Đi chợ (trừ ${skippedFromFridge} món sẵn trong tủ lạnh)`
          : `Đã thêm ${addedCount} nguyên liệu cần mua vào danh sách Đi chợ`
      )
    } else {
      toast('Các nguyên liệu còn thiếu đều đã nằm trong danh sách Đi chợ')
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

  function handlePickDish(dish) {
    if (!pickerTarget || !dish?.id) return
    const { dayIdx, mealKey, dishIndex, mode, role } = pickerTarget
    registerDishInCache(dish)
    if (mode === 'replace') {
      replaceDishInWeekMeal(dayIdx, mealKey, dishIndex, dish.id, weekKey)
    } else {
      addDishToWeekMeal(dayIdx, mealKey, dish.id, role, weekKey)
    }
    const slotLabel = MEAL_SECTIONS.find(m => m.key === mealKey)?.label || 'bữa ăn'
    toast(
      mode === 'replace'
        ? `Đã đổi sang "${stripDishEmoji(dish.name)}" cho ${slotLabel} ${WEEKDAYS[dayIdx]}`
        : `Đã thêm "${stripDishEmoji(dish.name)}" vào ${slotLabel} ${WEEKDAYS[dayIdx]}`
    )
    setPickerTarget(null)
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

              {currentDayStats.dishCount > 0 && (
                <div className="mp2-day-head-actions">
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
                </div>
              )}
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
              /* Trạng thái chờ trống kiểu Hình 3 khi chưa có thực đơn cho ngày đang xem */
              <div className="mp2-empty-hero">
                <EmptyMealIllustration />
                <h3 className="mp2-empty-hero-title">
                  Bạn chưa có thực đơn nào cho {isViewingToday ? 'hôm nay' : WEEKDAYS[activeDay]}
                </h3>
                <p className="mp2-empty-hero-desc">
                  Nhận ngay gợi ý mâm cơm chuẩn Việt, đầy đủ dinh dưỡng chỉ trong vài giây.
                </p>
                <div className="mp2-empty-hero-actions">
                  <button
                    type="button"
                    className="mp2-empty-cta-primary"
                    onClick={() => handleSuggestDay(activeDay)}
                  >
                    <Zap size={16} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />
                    <span>Gợi ý nhanh cho {isViewingToday ? 'hôm nay' : WEEKDAYS[activeDay]}</span>
                  </button>
                  <button
                    type="button"
                    className="mp2-empty-cta-secondary"
                    onClick={() => openPicker(activeDay, 'lunch', { mode: 'add', role: 'main' })}
                  >
                    <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>Tự lên thực đơn</span>
                  </button>
                </div>
              </div>
            ) : (
              /* 3 KHUNG BỮA ĂN TÁCH BẠCH RÕ RÀNG: BỮA SÁNG (1 món) · BỮA TRƯA (mâm 2–3 món) · BỮA TỐI (mâm 2–3 món) */
              <div className="mp2-meal-sections">
                {MEAL_SECTIONS.map(ms => {
                  const IconComp = ms.Icon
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
                      className={`mp2-meal-block mp2-meal-block--${ms.tone}`}
                      aria-label={ms.label}
                    >
                      <header className="mp2-meal-block-head">
                        <div className="mp2-meal-block-title">
                          <span className={`mp2-meal-icon mp2-meal-icon--${ms.tone}`} aria-hidden="true">
                            <IconComp size={18} strokeWidth={2.1} />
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
                        /* Lưới 3 cột cố định, không giới hạn số món — tự xuống dòng tiếp theo từ trái sang phải */
                        <div className="mp2-meal-cards">
                          {slotItems.map((entry, dishIdx) => {
                            const dish = entry.dish
                            const cleanName = stripDishEmoji(dish.name)
                            const dishAllergies = getDishAllergyMatches(dish, members)
                            return (
                              <article key={`${ms.key}-${dish.id}-${dishIdx}`} className="mp2-meal-card">
                                <button
                                  type="button"
                                  className="mp2-meal-card-media"
                                  onClick={() => onShowRecipe(dish.id)}
                                  aria-label={`Xem công thức ${cleanName}`}
                                >
                                  <img
                                    src={sanitizeFoodImageUrl(dish.img, dish.id)}
                                    alt={cleanName}
                                    loading="lazy"
                                    onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                                  />
                                </button>

                                <div className="mp2-meal-card-body">
                                  {dishAllergies.length > 0 && (
                                    <div className="mp2-dish-badges">
                                      <span className="mp2-warn-tag">Lưu ý: {dishAllergies[0].allergy}</span>
                                    </div>
                                  )}
                                  <h4 className="mp2-tray-dish-title">
                                    <button type="button" onClick={() => onShowRecipe(dish.id)}>
                                      {cleanName}
                                    </button>
                                  </h4>
                                  <p className="mp2-tray-dish-meta">
                                    <Clock size={12} strokeWidth={2} aria-hidden="true" />
                                    <span>{dish.time} phút · {dish.cal}</span>
                                  </p>
                                  <div className="mp2-tray-dish-actions">
                                    <button
                                      type="button"
                                      className="mp2-action-btn"
                                      onClick={() =>
                                        openPicker(activeDay, ms.key, {
                                          dishIndex: dishIdx,
                                          mode: 'replace',
                                          role: entry.role,
                                        })
                                      }
                                    >
                                      <RefreshCw size={12} strokeWidth={2} />
                                      <span>Đổi món</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="mp2-link-action"
                                      onClick={() => onShowRecipe(dish.id)}
                                    >
                                      <span>Công thức</span>
                                      <ArrowRight size={12} strokeWidth={2} />
                                    </button>
                                    <button
                                      type="button"
                                      className="mp2-action-remove mp2-push-right"
                                      onClick={() => handleRemoveDish(activeDay, ms.key, dishIdx)}
                                      aria-label={`Gỡ ${cleanName} khỏi ${ms.label}`}
                                      title="Xóa món này"
                                    >
                                      <Trash2 size={14} strokeWidth={1.9} />
                                    </button>
                                  </div>
                                </div>
                              </article>
                            )
                          })}
                        </div>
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
                                    onClick={() => onShowRecipe(entry.dish.id)}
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
                : `${prepIngredients.length} nguyên liệu cho ${viewMode === 'week' ? `tuần ${dates[0]} – ${dates[6]}` : `${WEEKDAYS[activeDay]}, ${dates[activeDay]}`} · ${prepBreakdown.inFridge.length} đã có trong tủ lạnh · ${prepBreakdown.toBuy.length} cần mua.`}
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

      {/* Hộp thoại Tùy chỉnh đổi món / thêm món thiết kế đồng bộ với Modal Tùy chỉnh mâm cơm */}
      <DishSwapModal
        open={Boolean(pickerTarget)}
        mode={pickerTarget?.mode || 'replace'}
        dayLabel={pickerTarget ? WEEKDAYS[pickerTarget.dayIdx] : 'Hôm nay'}
        mealKey={pickerTarget?.mealKey || 'lunch'}
        mealLabel={pickerSlotLabel}
        slotRole={pickerTarget?.role || null}
        currentDish={pickerCurrentDish}
        excludeIds={pickerExcludeIds}
        candidatesPool={swapCandidatesPool}
        members={members}
        familyProfileIds={familyProfileIds}
        isAuthenticated={isAuthenticated}
        onClose={() => setPickerTarget(null)}
        onSelectDish={handlePickDish}
      />

      {/* Modal Tùy chỉnh mâm cơm / thực đơn tuần gợi ý (chỉ giữ tiêu chí có thật trong DB) */}
      <MealCustomizeModal
        open={Boolean(customizeModal)}
        mode={customizeModal?.mode || 'day'}
        dayLabel={
          customizeModal?.mode === 'day'
            ? customizeModal.dayIdx === todayIdx && weekOffset === 0
              ? 'hôm nay'
              : WEEKDAYS[customizeModal.dayIdx] || 'ngày đã chọn'
            : 'tuần này'
        }
        defaultPersonCount={personCount}
        defaultAvoidIngredients={familyAllergies}
        submitting={customSubmitting}
        onClose={() => setCustomizeModal(null)}
        onSubmit={handleApplyCustomSuggestion}
      />

      {/* Modal nhắc bổ sung năm sinh / giới tính cho hồ sơ cũ khi bấm gợi ý thực đơn (Issue #56) */}
      {pendingSuggestAction && incompleteMembers.length > 0 && (
        <NutritionIncompleteModal
          incompleteMembers={incompleteMembers}
          onClose={() => setPendingSuggestAction(null)}
          onSelectMember={handleSelectIncompleteMember}
          onContinueAnyway={handleContinueSuggestAnyway}
        />
      )}
    </section>
  )
}
