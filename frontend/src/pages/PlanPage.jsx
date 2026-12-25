/**
 * @file pages/PlanPage.jsx
 * @description Trang Lên thực đơn toàn diện theo concept "The Art of Meal Planning – Modern Vietnamese Kitchen":
 * 4 khu vực Editorial (Introduction · Hybrid Weekly Meal Planner · Meal Inspiration · Kitchen Preparation)
 * kết nối trực tiếp kho công thức PostgreSQL, hồ sơ dị ứng gia đình, Tủ lạnh và Giỏ đi chợ.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import planHeroPhoto from '@/assets/plan-family-meal-hero.jpg'
import kitchenFreshPhoto from '@/assets/landing-kitchen-fresh.jpg'
import { dishes as fallbackDishes } from '@/data/dishes'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { getWeekDates, getWeekKey } from '@/utils/date'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import { getPrimarySlotDishId } from '@/utils/mealPlan'
import { useHeroParallax } from '@/utils/useHeroMotion'
import { recommendationsApi } from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import MealCustomizeModal from '@/components/plan/MealCustomizeModal'
import dishFallback from '@/assets/dish-fallback.svg'

const MEAL_TYPES = [
  { key: 'breakfast', label: 'Bữa sáng', short: 'Sáng' },
  { key: 'lunch',     label: 'Bữa trưa',  short: 'Trưa' },
  { key: 'dinner',    label: 'Bữa tối',   short: 'Tối' },
]

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']
const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function getTodayIdx() {
  const dow = new Date().getDay()
  return dow === 0 ? 6 : dow - 1
}

function getPreferredSpotlightKey(isToday) {
  if (!isToday) return 'dinner'
  const hour = new Date().getHours()
  if (hour < 10) return 'breakfast'
  if (hour < 15) return 'lunch'
  return 'dinner'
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

function collectIngredientsForMeals(mealsList) {
  const seen = new Set()
  const items = []
  mealsList.forEach(dayMeals => {
    MEAL_TYPES.forEach(mt => {
      const dish = dayMeals?.[mt.key]
      if (!dish || !Array.isArray(dish.ingredients)) return
      dish.ingredients.forEach(raw => {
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
  return items
}

function getDayStats(dayMeals) {
  let count = 0
  let time = 0
  let cal = 0
  MEAL_TYPES.forEach(mt => {
    const d = dayMeals?.[mt.key]
    if (d) {
      count++
      time += Number(d.time) || 0
      cal += parseInt(d.cal, 10) || 0
    }
  })
  return { count, time, cal }
}

function matchesMealSlotHint(dish, mealKey) {
  if (!dish) return false
  const name = stripDishEmoji(dish.name || '').toLowerCase()
  if (mealKey === 'breakfast') {
    return (Number(dish.time) || 30) <= 30 || /(bún|phở|cháo|miến|xôi|bánh|trứng)/.test(name)
  }
  if (mealKey === 'dinner') {
    return dish.type === 'canh' || dish.type === 'rau' || /(canh|súp|xào|luộc|gỏi|nộm|rau)/.test(name)
  }
  return dish.type === 'man' || /(kho|rang|nướng|chiên|thịt|cá|sườn)/.test(name)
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

/**
 * Ghép một tổ hợp 3 món thật (Món chính + Món canh + Món rau) từ kho công thức hiện có,
 * ưu tiên tránh dị ứng gia đình và không trùng với các món đã có trong ngày đang chọn.
 */
function buildRealMealCombo(pool, excludeIds, members, seed = 0) {
  if (!Array.isArray(pool) || pool.length === 0) return []
  const safePool = pool.filter(d => getDishAllergyMatches(d, members).length === 0)
  const working = safePool.length >= 3 ? safePool : pool

  const pickByPredicate = (pred, usedSet, offset) => {
    const freshMatched = working.filter(d => !usedSet.has(d.id) && pred(d))
    const anyFresh = working.filter(d => !usedSet.has(d.id))
    const list = freshMatched.length > 0 ? freshMatched : anyFresh.length > 0 ? anyFresh : working
    return list[Math.abs(offset) % list.length] || null
  }

  const used = new Set(excludeIds)
  const mainDish = pickByPredicate(
    d => d.type === 'man' || /(kho|rang|chiên|nướng|thịt|cá|sườn)/i.test(d.name || ''),
    used,
    seed
  )
  if (mainDish) used.add(mainDish.id)

  const soupDish = pickByPredicate(
    d => d.type === 'canh' || /(canh|súp)/i.test(d.name || ''),
    used,
    seed + 1
  )
  if (soupDish) used.add(soupDish.id)

  const vegDish = pickByPredicate(
    d => d.type === 'rau' || /(xào|luộc|nộm|gỏi|rau|cải|đậu)/i.test(d.name || ''),
    used,
    seed + 2
  )

  return [
    mainDish && { role: 'Món chính', targetSlot: 'lunch', targetLabel: 'Bữa trưa', dish: mainDish },
    soupDish && { role: 'Món canh', targetSlot: 'dinner', targetLabel: 'Bữa tối', dish: soupDish },
    vegDish && { role: 'Món rau', targetSlot: 'dinner', targetLabel: 'Bữa tối', dish: vegDish },
  ].filter(Boolean)
}

export default function PlanPage({ onShowRecipe, onNavigate }) {
  const toast = useToast()
  const { isAuthenticated } = useAuth()
  const { parallaxStyle, handleMouseMove, handleMouseLeave } = useHeroParallax()
  const {
    catalogDishes,
    catalogLoading,
    catalogError,
    lastPlanSavedAt,
    reloadCatalog,
    dishCache,
    registerDishInCache,
    getPlanForWeek,
    setWeekMeal,
    swapWeekMeal,
    removeWeekMeal,
    clearDayMeals,
    clearWeekMeals,
    suggestDayMeals,
    regenerateWeekPlan,
    addBulkIngredients,
    fridgeItems,
    toggleFridgeItem,
    members,
    mealProfile,
    activeShoppingListId,
    reloadShoppingLists,
  } = useApp()

  const todayIdx = useMemo(() => getTodayIdx(), [])
  const [weekOffset, setWeekOffset] = useState(0)
  const [viewMode, setViewMode] = useState('day') // 'day' | 'week'
  const [activeDay, setActiveDay] = useState(todayIdx)
  const [comboSeed, setComboSeed] = useState(0)
  const [weekMenuOpen, setWeekMenuOpen] = useState(false)
  const weekMenuRef = useRef(null)

  const [customizeModal, setCustomizeModal] = useState(null) // { mode: 'day' | 'week', dayIdx: number } | null
  const [customizeSubmitting, setCustomizeSubmitting] = useState(false)
  const [apiCombo, setApiCombo] = useState(null)
  const [apiComboLoading, setApiComboLoading] = useState(false)
  const [confirmingCombo, setConfirmingCombo] = useState(false)

  const [pickerTarget, setPickerTarget] = useState(null)
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerFilter, setPickerFilter] = useState('slot')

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

  const resolvedPlan = useMemo(() => {
    return WEEKDAYS.map((_, idx) => {
      const entry = rawWeekPlan?.[idx] || {}
      return {
        breakfast: resolveDish(getPrimarySlotDishId(entry.breakfast)),
        lunch: resolveDish(getPrimarySlotDishId(entry.lunch)),
        dinner: resolveDish(getPrimarySlotDishId(entry.dinner)),
      }
    })
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [rawWeekPlan, dishCache, activePool])

  const familyAllergies = useMemo(() => getUniqueAllergies(members), [members])

  const weekAllergies = useMemo(() => {
    return resolvedPlan.map(dayMeals => {
      const byMeal = {}
      let hasAny = false
      MEAL_TYPES.forEach(mt => {
        const hits = getDishAllergyMatches(dayMeals[mt.key], members)
        byMeal[mt.key] = hits
        if (hits.length > 0) hasAny = true
      })
      return { byMeal, hasAny }
    })
  }, [resolvedPlan, members])

  const totalWeekMeals = useMemo(
    () => resolvedPlan.reduce((sum, day) => sum + getDayStats(day).count, 0),
    [resolvedPlan]
  )

  const currentDayMeals = resolvedPlan[activeDay]
  const currentDayStats = getDayStats(currentDayMeals)
  const currentDayAllergies = weekAllergies[activeDay]

  const isViewingToday = weekOffset === 0 && activeDay === todayIdx
  const spotlightKey = getPreferredSpotlightKey(isViewingToday)
  const spotlightMeta = MEAL_TYPES.find(m => m.key === spotlightKey) || MEAL_TYPES[2]
  const companionMetas = MEAL_TYPES.filter(m => m.key !== spotlightMeta.key)

  const dayAllergySummaries = useMemo(() => {
    const list = []
    MEAL_TYPES.forEach(mt => {
      const hits = currentDayAllergies?.byMeal?.[mt.key] || []
      if (hits.length > 0) {
        const dishName = stripDishEmoji(currentDayMeals[mt.key]?.name || '')
        const details = hits.map(h => `${h.memberName} kiêng ${h.allergy}`).join(', ')
        list.push(`${mt.label} (${dishName}): ${details}`)
      }
    })
    return list
  }, [currentDayAllergies, currentDayMeals])

  const inspirationCombo = useMemo(() => {
    if (apiCombo) {
      const items = [
        apiCombo.main_dish && { role: 'Món chính', targetSlot: 'lunch', targetLabel: 'Bữa trưa', dish: apiCombo.main_dish },
        apiCombo.soup_dish && { role: 'Món canh', targetSlot: 'dinner', targetLabel: 'Bữa tối', dish: apiCombo.soup_dish },
        apiCombo.side_dish && { role: 'Món rau · Xào', targetSlot: 'dinner', targetLabel: 'Bữa tối', dish: apiCombo.side_dish },
      ].filter(Boolean)
      if (items.length > 0) return items
    }
    const excludeIds = new Set(
      MEAL_TYPES.map(mt => currentDayMeals?.[mt.key]?.id).filter(Boolean)
    )
    return buildRealMealCombo(activePool, excludeIds, members, comboSeed)
  }, [apiCombo, activePool, currentDayMeals, members, comboSeed])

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

  const familyProfileIds = useMemo(
    () => members.map(m => Number(m.profileId ?? m.profile_id)).filter(n => Number.isInteger(n) && n > 0),
    [members]
  )

  function filterPoolByPreferences(pool, prefs) {
    const avoid = (prefs?.avoidIngredients || []).map(x => String(x).toLowerCase().trim()).filter(Boolean)
    const prefer = (prefs?.preferredIngredients || []).map(x => String(x).toLowerCase().trim()).filter(Boolean)
    const maxTime = prefs?.maxCookTime ? Number(prefs.maxCookTime) : null

    const filtered = pool.filter(d => {
      if (maxTime && Number(d.time) > maxTime) return false
      if (avoid.length > 0) {
        const hay = `${stripDishEmoji(d.name || '')} ${(d.ingredients || []).map(i => (typeof i === 'string' ? i : i?.ingredient_name || i?.name || '')).join(' ')}`.toLowerCase()
        if (avoid.some(a => hay.includes(a))) return false
      }
      return true
    })

    const base = filtered.length >= 3 ? filtered : pool
    if (prefer.length === 0) return base

    return [...base].sort((a, b) => {
      const textA = `${stripDishEmoji(a.name || '')} ${(a.ingredients || []).join(' ')}`.toLowerCase()
      const textB = `${stripDishEmoji(b.name || '')} ${(b.ingredients || []).join(' ')}`.toLowerCase()
      const scoreA = prefer.reduce((acc, p) => acc + (textA.includes(p) ? 1 : 0), 0)
      const scoreB = prefer.reduce((acc, p) => acc + (textB.includes(p) ? 1 : 0), 0)
      return scoreB - scoreA
    })
  }

  function handleRegenerateWeek() {
    setCustomizeModal({ mode: 'week', dayIdx: activeDay })
  }

  function handleClearWeek() {
    clearWeekMeals(weekKey)
    toast('Đã làm trống thực đơn tuần để bạn tự chọn món')
  }

  function handleSuggestDay(dayIdx) {
    setCustomizeModal({ mode: 'day', dayIdx })
  }

  async function handleCustomizeSubmit(prefs) {
    const target = customizeModal || { mode: 'day', dayIdx: activeDay }
    setCustomizeSubmitting(true)
    const rankedPool = filterPoolByPreferences(activePool, prefs)
    const morningPool = rankedPool.filter(d => matchesMealSlotHint(d, 'breakfast'))
    const breakfastChoices = morningPool.length > 0 ? morningPool : rankedPool

    let usedBackend = false
    if (isAuthenticated) {
      try {
        const combos = await recommendationsApi.recommendMealSets({
          person_count: prefs.personCount,
          profile_ids: familyProfileIds,
          max_cook_time: prefs.maxCookTime || undefined,
          limit: target.mode === 'week' ? 7 : 3,
        })
        const avoid = (prefs.avoidIngredients || []).map(x => String(x).toLowerCase().trim()).filter(Boolean)
        const safeCombos = combos.filter(c => {
          const dishes = [c.main_dish, c.soup_dish, c.side_dish].filter(Boolean)
          dishes.forEach(d => registerDishInCache(d))
          if (avoid.length === 0) return dishes.length > 0
          return !dishes.some(d => {
            const hay = `${stripDishEmoji(d.name || '')} ${(d.ingredients || []).map(i => (typeof i === 'string' ? i : i?.ingredient_name || i?.name || '')).join(' ')}`.toLowerCase()
            return avoid.some(a => hay.includes(a))
          })
        })

        const validCombos = safeCombos.length > 0 ? safeCombos : combos
        if (validCombos.length > 0) {
          usedBackend = true
          if (target.mode === 'day') {
            const picked = validCombos[0]
            setApiCombo(picked)
            const bDish = breakfastChoices[target.dayIdx % breakfastChoices.length] || picked.side_dish || picked.main_dish
            if (bDish?.id) setWeekMeal(target.dayIdx, 'breakfast', bDish.id, weekKey)
            if (picked.main_dish?.id) setWeekMeal(target.dayIdx, 'lunch', picked.main_dish.id, weekKey)
            const dinnerDish = picked.soup_dish || picked.side_dish
            if (dinnerDish?.id) setWeekMeal(target.dayIdx, 'dinner', dinnerDish.id, weekKey)
          } else {
            WEEKDAYS.forEach((_, idx) => {
              const picked = validCombos[idx % validCombos.length]
              const bDish = breakfastChoices[(idx * 3) % breakfastChoices.length] || picked.side_dish || picked.main_dish
              if (bDish?.id) setWeekMeal(idx, 'breakfast', bDish.id, weekKey)
              if (picked.main_dish?.id) setWeekMeal(idx, 'lunch', picked.main_dish.id, weekKey)
              const dinnerDish = picked.soup_dish || picked.side_dish
              if (dinnerDish?.id) setWeekMeal(idx, 'dinner', dinnerDish.id, weekKey)
            })
            setApiCombo(validCombos[0])
          }
        }
      } catch {
        // Fallback sang thuật toán gợi ý cục bộ bên dưới khi ngoại tuyến hoặc chưa đủ dữ liệu API
      }
    }

    if (!usedBackend) {
      if (target.mode === 'day') {
        if (prefs.avoidIngredients?.length || prefs.preferredIngredients?.length || prefs.maxCookTime) {
          const used = new Set()
          const bDish = breakfastChoices[0]
          if (bDish?.id) {
            used.add(bDish.id)
            setWeekMeal(target.dayIdx, 'breakfast', bDish.id, weekKey)
          }
          const lDish = rankedPool.find(d => !used.has(d.id) && matchesMealSlotHint(d, 'lunch')) || rankedPool.find(d => !used.has(d.id))
          if (lDish?.id) {
            used.add(lDish.id)
            setWeekMeal(target.dayIdx, 'lunch', lDish.id, weekKey)
          }
          const dDish = rankedPool.find(d => !used.has(d.id) && matchesMealSlotHint(d, 'dinner')) || rankedPool.find(d => !used.has(d.id))
          if (dDish?.id) setWeekMeal(target.dayIdx, 'dinner', dDish.id, weekKey)
        } else {
          suggestDayMeals(target.dayIdx, weekKey)
        }
      } else {
        regenerateWeekPlan(weekKey)
      }
    }

    setCustomizeSubmitting(false)
    setCustomizeModal(null)
    if (target.mode === 'day') {
      toast(
        usedBackend
          ? `Đã gợi ý thực đơn thông minh cho ${WEEKDAYS[target.dayIdx]}`
          : `Đã gợi ý 3 bữa cho ${WEEKDAYS[target.dayIdx]}`
      )
    } else {
      toast(
        usedBackend
          ? `Đã tạo thực đơn tuần ${dates[0]} – ${dates[6]} theo khẩu vị gia đình`
          : `Đã gợi ý thực đơn tuần ${dates[0]} – ${dates[6]}`
      )
    }
  }

  async function handleRefreshSmartCombo() {
    setComboSeed(s => s + 1)
    if (!isAuthenticated) return
    setApiComboLoading(true)
    try {
      const combos = await recommendationsApi.recommendMealSets({
        person_count: mealProfile?.defaultServings || 4,
        profile_ids: familyProfileIds,
        exclude_combo_ids: apiCombo?.combo_id ? [apiCombo.combo_id] : undefined,
        limit: 3,
      })
      if (combos.length > 0) {
        const picked = combos[0]
        ;[picked.main_dish, picked.soup_dish, picked.side_dish].filter(Boolean).forEach(registerDishInCache)
        setApiCombo(picked)
      }
    } catch {
      setApiCombo(null)
    } finally {
      setApiComboLoading(false)
    }
  }

  async function handleConfirmSmartCombo() {
    if (!apiCombo || !apiCombo.main_dish?.id || !apiCombo.soup_dish?.id || !apiCombo.side_dish?.id) return
    setConfirmingCombo(true)
    try {
      await recommendationsApi.selectMealSet({
        combo_id: apiCombo.combo_id,
        main_dish_id: apiCombo.main_dish.id,
        soup_dish_id: apiCombo.soup_dish.id,
        side_dish_id: apiCombo.side_dish.id,
        person_count: mealProfile?.defaultServings || 4,
        auto_add_to_shopping_list: true,
        shopping_list_id: activeShoppingListId || null,
      })
      await reloadShoppingLists(activeShoppingListId || undefined)
      toast(`Đã chốt "${apiCombo.title}" vào nhật ký & thêm nguyên liệu thiếu vào Đi chợ`)
    } catch (err) {
      toast(err?.message || 'Không thể chốt mâm cơm lúc này')
    } finally {
      setConfirmingCombo(false)
    }
  }

  function handleClearDay(dayIdx) {
    clearDayMeals(dayIdx, weekKey)
    toast(`Đã xóa thực đơn ${WEEKDAYS[dayIdx]}`)
  }

  function handleRemoveMeal(dayIdx, mealKey) {
    removeWeekMeal(dayIdx, mealKey, weekKey)
    const label = MEAL_TYPES.find(m => m.key === mealKey)?.label || 'bữa ăn'
    toast(`Đã xóa món khỏi ${label} ${WEEKDAYS[dayIdx]}`)
  }

  function handleAddInspirationDish(item) {
    if (!item?.dish?.id) return
    setWeekMeal(activeDay, item.targetSlot, item.dish.id, weekKey)
    toast(
      `Đã đưa "${stripDishEmoji(item.dish.name)}" vào ${item.targetLabel} ${WEEKDAYS[activeDay]}`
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

  function openPicker(dayIdx, mealKey) {
    setPickerTarget({ dayIdx, mealKey })
    setPickerQuery('')
    setPickerFilter('slot')
  }

  function handlePickDish(dish) {
    if (!pickerTarget || !dish?.id) return
    setWeekMeal(pickerTarget.dayIdx, pickerTarget.mealKey, dish.id, weekKey)
    const slotLabel = MEAL_TYPES.find(m => m.key === pickerTarget.mealKey)?.label || 'bữa ăn'
    toast(`Đã chọn "${stripDishEmoji(dish.name)}" cho ${slotLabel} ${WEEKDAYS[pickerTarget.dayIdx]}`)
    setPickerTarget(null)
  }

  function handleQuickSwapFromModal() {
    if (!pickerTarget) return
    swapWeekMeal(pickerTarget.dayIdx, pickerTarget.mealKey, weekKey)
    const slotLabel = MEAL_TYPES.find(m => m.key === pickerTarget.mealKey)?.label || 'bữa ăn'
    toast(`Đã đổi nhanh món mới cho ${slotLabel} ${WEEKDAYS[pickerTarget.dayIdx]}`)
    setPickerTarget(null)
  }

  const pickerCandidates = useMemo(() => {
    if (!pickerTarget) return []
    const q = pickerQuery.trim().toLowerCase()
    return activePool
      .filter(dish => {
        const name = stripDishEmoji(dish.name || '').toLowerCase()
        const desc = String(dish.desc || '').toLowerCase()
        if (q && !name.includes(q) && !desc.includes(q)) return false
        if (pickerFilter === 'slot') return matchesMealSlotHint(dish, pickerTarget.mealKey)
        if (pickerFilter === 'quick') return (Number(dish.time) || 30) <= 30
        if (pickerFilter === 'safe') return getDishAllergyMatches(dish, members).length === 0
        return true
      })
      .slice(0, 30)
  }, [activePool, members, pickerFilter, pickerQuery, pickerTarget])

  const pickerCurrentId = pickerTarget ? resolvedPlan[pickerTarget.dayIdx]?.[pickerTarget.mealKey]?.id : null
  const pickerSlotLabel = pickerTarget
    ? MEAL_TYPES.find(m => m.key === pickerTarget.mealKey)?.label || ''
    : ''

  const leadDish = currentDayMeals[spotlightMeta.key]
  const leadAllergies = currentDayAllergies?.byMeal?.[spotlightMeta.key] || []

  return (
    <section id="page-plan" className="mp2-page">
      {/* SECTION 1 – INTRODUCTION (Full-Frame Photographic Editorial Intro + Motion) */}
      <header
        className="mp2-intro"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="dm-hero-parallax" style={parallaxStyle} aria-hidden="true">
          <img
            src={planHeroPhoto}
            alt="Bàn ăn gia đình Việt Nam ấm cúng kèm sổ lên thực đơn hàng tuần"
            className="mp2-intro-bg dm-hero-kenburns"
            loading="eager"
          />
        </div>
        <div className="mp2-intro-scrim" aria-hidden="true" />

        <div className="mp2-intro-copy">
          <span className="mp2-intro-eyebrow dm-stagger-1">KẾ HOẠCH BỮA CƠM GIA ĐÌNH</span>
          <h1 className="mp2-title dm-stagger-2">Lên thực đơn cho gia đình</h1>
          <p className="mp2-lead dm-stagger-3">
            Chủ động lên kế hoạch cho những bữa cơm ngon, đủ đầy và phù hợp với cả nhà.
          </p>

          <div className="mp2-status-line dm-stagger-4" aria-live="polite">
            <span className="mp2-save-state">
              <Check size={13} strokeWidth={2.4} aria-hidden="true" />
              {lastPlanSavedAt
                ? `Đã lưu thực đơn lúc ${lastPlanSavedAt}`
                : 'Thực đơn tự động lưu theo tuần'}
            </span>
            {familyAllergies.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="mp2-status-note">
                  Đang tránh: {familyAllergies.join(', ')}
                </span>
              </>
            )}
            {catalogLoading && (
              <>
                <span aria-hidden="true">·</span>
                <span className="mp2-status-note">Đang đồng bộ kho công thức…</span>
              </>
            )}
            {catalogError && !catalogLoading && (
              <>
                <span aria-hidden="true">·</span>
                <span className="mp2-offline-pill" role="status">
                  <span>Đang dùng kho món dự phòng</span>
                  <button type="button" onClick={reloadCatalog}>
                    Kết nối lại
                  </button>
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* SECTION 2 – WEEKLY MEAL PLANNER (Hybrid Strip + Asymmetric Meal Showcase) */}
      <section className="mp2-planner" aria-labelledby="mp2-planner-label">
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
              <span>{totalWeekMeals > 0 ? 'Gợi ý lại tuần' : 'Gợi ý thực đơn tuần'}</span>
            </button>

            {totalWeekMeals > 0 && (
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

        {/* 7 thẻ ngày tách rời (Pill/Card Tabs) */}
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
                aria-label={`${day}, ${dates[idx]}: ${stats.count}/3 bữa`}
                title={`${day} (${dates[idx]}) · ${stats.count}/3 bữa`}
                className={`mp2-daytab${isActive ? ' is-active' : ''}${isToday ? ' is-today' : ''}${stats.count === 0 ? ' is-empty' : ''}`}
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
                  {MEAL_TYPES.map(mt => {
                    const hasMeal = Boolean(dayMeals?.[mt.key])
                    return (
                      <span
                        key={mt.key}
                        className={`mp2-meal-dot${hasMeal ? ' is-filled' : ''}`}
                      />
                    )
                  })}
                </span>
              </button>
            )
          })}
        </div>

        {viewMode === 'day' ? (
          <div className="mp2-day-stage">
            <div className="mp2-day-stage-head">
              <div>
                <h2 className="mp2-day-heading">
                  {WEEKDAYS[activeDay]}, {dates[activeDay]}
                </h2>
                <p className="mp2-day-meta">
                  {currentDayStats.count > 0
                    ? `${currentDayStats.count}/3 bữa ăn · ${currentDayStats.time} phút chuẩn bị · ~${currentDayStats.cal} kcal`
                    : 'Chưa có món ăn nào cho ngày này'}
                </p>
              </div>

              {currentDayStats.count > 0 && (
                <div className="mp2-day-head-actions">
                  {currentDayStats.count < 3 && (
                    <button
                      type="button"
                      className="mp2-link-action"
                      onClick={() => handleSuggestDay(activeDay)}
                    >
                      Điền bữa trống
                    </button>
                  )}
                  <button
                    type="button"
                    className="mp2-link-muted"
                    onClick={() => handleClearDay(activeDay)}
                  >
                    Xóa ngày này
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

            {currentDayStats.count === 0 ? (
              <div className="mp2-empty-day">
                <div className="mp2-empty-copy">
                  <span className="mp2-eyebrow">NGÀY CHƯA CÓ THỰC ĐƠN</span>
                  <h3>Bắt đầu lên bữa cho {WEEKDAYS[activeDay]}</h3>
                  <p>
                    Bạn có thể tự chọn từng món yêu thích từ kho công thức hoặc để DailyMeal gợi ý nhanh 3 bữa cân bằng dinh dưỡng.
                  </p>
                </div>
                <div className="mp2-empty-actions">
                  <button
                    type="button"
                    className="mp2-btn-primary"
                    onClick={() => openPicker(activeDay, 'lunch')}
                  >
                    <Plus size={15} strokeWidth={2} />
                    <span>Thêm món đầu tiên</span>
                  </button>
                  <button
                    type="button"
                    className="mp2-btn-outline"
                    onClick={() => handleSuggestDay(activeDay)}
                  >
                    Gợi ý nhanh 3 bữa
                  </button>
                </div>
              </div>
            ) : (
              <div className="mp2-meals-grid">
                {/* Cột trái: Bữa trọng tâm */}
                {leadDish ? (
                  <article className="mp2-lead-meal">
                    <button
                      type="button"
                      className="mp2-lead-media"
                      onClick={() => onShowRecipe(leadDish.id)}
                      aria-label={`Xem công thức ${stripDishEmoji(leadDish.name)}`}
                    >
                      <img
                        src={sanitizeFoodImageUrl(leadDish.img, leadDish.id)}
                        alt={stripDishEmoji(leadDish.name)}
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                      />
                    </button>

                    <div className="mp2-lead-body">
                      <div className="mp2-slot-row">
                        <span className="mp2-slot-kicker">{spotlightMeta.label.toUpperCase()}</span>
                        {leadAllergies.length > 0 && (
                          <span className="mp2-warn-tag">Lưu ý {leadAllergies[0].allergy}</span>
                        )}
                      </div>

                      <h3 className="mp2-lead-title">
                        <button type="button" onClick={() => onShowRecipe(leadDish.id)}>
                          {stripDishEmoji(leadDish.name)}
                        </button>
                      </h3>
                      <p className="mp2-lead-desc">{leadDish.desc}</p>
                      <span className="mp2-specs">
                        {leadDish.category} · {leadDish.time} phút · {leadDish.cal}
                      </span>

                      <div className="mp2-meal-actions">
                        <button
                          type="button"
                          className="mp2-action-btn"
                          onClick={() => openPicker(activeDay, spotlightMeta.key)}
                        >
                          Đổi món
                        </button>
                        <button
                          type="button"
                          className="mp2-action-remove"
                          onClick={() => handleRemoveMeal(activeDay, spotlightMeta.key)}
                          aria-label={`Xóa món khỏi ${spotlightMeta.label}`}
                          title="Xóa khỏi bữa này"
                        >
                          <Trash2 size={15} strokeWidth={1.8} />
                        </button>
                        <button
                          type="button"
                          className="mp2-link-action mp2-push-right"
                          onClick={() => onShowRecipe(leadDish.id)}
                        >
                          <span>Xem công thức</span>
                          <ArrowRight size={13} strokeWidth={2} />
                        </button>
                      </div>
                    </div>
                  </article>
                ) : (
                  <div className="mp2-lead-empty">
                    <span className="mp2-slot-kicker">{spotlightMeta.label.toUpperCase()}</span>
                    <h3>Chưa có món cho {spotlightMeta.label.toLowerCase()}</h3>
                    <p>Thêm món ăn phù hợp từ kho công thức để hoàn thiện mâm cơm trong ngày.</p>
                    <button
                      type="button"
                      className="mp2-btn-outline"
                      onClick={() => openPicker(activeDay, spotlightMeta.key)}
                    >
                      <Plus size={14} strokeWidth={2} />
                      <span>Thêm món</span>
                    </button>
                  </div>
                )}

                {/* Cột phải: 2 bữa đồng hành */}
                <div className="mp2-side-slots">
                  {companionMetas.map(mt => {
                    const dish = currentDayMeals[mt.key]
                    const slotAllergies = currentDayAllergies?.byMeal?.[mt.key] || []

                    if (!dish) {
                      return (
                        <div key={mt.key} className="mp2-side-row is-empty">
                          <div>
                            <span className="mp2-slot-kicker">{mt.label.toUpperCase()}</span>
                            <p className="mp2-side-empty-text">Chưa chọn món cho bữa này</p>
                          </div>
                          <button
                            type="button"
                            className="mp2-btn-outline mp2-btn-sm"
                            onClick={() => openPicker(activeDay, mt.key)}
                          >
                            <Plus size={14} strokeWidth={2} />
                            <span>Thêm món</span>
                          </button>
                        </div>
                      )
                    }

                    const cleanName = stripDishEmoji(dish.name)
                    return (
                      <article key={mt.key} className="mp2-side-row">
                        <button
                          type="button"
                          className="mp2-side-thumb"
                          onClick={() => onShowRecipe(dish.id)}
                          aria-label={`Xem công thức ${cleanName}`}
                        >
                          <img
                            src={sanitizeFoodImageUrl(dish.img, dish.id)}
                            alt={cleanName}
                            onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                          />
                        </button>

                        <div className="mp2-side-body">
                          <div className="mp2-slot-row">
                            <span className="mp2-slot-kicker">{mt.label.toUpperCase()}</span>
                            {slotAllergies.length > 0 && (
                              <span className="mp2-warn-tag">{slotAllergies[0].allergy}</span>
                            )}
                          </div>
                          <h3 className="mp2-side-title">
                            <button type="button" onClick={() => onShowRecipe(dish.id)}>
                              {cleanName}
                            </button>
                          </h3>
                          <span className="mp2-specs">
                            {dish.category} · {dish.time} phút · {dish.cal}
                          </span>
                          <div className="mp2-meal-actions">
                            <button
                              type="button"
                              className="mp2-action-btn"
                              onClick={() => openPicker(activeDay, mt.key)}
                            >
                              Đổi món
                            </button>
                            <button
                              type="button"
                              className="mp2-action-remove"
                              onClick={() => handleRemoveMeal(activeDay, mt.key)}
                              aria-label={`Xóa ${cleanName}`}
                              title="Xóa khỏi bữa này"
                            >
                              <Trash2 size={14} strokeWidth={1.8} />
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Chế độ Tổng quan tuần */
          <div className="mp2-week-agenda">
            {WEEKDAYS.map((day, idx) => {
              const dayMeals = resolvedPlan[idx]
              const stats = getDayStats(dayMeals)
              const isToday = weekOffset === 0 && idx === todayIdx
              const isSelected = idx === activeDay
              return (
                <div
                  key={day}
                  className={`mp2-agenda-row${isSelected ? ' is-selected' : ''}`}
                >
                  <button
                    type="button"
                    className="mp2-agenda-day"
                    onClick={() => {
                      setActiveDay(idx)
                      setViewMode('day')
                    }}
                  >
                    <strong>
                      {day} {isToday && <em>· Hôm nay</em>}
                    </strong>
                    <span>{dates[idx]}</span>
                    <small>
                      {stats.count > 0 ? `${stats.count}/3 bữa · ${stats.time}p` : 'Chưa có thực đơn'}
                    </small>
                  </button>

                  <div className="mp2-agenda-meals">
                    {MEAL_TYPES.map(mt => {
                      const dish = dayMeals[mt.key]
                      if (!dish) {
                        return (
                          <button
                            key={mt.key}
                            type="button"
                            className="mp2-agenda-empty"
                            onClick={() => openPicker(idx, mt.key)}
                          >
                            <span className="mp2-agenda-slot-tag">{mt.short}</span>
                            <span className="mp2-agenda-add">+ Thêm món</span>
                          </button>
                        )
                      }
                      const cleanName = stripDishEmoji(dish.name)
                      return (
                        <div key={mt.key} className="mp2-agenda-slot">
                          <button
                            type="button"
                            className="mp2-agenda-dish"
                            onClick={() => onShowRecipe(dish.id)}
                          >
                            <img
                              src={sanitizeFoodImageUrl(dish.img, dish.id)}
                              alt={cleanName}
                              onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                            />
                            <div className="mp2-agenda-copy">
                              <span className="mp2-agenda-slot-tag">{mt.short}</span>
                              <strong>{cleanName}</strong>
                            </div>
                          </button>
                          <div className="mp2-agenda-ops">
                            <button type="button" onClick={() => openPicker(idx, mt.key)}>
                              Đổi
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveMeal(idx, mt.key)}
                              aria-label={`Xóa ${cleanName}`}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* SECTION 3 – MEAL INSPIRATION ("Gợi ý cho bữa cơm tiếp theo") */}
      <section className="mp2-inspiration" aria-labelledby="mp2-inspo-heading">
        <div className="mp2-sec-head">
          <div>
            <span className="mp2-eyebrow">MÂM CƠM CÂN BẰNG GỢI Ý</span>
            <h2 id="mp2-inspo-heading" className="mp2-sec-title">
              Gợi ý cho bữa cơm tiếp theo
            </h2>
          </div>

          <div className="mp2-sec-actions">
            <button
              type="button"
              className="mp2-action-btn"
              onClick={handleRefreshSmartCombo}
              disabled={apiComboLoading}
            >
              <RefreshCw size={13} strokeWidth={2} />
              <span>{apiComboLoading ? 'Đang tìm…' : 'Đổi tổ hợp khác'}</span>
            </button>
            {apiCombo && isAuthenticated && (
              <button
                type="button"
                className="mp2-btn-confirm-combo"
                onClick={handleConfirmSmartCombo}
                disabled={confirmingCombo}
              >
                <Check size={13} strokeWidth={2.2} />
                <span>{confirmingCombo ? 'Đang chốt…' : 'Chốt mâm & đi chợ'}</span>
              </button>
            )}
            {onNavigate && (
              <button
                type="button"
                className="mp2-link-action"
                onClick={() => onNavigate('recipes')}
              >
                <span>Khám phá kho món</span>
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            )}
          </div>
        </div>

        {apiCombo && (
          <div className="mp2-combo-meta-bar">
            {apiCombo.tag && (
              <span
                className="mp2-combo-tag"
                style={{ '--combo-tag-color': apiCombo.tag_color || '#1b5e3a' }}
              >
                {apiCombo.tag}
              </span>
            )}
            <span className="mp2-combo-stat">
              <strong>{apiCombo.title}</strong>
            </span>
            {apiCombo.total_cook_time_minutes > 0 && (
              <span className="mp2-combo-stat">
                Tổng nấu <strong>{apiCombo.total_cook_time_minutes} phút</strong>
              </span>
            )}
            {apiCombo.nutrition_coverage?.calorie_pct !== undefined && (
              <span className="mp2-combo-stat">
                Đáp ứng <strong>{Math.round(apiCombo.nutrition_coverage.calorie_pct)}%</strong> nhu cầu năng lượng
              </span>
            )}
          </div>
        )}

        {catalogLoading && activePool.length === 0 ? (
          <div className="mp2-inspo-skeleton" aria-busy="true">
            Đang tải gợi ý món ăn từ kho công thức…
          </div>
        ) : (
          <div className="mp2-inspo-grid">
            {inspirationCombo[0] && (() => {
              const mainItem = inspirationCombo[0]
              const cleanName = stripDishEmoji(mainItem.dish.name)
              return (
                <article className="mp2-inspo-lead">
                  <button
                    type="button"
                    className="mp2-inspo-lead-media"
                    onClick={() => onShowRecipe(mainItem.dish.id)}
                    aria-label={`Xem công thức ${cleanName}`}
                  >
                    <img
                      src={sanitizeFoodImageUrl(mainItem.dish.img, mainItem.dish.id)}
                      alt={cleanName}
                      loading="lazy"
                      onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                    />
                  </button>
                  <div className="mp2-inspo-lead-copy">
                    <span className="mp2-slot-kicker">{mainItem.role.toUpperCase()}</span>
                    <h3>
                      <button type="button" onClick={() => onShowRecipe(mainItem.dish.id)}>
                        {cleanName}
                      </button>
                    </h3>
                    <p>{mainItem.dish.desc}</p>
                    <span className="mp2-specs">
                      {mainItem.dish.time} phút · {mainItem.dish.cal}
                    </span>
                    <div className="mp2-meal-actions">
                      <button
                        type="button"
                        className="mp2-btn-outline mp2-btn-sm"
                        onClick={() => handleAddInspirationDish(mainItem)}
                      >
                        <Plus size={14} strokeWidth={2} />
                        <span>Đưa vào {mainItem.targetLabel} {SHORT_DAYS[activeDay]}</span>
                      </button>
                      <button
                        type="button"
                        className="mp2-link-action mp2-push-right"
                        onClick={() => onShowRecipe(mainItem.dish.id)}
                      >
                        <span>Xem công thức</span>
                        <ArrowRight size={13} strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })()}

            <div className="mp2-inspo-sides">
              {inspirationCombo.slice(1).map((item, idx) => {
                const cleanName = stripDishEmoji(item.dish.name)
                return (
                  <article key={`${item.dish.id}-${idx}`} className="mp2-inspo-side">
                    <button
                      type="button"
                      className="mp2-inspo-side-thumb"
                      onClick={() => onShowRecipe(item.dish.id)}
                      aria-label={`Xem công thức ${cleanName}`}
                    >
                      <img
                        src={sanitizeFoodImageUrl(item.dish.img, item.dish.id)}
                        alt={cleanName}
                        loading="lazy"
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                      />
                    </button>
                    <div className="mp2-inspo-side-copy">
                      <span className="mp2-slot-kicker">{item.role.toUpperCase()}</span>
                      <h3>
                        <button type="button" onClick={() => onShowRecipe(item.dish.id)}>
                          {cleanName}
                        </button>
                      </h3>
                      <span className="mp2-specs">
                        {item.dish.time} phút · {item.dish.cal}
                      </span>
                      <div className="mp2-meal-actions">
                        <button
                          type="button"
                          className="mp2-action-btn"
                          onClick={() => handleAddInspirationDish(item)}
                        >
                          + {item.targetLabel} {SHORT_DAYS[activeDay]}
                        </button>
                        <button
                          type="button"
                          className="mp2-link-action"
                          onClick={() => onShowRecipe(item.dish.id)}
                        >
                          Công thức
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 4 – KITCHEN PREPARATION ("Chuẩn bị cho căn bếp") */}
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

            {prepIngredients.length > 12 && (
              <p className="mp2-ing-more">
                Và {prepIngredients.length - 12} nguyên liệu khác trong thực đơn đã chọn.
              </p>
            )}

            <div className="mp2-kitchen-actions">
              <button
                type="button"
                className="mp2-btn-primary"
                disabled={prepIngredients.length === 0 || prepBreakdown.toBuy.length === 0}
                onClick={handlePushMissingToShopping}
              >
                {prepBreakdown.toBuy.length > 0
                  ? `Đẩy ${prepBreakdown.toBuy.length} món cần mua sang Đi chợ`
                  : prepIngredients.length === 0
                    ? 'Chưa có nguyên liệu'
                    : 'Đã đủ trong tủ lạnh'}
              </button>
              {onNavigate && (
                <button
                  type="button"
                  className="mp2-link-action"
                  onClick={() => onNavigate('shopping')}
                >
                  <span>Mở Đi chợ &amp; Tủ lạnh</span>
                  <ArrowRight size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* MODAL CHỌN / ĐỔI MÓN */}
      {pickerTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Chọn món cho ${pickerSlotLabel}`}
          onClick={() => setPickerTarget(null)}
        >
          <div className="modal plan-picker-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3>Chọn món cho {pickerSlotLabel}</h3>
                <p>
                  {WEEKDAYS[pickerTarget.dayIdx]}, {dates[pickerTarget.dayIdx]} · Chọn trực tiếp từ kho công thức
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Đóng"
                onClick={() => setPickerTarget(null)}
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>

            <div className="plan-picker-toolbar">
              <div className="plan-picker-search">
                <Search size={16} strokeWidth={2} />
                <input
                  type="text"
                  autoFocus
                  value={pickerQuery}
                  onChange={e => setPickerQuery(e.target.value)}
                  placeholder="Tìm theo tên món hoặc nguyên liệu..."
                />
                {pickerQuery && (
                  <button
                    type="button"
                    className="mp2-clear-input"
                    aria-label="Xóa từ khóa"
                    onClick={() => setPickerQuery('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="mp2-picker-bar">
                <div className="plan-picker-tabs">
                  {[
                    { id: 'slot', label: `Gợi ý ${pickerSlotLabel}` },
                    { id: 'all', label: 'Tất cả món' },
                    { id: 'quick', label: 'Nhanh ≤ 30p' },
                    { id: 'safe', label: 'An toàn dị ứng' },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      className={pickerFilter === tab.id ? 'active' : ''}
                      onClick={() => setPickerFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="mp2-picker-random"
                  onClick={handleQuickSwapFromModal}
                >
                  <RefreshCw size={13} strokeWidth={2} />
                  <span>Chọn ngẫu nhiên</span>
                </button>
              </div>
            </div>

            <div className="plan-picker-list">
              {pickerCandidates.length > 0 ? (
                pickerCandidates.map(dish => {
                  const isCurrent = dish.id === pickerCurrentId
                  const allergyHits = getDishAllergyMatches(dish, members)
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      className={`plan-picker-item${isCurrent ? ' is-selected' : ''}`}
                      onClick={() => handlePickDish(dish)}
                    >
                      <img
                        src={sanitizeFoodImageUrl(dish.img, dish.id)}
                        alt={stripDishEmoji(dish.name)}
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                      />
                      <div className="plan-picker-info">
                        <strong>{stripDishEmoji(dish.name)}</strong>
                        <small>
                          {dish.category} · {dish.time} phút · {dish.cal}
                        </small>
                        {allergyHits.length > 0 ? (
                          <span className="picker-warn-tag">
                            Lưu ý: {allergyHits.map(h => `${h.memberName} kiêng ${h.allergy}`).join(', ')}
                          </span>
                        ) : (
                          <span className="picker-safe-tag">Phù hợp gia đình</span>
                        )}
                      </div>
                      {isCurrent && <Check size={17} strokeWidth={2.3} className="mp2-picked-ico" />}
                    </button>
                  )
                })
              ) : (
                <p className="mp2-empty-picker">
                  Không tìm thấy món phù hợp. Thử chuyển sang tab “Tất cả món”.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      <MealCustomizeModal
        open={Boolean(customizeModal)}
        mode={customizeModal?.mode || 'day'}
        dayLabel={customizeModal ? WEEKDAYS[customizeModal.dayIdx] : WEEKDAYS[activeDay]}
        defaultPersonCount={mealProfile?.defaultServings || Math.max(1, members.length) || 4}
        defaultAvoidIngredients={familyAllergies}
        submitting={customizeSubmitting}
        onClose={() => {
          if (!customizeSubmitting) setCustomizeModal(null)
        }}
        onSubmit={handleCustomizeSubmit}
      />
    </section>
  )
}
