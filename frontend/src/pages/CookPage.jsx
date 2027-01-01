/**
 * @file pages/CookPage.jsx
 * @description Trang Vào bếp ("The Cooking Studio – Không gian nấu ăn thông minh"):
 * Kết nối trực tiếp `GET /api/v1/recipes/{id}`, Thực đơn hôm nay (`weekPlan`), Tủ lạnh (`fridgeItems`)
 * và Sổ đi chợ (`ingredients`, `checked`):
 *   1. Chuẩn bị trước khi nấu (Today's Cooking + Checklist nguyên liệu thủ công, mặc định chưa chọn).
 *   2. Focus Cooking Mode từng bước một (ảnh bước từ Backend, tiến độ, đồng hồ Timer độc lập, cỡ chữ lớn & sticky mobile bar).
 *   3. Hoàn thành món ăn ("Món ngon đã sẵn sàng!").
 *   4. Công cụ phụ: Cứu món lỡ tay & Bảng quy đổi đơn vị.
 */
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  ListChecks,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShoppingBasket,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { dishes as fallbackDishes } from '@/data/dishes'
import { recipesApi } from '@/services'
import { stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { getDishAllergyMatches } from '@/utils/allergies'
import { getLocalDateStr } from '@/utils/date'
import { getSlotDishIds } from '@/utils/mealPlan'
import { fetchTodayNutritionMap } from '@/utils/recipeNutrition'
import { buildScaledIngredientEntries, clampServings, getScaledRawIngredients } from '@/utils/servings'
import { getScopedStorageKey, getUserScopeId } from '@/utils/userStorage'
import dishFallback from '@/assets/dish-fallback.svg'

const COOK_EXTRA_DISHES_STORAGE_KEY = 'dm_cook_extra_dishes_v1'
const SYNTHETIC_FALLBACK_STEP =
  'Sơ chế sạch nguyên liệu, chế biến chín tới và nêm nếm vừa khẩu vị gia đình.'

const MEAL_SLOT_LABELS = [
  { key: 'breakfast', label: 'Bữa sáng' },
  { key: 'lunch', label: 'Bữa trưa' },
  { key: 'dinner', label: 'Bữa tối' },
]

const RESCUE_TIPS = [
  {
    id: 'salty',
    title: 'Món kho / canh bị quá mặn',
    badge: 'Xử lý vị mặn',
    causes: 'Lỡ tay trút nhiều nước mắm, kho cạn nước quá nhanh.',
    solutions: [
      'Thả 2–3 lát khoai tây sống gọt vỏ vào đun 5 phút (khoai tây hút bớt muối cực nhanh).',
      'Thêm một ít nước sôi hoặc nước dừa tươi ấm để làm loãng.',
      'Nêm một chút đường hoặc vài giọt giấm gạo để trung hòa độ chát mặn.',
    ],
  },
  {
    id: 'spicy',
    title: 'Món ăn bị quá cay',
    badge: 'Giảm cay cấp tốc',
    causes: 'Ớt hiểm hoặc tiêu xay nêm quá tay.',
    solutions: [
      'Cho thêm 1–2 thìa sữa tươi không đường, nước cốt dừa hoặc sữa đặc (chất béo làm tan capsaicin của ớt).',
      'Thêm chút đường cát hoặc mật ong để làm dịu vị cay nóng ở đầu lưỡi.',
      'Tăng thêm lượng rau củ (cà rốt, khoai tây) để phân tán độ cay trong đĩa.',
    ],
  },
  {
    id: 'bland',
    title: 'Canh bị nhạt nhẽo, loãng vị',
    badge: 'Tăng vị đậm đà',
    causes: 'Nước canh nhiều nhưng ít đạm hoặc ninh chưa đủ độ.',
    solutions: [
      'Phi thơm chút hành tím băm với chút dầu ăn, xào săn 50g thịt băm hoặc tôm khô rồi trút vào nồi.',
      'Nêm 1 thìa nước mắm ngon nguyên chất ngay trước khi tắt bếp để dậy mùi thơm.',
      'Thêm vài lát gừng đập dập hoặc nấm hương ngâm nở để tạo chiều sâu cho nước dùng.',
    ],
  },
  {
    id: 'burnt',
    title: 'Cháy khét đáy nồi',
    badge: 'Cứu món cháy',
    causes: 'Lửa quá to khi rim hoặc quên không đảo đáy.',
    solutions: [
      'TẮT BẾP NGAY LẬP TỨC. Tuyệt đối không dùng đũa cạo đáy nồi.',
      'Múc nhẹ nhàng phần thức ăn bên trên sang một nồi sạch khác.',
      'Cắt bỏ những miếng bị xém đen, phi thơm hành tỏi mới rồi đổ chút nước sốt ấm vào rim lại nhỏ lửa.',
    ],
  },
  {
    id: 'sour',
    title: 'Canh chua bị gắt họng',
    badge: 'Cân bằng độ chua',
    causes: 'Nhiều me, dứa chua hoặc giấm bỗng quá nồng.',
    solutions: [
      'Thêm 1 thìa cà phê đường phèn hoặc đường cát để dịu bớt độ gắt của axit.',
      'Nêm thêm một chút muối hạt (muối làm vị chua trở nên đượm và thanh mát hơn).',
      'Thêm vài lát đậu phụ non hoặc chan thêm chút nước luộc gà/thịt ấm.',
    ],
  },
  {
    id: 'tough',
    title: 'Thịt bò / thịt lợn bị khô, dai',
    badge: 'Làm mềm thịt',
    causes: 'Thái dọc thớ hoặc xào quá lâu trên lửa nhỏ.',
    solutions: [
      'Thái mỏng lại theo ngang thớ thịt.',
      'Ướp nhanh với 1 thìa dầu ăn, chút lòng trắng trứng hoặc vài lát dứa thái mỏng trong 5–7 phút.',
      'Nếu là món kho: Thêm nước sôi xâm xấp mặt thịt, đậy vung kho lửa nhỏ thêm 15 phút.',
    ],
  },
]

const UNIT_CONVERSIONS = [
  { name: '1 Thìa canh (muỗng canh)', value: '~15 ml', note: 'Khoảng 1 thìa ăn phở' },
  { name: '1 Thìa cà phê', value: '~5 ml', note: 'Thìa nhỏ khuấy cà phê' },
  { name: '1 Bát ăn cơm', value: '~250 ml', note: 'Bát sứ tiêu chuẩn' },
  { name: '1 Lạng thịt / cá', value: '100 gram', note: 'Đơn vị mua quen thuộc ở chợ' },
  { name: '1 Mớ / Bó rau', value: '~300 – 400g', note: 'Đủ cho gia đình 3–4 người' },
  { name: '1 Nhúm gia vị', value: '~1 – 2 gram', note: 'Kẹp giữa 2 đầu ngón tay' },
]

/**
 * Đọc danh sách món nấu thêm ngoài thực đơn đã lưu theo đúng phạm vi `userScope`.
 *
 * @param {string} userScope - Định danh phạm vi người dùng.
 * @returns {Array<object>}
 */
function loadExtraCookDishes(userScope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(COOK_EXTRA_DISHES_STORAGE_KEY, userScope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter(d => d && d.id && d.name)
      }
    }
  } catch {
    // Bỏ qua lỗi đọc storage
  }
  return []
}

/**
 * Lưu danh sách món nấu thêm theo đúng phạm vi `userScope` để tránh rò rỉ giữa các tài khoản.
 *
 * @param {Array<object>} list - Danh sách món nấu thêm.
 * @param {string} userScope - Định danh phạm vi người dùng.
 */
function saveExtraCookDishes(list, userScope) {
  try {
    localStorage.setItem(getScopedStorageKey(COOK_EXTRA_DISHES_STORAGE_KEY, userScope), JSON.stringify(list))
  } catch {
    // Bỏ qua lỗi ghi storage
  }
}

function normalizeIngName(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/^[\d.,/]+\s*\S*\s+/, '')
    .trim()
}

function buildPrepIngredients(dish, fridgeItems, groceryIngredients, groceryChecked, targetServings) {
  if (!dish) return []
  const scaledEntries = buildScaledIngredientEntries(dish, targetServings)

  const lowerFridge = (fridgeItems || []).map(f => String(f || '').toLowerCase().trim()).filter(Boolean)
  const groceryLower = (groceryIngredients || []).map((item, idx) => ({
    name: String(item?.[0] || '').toLowerCase().trim(),
    isBought: groceryChecked?.has(idx),
  }))

  return scaledEntries.map(entry => {
    const { idx, name, qtyLabel, displayText } = entry

    const norm = (name || normalizeIngName(displayText)).toLowerCase()
    const inFridge =
      norm.length >= 2 &&
      lowerFridge.some(f => f === norm || (f.length >= 3 && (norm.includes(f) || f.includes(norm))))

    const groceryHit =
      norm.length >= 2
        ? groceryLower.find(g => g.name === norm || (g.name.length >= 3 && (norm.includes(g.name) || g.name.includes(norm))))
        : null

    let stockStatus = null
    if (inFridge) {
      stockStatus = { kind: 'fridge', label: 'Sẵn trong tủ lạnh' }
    } else if (groceryHit) {
      stockStatus = groceryHit.isBought
        ? { kind: 'bought', label: 'Đã mua ở Đi chợ' }
        : { kind: 'to-buy', label: 'Cần mua ở Đi chợ' }
    }

    return {
      idx,
      name: name || displayText,
      qtyLabel,
      displayText,
      stockStatus,
    }
  })
}

function extractRealSteps(dish) {
  if (!dish) return []
  if (Array.isArray(dish.rawSteps) && dish.rawSteps.length > 0) {
    return [...dish.rawSteps]
      .sort((a, b) => (Number(a?.step_number) || 0) - (Number(b?.step_number) || 0))
      .map((s, i) => ({
        stepNumber: Number(s?.step_number) || i + 1,
        text: String(s?.instruction_text || '')
          .replace(/^Bước\s*\d+\s*[:.-]?\s*/i, '')
          .trim(),
        imageUrl: s?.image_url || null,
      }))
      .filter(s => s.text)
  }

  const rawInstructions = String(dish.instructions || '').trim()
  if (rawInstructions && rawInstructions !== SYNTHETIC_FALLBACK_STEP) {
    const lines = rawInstructions
      .split(/\r?\n+/)
      .map(l => l.replace(/^Bước\s*\d+\s*[:.-]?\s*/i, '').trim())
      .filter(Boolean)
    if (lines.length > 0) {
      return lines.map((text, i) => ({ stepNumber: i + 1, text, imageUrl: null }))
    }
  }

  const fallbackSteps = Array.isArray(dish.steps)
    ? dish.steps.filter(s => s && s !== SYNTHETIC_FALLBACK_STEP)
    : []
  return fallbackSteps.map((text, i) => ({
    stepNumber: i + 1,
    text: String(text).replace(/^Bước\s*\d+\s*[:.-]?\s*/i, '').trim(),
    imageUrl: null,
  }))
}

export default function CookPage({
  activeRecipeId,
  cookSource = 'plan',
  cookDateKey = null,
  cookTriggerKey = 0,
  onShowRecipe,
  onNavigate,
}) {
  const toast = useToast()
  const { user } = useAuth()
  const userScope = getUserScopeId(user)
  const {
    catalogDishes,
    dishCache,
    registerDishInCache,
    savedDishes,
    weekPlan,
    getDayServings,
    fridgeItems,
    ingredients,
    checked,
    addBulkIngredients,
    members,
  } = useApp()

  // Hỗ trợ công cụ phụ (Cứu món & Mẹo bếp) ngoài luồng Studio chính
  const [studioUtility, setStudioUtility] = useState('studio') // 'studio' | 'rescue'

  // Món thêm ngoài thực đơn để nấu hôm nay (cô lập theo từng tài khoản trong localStorage)
  const [extraCookDishes, setExtraCookDishes] = useState(() => loadExtraCookDishes(userScope))
  // Khử trùng ghi nhận lịch sử nấu ăn nếu người dùng quay lại bước cuối trong cùng phiên nấu
  const recordedCookDishRef = useRef(null)

  // Món ăn hôm nay từ Thực đơn tuần (Meal Planner)
  const [todayIndex] = useState(() => (new Date().getDay() + 6) % 7)
  const todayPlannedDishes = useMemo(() => {
    const day = Array.isArray(weekPlan) ? weekPlan[todayIndex] : null
    if (!day) return []
    const seen = new Set()
    const list = []
    MEAL_SLOT_LABELS.forEach(slot => {
      getSlotDishIds(day[slot.key]).forEach(id => {
        const dish =
          dishCache[id] || catalogDishes.find(d => d.id === id) || fallbackDishes.find(d => d.id === id) || null
        if (dish && !seen.has(dish.id)) {
          seen.add(dish.id)
          list.push({ ...dish, mealSlotLabel: slot.label })
        }
      })
    })
    return list
  }, [weekPlan, todayIndex, dishCache, catalogDishes])

  const todayAndExtraDishes = useMemo(() => {
    const map = new Map()
    todayPlannedDishes.forEach(d => {
      if (d?.id) map.set(d.id, { ...d, isPlanned: true, isExtra: false })
    })
    extraCookDishes.forEach(d => {
      if (!d?.id || map.has(d.id)) return
      const hydrated = dishCache[d.id] || catalogDishes.find(c => c.id === d.id) || d
      map.set(d.id, { ...hydrated, isPlanned: false, isExtra: true })
    })
    return Array.from(map.values())
  }, [todayPlannedDishes, extraCookDishes, dishCache, catalogDishes])

  const defaultDishId =
    activeRecipeId ||
    todayAndExtraDishes[0]?.id ||
    savedDishes[0]?.id ||
    catalogDishes[0]?.id ||
    fallbackDishes[0]?.id ||
    null

  const [prevNavSignature, setPrevNavSignature] = useState(
    () => `${activeRecipeId || ''}|${cookSource}|${cookDateKey || ''}|${cookTriggerKey}`
  )
  const [selectedDishId, setSelectedDishId] = useState(defaultDishId)
  // Chế độ khẩu phần 1 chiều (Thực đơn -> Vào bếp):
  // - Mở từ "Khám phá món ăn" -> mặc định 1 người.
  // - Mở từ "Vào bếp / Thực đơn" -> nhận đúng số người đang đặt ở Thực đơn.
  // - Mọi thao tác bấm (- / +) tại Vào bếp chỉ lưu cục bộ trong `localCookServingsOverride`, KHÔNG ghi ngược về Thực đơn.
  const [isExploreServingsMode, setIsExploreServingsMode] = useState(cookSource === 'explore')
  const [localCookServingsOverride, setLocalCookServingsOverride] = useState(null)
  const [planServingsDateKey, setPlanServingsDateKey] = useState(() => cookDateKey || getLocalDateStr())
  const [fetchedDish, setFetchedDish] = useState(null)
  const [settledDishId, setSettledDishId] = useState(null)
  const [realKcalMap, setRealKcalMap] = useState({})
  const loadingDetail = Boolean(
    selectedDishId &&
      settledDishId !== selectedDishId &&
      !(dishCache[selectedDishId]?.rawSteps?.length > 0)
  )

  // Chế độ trong Cooking Studio: luôn bắt đầu mới từ đầu ('prep', bước 0, chưa tích nguyên liệu/bước)
  const [studioMode, setStudioMode] = useState('prep')
  const [currentStepIdx, setCurrentStepIdx] = useState(0)
  const [doneSteps, setDoneSteps] = useState({})
  const [prepChecked, setPrepChecked] = useState({})

  // Tiện ích giao diện trong lúc nấu
  const [showStepsDrawer, setShowStepsDrawer] = useState(false)
  const [brokenStepImgs, setBrokenStepImgs] = useState({})

  const selectedDish = useMemo(() => {
    if (!selectedDishId) return null
    return (
      (fetchedDish?.id === selectedDishId ? fetchedDish : null) ||
      dishCache[selectedDishId] ||
      catalogDishes.find(d => d.id === selectedDishId) ||
      extraCookDishes.find(d => d.id === selectedDishId) ||
      fallbackDishes.find(d => d.id === selectedDishId) ||
      null
    )
  }, [selectedDishId, fetchedDish, dishCache, catalogDishes, extraCookDishes])

  // Bộ đếm thời gian hoạt động độc lập (không bị reset khi pause/resume)
  const [timerSeconds, setTimerSeconds] = useState(() => (selectedDish?.time || 20) * 60)
  const [isTimerRunning, setIsTimerRunning] = useState(false)
  const timerTouchedDishIdRef = useRef(null)
  const timerRef = useRef(null)

  // Đồng bộ khi chuyển trang/món từ bên ngoài (Khám phá món ăn vs Thực đơn vs bấm trực tiếp tab Vào bếp)
  const currentNavSignature = `${activeRecipeId || ''}|${cookSource}|${cookDateKey || ''}|${cookTriggerKey}`
  if (currentNavSignature !== prevNavSignature) {
    setPrevNavSignature(currentNavSignature)
    const nextDishId = activeRecipeId || defaultDishId
    if (nextDishId) setSelectedDishId(nextDishId)
    setIsExploreServingsMode(cookSource === 'explore')
    setLocalCookServingsOverride(null)
    if (cookSource !== 'explore') {
      // Mở từ Thực đơn hoặc bấm trực tiếp tab Vào bếp -> lấy theo số người đang đặt ở Thực đơn
      setPlanServingsDateKey(cookDateKey || getLocalDateStr())
    }
    setStudioUtility('studio')
    setStudioMode('prep')
    setCurrentStepIdx(0)
    setDoneSteps({})
    setPrepChecked({})
    setBrokenStepImgs({})
    setShowStepsDrawer(false)
    setIsTimerRunning(false)
    const cached = nextDishId ? dishCache[nextDishId] : null
    if (cached) setTimerSeconds((cached.time || 20) * 60)
  }

  // Nạp chi tiết công thức từ `GET /api/v1/recipes/{id}` (tách khỏi `isTimerRunning` để không re-fetch)
  useEffect(() => {
    if (!selectedDishId) return
    let active = true
    recipesApi
      .get(selectedDishId)
      .then(detail => {
        if (!active || !detail) return
        setFetchedDish(detail)
        registerDishInCache(detail)
        if (timerTouchedDishIdRef.current !== selectedDishId) {
          setTimerSeconds((detail.time || 20) * 60)
        }
      })
      .catch(() => {
        // Giữ dữ liệu hiện có trong cache nếu mạng gián đoạn
      })
      .finally(() => {
        if (active) setSettledDishId(selectedDishId)
      })
    return () => {
      active = false
    }
  }, [selectedDishId, registerDishInCache])

  // Nạp năng lượng kcal thực từ bảng nguyên liệu PostgreSQL cho món đang chọn (có cache, đồng bộ Trang chủ)
  useEffect(() => {
    if (!selectedDish?.id) return undefined
    let active = true
    fetchTodayNutritionMap([selectedDish], registerDishInCache)
      .then(map => {
        if (!active || !map) return
        const info = map[selectedDish.id]
        if (info?.kcal > 0) {
          setRealKcalMap(prev =>
            prev[selectedDish.id] === info.kcal ? prev : { ...prev, [selectedDish.id]: info.kcal }
          )
        }
      })
      .catch(() => {
        // Dùng fallback `selectedDish.cal` nếu mạng gián đoạn
      })
    return () => {
      active = false
    }
  }, [selectedDish, registerDishInCache])

  // Giới hạn chiều cao khung Chuẩn bị nấu đúng bằng 1 màn hình dưới Topbar:
  // kéo qua thanh chọn món là chạm đáy trang (như hình mẫu), chỉ cột Nguyên liệu & Các bước bên phải cuộn độc lập
  const isPrepViewportLocked = Boolean(studioUtility === 'studio' && studioMode === 'prep' && selectedDish)
  useEffect(() => {
    if (!isPrepViewportLocked) return undefined
    const body = document.body
    body.classList.add('dm-cook-prep-view')
    return () => {
      body.classList.remove('dm-cook-prep-view')
    }
  }, [isPrepViewportLocked])

  // Bộ đếm Timer chạy từng giây
  useEffect(() => {
    if (!isTimerRunning) {
      clearInterval(timerRef.current)
      return undefined
    }
    timerRef.current = setInterval(() => {
      setTimerSeconds(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current)
          setIsTimerRunning(false)
          toast(`Hết giờ hẹn nấu món "${stripDishEmoji(selectedDish?.name || '')}" rồi!`)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timerRef.current)
  }, [isTimerRunning, selectedDish?.name, toast])

  // Đồng bộ danh sách món thêm ngoài thực đơn vào localStorage theo đúng tài khoản hiện hành
  useEffect(() => {
    saveExtraCookDishes(extraCookDishes, userScope)
  }, [extraCookDishes, userScope])

  const stripDishes = useMemo(
    () =>
      todayAndExtraDishes.map(d => ({
        ...d,
        quickBadge: d.isPlanned ? 'Hôm nay' : 'Đã thêm',
      })),
    [todayAndExtraDishes]
  )

  // Số người ăn hiển thị theo luồng 1 chiều (Thực đơn -> Vào bếp):
  // - Mở từ "Khám phá món ăn" -> mặc định 1 người.
  // - Mở từ tab "Vào bếp" / "Lên thực đơn" -> lấy đúng số người đang cài ở Thực đơn.
  // - Chỉnh (- / +) trong Vào bếp chỉ áp dụng cục bộ cho món đang nấu, KHÔNG sửa số người bên Lên thực đơn.
  const [todayDateKey] = useState(() => getLocalDateStr())
  const effectivePlanDateKey = planServingsDateKey || todayDateKey
  const baseCookServings = isExploreServingsMode ? 1 : getDayServings(effectivePlanDateKey)
  const cookServings = localCookServingsOverride ?? baseCookServings

  /** Cập nhật số người ăn cục bộ tại trang Vào bếp (không ghi ngược về tab Lên thực đơn). */
  function handleChangeCookServings(nextCount) {
    setLocalCookServingsOverride(clampServings(nextCount, 1))
  }

  const prepIngredients = useMemo(
    () => buildPrepIngredients(selectedDish, fridgeItems, ingredients, checked, cookServings),
    [selectedDish, fridgeItems, ingredients, checked, cookServings]
  )

  const realSteps = useMemo(() => extractRealSteps(selectedDish), [selectedDish])
  const allergyAlerts = useMemo(
    () => (selectedDish ? getDishAllergyMatches(selectedDish, members) : []),
    [selectedDish, members]
  )

  // Chỉ đếm các nguyên liệu người dùng tự tích chọn (mặc định không tự chọn sẵn bất kỳ mục nào)
  const prepReadyCount = useMemo(
    () => prepIngredients.filter(it => Boolean(prepChecked[it.idx])).length,
    [prepIngredients, prepChecked]
  )

  const doneCount = useMemo(
    () => realSteps.filter((_, idx) => !!doneSteps[idx]).length,
    [realSteps, doneSteps]
  )

  const safeStepIdx = realSteps.length > 0 ? Math.min(currentStepIdx, realSteps.length - 1) : 0
  const activeStep = realSteps[safeStepIdx] || null
  const progressPct =
    realSteps.length > 0
      ? Math.round(((studioMode === 'done' ? realSteps.length : Math.max(doneCount, safeStepIdx + 1)) / realSteps.length) * 100)
      : 0

  /** Chọn một món để nấu — luôn đặt lại nguyên liệu, khẩu phần tạm và các bước thực hiện về ban đầu. */
  function handleSelectDish(dish) {
    if (!dish?.id) return
    setLocalCookServingsOverride(null)
    if (dish.isPlanned) {
      // Chọn món thuộc thanh Thực đơn hôm nay -> nhận đúng số người ăn đang cài ở Thực đơn hôm nay
      setIsExploreServingsMode(false)
      setPlanServingsDateKey(todayDateKey)
    }
    setStudioUtility('studio')
    setSelectedDishId(dish.id)
    setShowStepsDrawer(false)
    setBrokenStepImgs({})
    setIsTimerRunning(false)
    timerTouchedDishIdRef.current = null
    setTimerSeconds((dish.time || 20) * 60)
    setStudioMode('prep')
    setCurrentStepIdx(0)
    setDoneSteps({})
    setPrepChecked({})
    recordedCookDishRef.current = null

    if (onShowRecipe) onShowRecipe(dish.id)
  }

  function handleRemoveExtraDish(dishId) {
    const nextExtras = extraCookDishes.filter(d => d.id !== dishId)
    setExtraCookDishes(nextExtras)
    toast('Đã bỏ món khỏi danh sách cần nấu hôm nay')
    if (selectedDishId === dishId) {
      const nextDish =
        todayPlannedDishes[0] ||
        nextExtras[0] ||
        savedDishes.find(d => d.id !== dishId) ||
        catalogDishes.find(d => d.id !== dishId) ||
        null
      if (nextDish) {
        handleSelectDish(nextDish)
      } else {
        setSelectedDishId(null)
      }
    }
  }

  function handleTogglePrepItem(idx) {
    setPrepChecked(prev => ({ ...prev, [idx]: !prev[idx] }))
  }

  function handleStartCooking() {
    if (realSteps.length === 0) {
      toast('Công thức này chưa có các bước nấu chi tiết.')
      return
    }
    setStudioMode('cooking')
    setShowStepsDrawer(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /**
   * Đánh dấu hoàn thành bước nấu hiện tại và chuyển sang bước kế tiếp.
   * Không ghi lẻ từng món ngay trong ngày vào Lịch sử mâm cơm — toàn bộ các bữa có món
   * trong thực đơn hôm nay sẽ được tự động tổng hợp và lưu theo từng bữa Sáng / Trưa / Tối sau 00:00.
   */
  function handleCompleteAndNext() {
    const idx = safeStepIdx
    setDoneSteps(prev => ({ ...prev, [idx]: true }))
    if (idx >= realSteps.length - 1) {
      setIsTimerRunning(false)
      setStudioMode('done')
      window.scrollTo({ top: 0, behavior: 'smooth' })

      if (selectedDish?.id && recordedCookDishRef.current !== selectedDish.id) {
        recordedCookDishRef.current = selectedDish.id
        toast(
          `Hoàn thành "${stripDishEmoji(selectedDish.name)}"! Thực đơn hôm nay sẽ tự động lưu vào Lịch sử sau 00:00.`
        )
      }
    } else {
      setCurrentStepIdx(idx + 1)
    }
  }

  function handlePrevStep() {
    if (safeStepIdx > 0) setCurrentStepIdx(safeStepIdx - 1)
  }

  function handleRestartCooking() {
    setDoneSteps({})
    setPrepChecked({})
    setCurrentStepIdx(0)
    setStudioMode('prep')
    recordedCookDishRef.current = null
    timerTouchedDishIdRef.current = null
    setIsTimerRunning(false)
    setTimerSeconds((selectedDish?.time || 20) * 60)
  }

  function startPauseTimer() {
    timerTouchedDishIdRef.current = selectedDishId
    if (timerSeconds === 0) {
      setTimerSeconds((selectedDish?.time || 20) * 60)
    }
    setIsTimerRunning(prev => !prev)
  }

  function resetTimer() {
    timerTouchedDishIdRef.current = selectedDishId
    setIsTimerRunning(false)
    setTimerSeconds((selectedDish?.time || 20) * 60)
  }

  function adjustTimerMinutes(deltaMins) {
    timerTouchedDishIdRef.current = selectedDishId
    setTimerSeconds(prev => Math.max(0, prev + deltaMins * 60))
  }

  function handlePushMissingToShopping() {
    if (!selectedDish) return
    const scaledSource = getScaledRawIngredients(selectedDish, cookServings)
    const { addedCount, mergedCount, reducedFromFridge, skippedFromFridge } = addBulkIngredients(scaledSource)
    const parts = []
    if (addedCount > 0) parts.push(`thêm mới ${addedCount}`)
    if (mergedCount > 0) parts.push(`cộng dồn ${mergedCount}`)

    if (parts.length > 0) {
      const notes = []
      if (reducedFromFridge > 0) notes.push(`đã trừ lượng sẵn có của ${reducedFromFridge} món`)
      if (skippedFromFridge > 0) notes.push(`bỏ qua ${skippedFromFridge} món đã đủ trong tủ lạnh`)
      const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : ''
      toast(`Đã ${parts.join(' và ')} nguyên liệu (cho ${cookServings} người) vào Đi chợ${suffix}.`)
    } else if (skippedFromFridge > 0) {
      toast('Toàn bộ nguyên liệu của món này đã có đủ trong Tủ lạnh.')
    } else {
      toast('Nguyên liệu của món này đã được cập nhật trong Sổ Đi chợ.')
    }
  }

  const formatTimer = secs => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const hasResumeProgress = studioMode === 'prep' && Object.values(doneSteps).some(Boolean)

  // Chuỗi năng lượng hiển thị ngay bên phải Thời gian nấu (ưu tiên kcal thật tính từ PostgreSQL)
  const displayKcalLabel = useMemo(() => {
    if (!selectedDish) return ''
    const realVal = realKcalMap[selectedDish.id]
    if (Number.isFinite(realVal) && realVal > 0) {
      return `${Math.round(realVal).toLocaleString('vi-VN')} kcal`
    }
    return selectedDish.cal || ''
  }, [selectedDish, realKcalMap])

  return (
    <section
      id="page-cook"
      className={`cs-page${isPrepViewportLocked ? ' is-prep-locked' : ''}`}
    >
      {/* Nút quay lại khi đang mở công cụ phụ (Cứu món & Mẹo bếp) */}
      {studioUtility !== 'studio' && (
        <div className="cs-utility-backbar" role="navigation" aria-label="Quay lại hướng dẫn nấu ăn">
          <button
            type="button"
            className="cs-util-pill is-active"
            onClick={() => setStudioUtility('studio')}
          >
            <ArrowLeft size={14} strokeWidth={2} />
            <span>Quay lại Hướng dẫn từng bước</span>
          </button>
        </div>
      )}

      {/* ── LUỒNG CHÍNH: THE COOKING STUDIO ── */}
      {studioUtility === 'studio' && (
        <>
          {/* Dải chọn món ăn: Thực đơn hôm nay + công cụ Cứu món & Mẹo bếp */}
          {studioMode !== 'cooking' && (
            <div className="cs-picker-bar">
              <div className="cs-picker-top">
                <div className="cs-picker-tabs" aria-label="Nguồn chọn món ăn">
                  <span className="cs-picker-tab is-active">Thực đơn hôm nay</span>
                </div>

                <div className="cs-picker-top-actions">
                  <button
                    type="button"
                    className="cs-util-pill"
                    onClick={() => setStudioUtility('rescue')}
                  >
                    <Sparkles size={13.5} strokeWidth={2} />
                    <span>Cứu món &amp; Mẹo bếp</span>
                  </button>
                </div>
              </div>

              <div className="cs-picker-strip-wrap">
                <div className="cs-quick-chips">
                  {stripDishes.length === 0 ? (
                    <div className="cs-strip-empty">
                      <span>Hôm nay chưa có món nào. Hãy lập thực đơn tuần để bắt đầu vào bếp.</span>
                      {onNavigate && (
                        <button
                          type="button"
                          className="cs-link-action"
                          onClick={() => onNavigate('plan')}
                        >
                          Lên thực đơn →
                        </button>
                      )}
                    </div>
                  ) : (
                    stripDishes.map(d => {
                      const isActive = d.id === selectedDish?.id
                      return (
                        <div
                          key={d.id}
                          className={`cs-dish-pill${isActive ? ' is-active' : ''}${d.isExtra ? ' has-remove' : ''}`}
                        >
                          <button
                            type="button"
                            className="cs-pill-main"
                            onClick={() => handleSelectDish(d)}
                            title={stripDishEmoji(d.name)}
                          >
                            {d.quickBadge === 'Hôm nay' && (
                              <span className="cs-pill-tag">HÔM NAY</span>
                            )}
                            {d.quickBadge === 'Đã thêm' && (
                              <span className="cs-pill-tag is-extra">THÊM</span>
                            )}
                            <span className="cs-pill-name">{stripDishEmoji(d.name)}</span>
                            <span className="cs-pill-time">{d.time}p</span>
                          </button>

                          {d.isExtra && (
                            <button
                              type="button"
                              className="cs-pill-remove"
                              onClick={() => handleRemoveExtraDish(d.id)}
                              aria-label={`Bỏ món ${stripDishEmoji(d.name)}`}
                              title="Bỏ món khỏi danh sách hôm nay"
                            >
                              <X size={12} strokeWidth={2.5} />
                            </button>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Trạng thái chưa có món */}
          {!selectedDish ? (
            <div className="cs-empty-state">
              <h2>Chưa có món ăn nào được chọn</h2>
              <p>Hãy chọn một món từ kho công thức hoặc mở từ Thực đơn tuần để bắt đầu vào bếp.</p>
              <div className="cs-empty-actions">
                {onNavigate && (
                  <>
                    <button type="button" className="cs-btn-primary" onClick={() => onNavigate('recipes')}>
                      Khám phá món ăn
                    </button>
                    <button type="button" className="cs-btn-ghost" onClick={() => onNavigate('plan')}>
                      Mở Thực đơn tuần
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* ── TRẠNG THÁI 1: B. TODAY'S COOKING + C. PREPARATION ── */}
              {studioMode === 'prep' && (
                <div className="cs-prep-layout">
                  {/* Cột trái (5fr): Thông tin món ăn hôm nay */}
                  <aside className="cs-dish-panel">
                    <div className="cs-dish-media">
                      <img
                        src={selectedDish.img || dishFallback}
                        alt={stripDishEmoji(selectedDish.name)}
                        onError={e => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = dishFallback
                        }}
                      />
                    </div>

                    {/* Thông tin món gọn nhẹ: tên món, thời gian nấu và kcal */}
                    <div className="cs-dish-meta">
                      <h2 className="cs-dish-title">{stripDishEmoji(selectedDish.name)}</h2>

                      <div className="cs-dish-inline-bar">
                        <span className="cs-dish-time-meta">
                          <Clock size={14} strokeWidth={2} aria-hidden="true" />
                          <span>Thời gian nấu: <strong>{selectedDish.time} phút</strong></span>
                        </span>
                        {displayKcalLabel && (
                          <span className="cs-dish-time-meta cs-dish-kcal-meta">
                            <Flame size={14} strokeWidth={2} aria-hidden="true" />
                            <span>Năng lượng: <strong>{displayKcalLabel}</strong></span>
                          </span>
                        )}
                      </div>

                      {allergyAlerts.length > 0 && (
                        <div className="cs-allergy-note" role="status">
                          <AlertTriangle size={15} strokeWidth={2} />
                          <span>
                            Lưu ý dị ứng:{' '}
                            {allergyAlerts.map(a => `${a.memberName} (${a.allergy})`).join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  </aside>

                  {/* Cột phải (7fr): Checklist Chuẩn bị & Tóm tắt bước */}
                  <div className="cs-prep-col">
                    {loadingDetail && (
                      <div className="cs-sync-banner">Đang đồng bộ nguyên liệu và hướng dẫn chi tiết…</div>
                    )}

                    <section className="cs-prep-section" aria-labelledby="cs-prep-ing-head">
                      <div className="cs-section-head">
                        <div>
                          <span className="cs-section-kicker">CHUẨN BỊ TRƯỚC KHI NẤU</span>
                          <h3 id="cs-prep-ing-head">Nguyên liệu cần có</h3>
                        </div>

                        <div className="cs-section-head-right">
                          {/* Bộ chỉnh số người ăn: mặc định 1 người khi từ Khám phá, hoặc đồng bộ theo Thực đơn */}
                          <div className="cs-servings-stepper" role="group" aria-label="Điều chỉnh khẩu phần nấu">
                            <Users size={13.5} strokeWidth={2} aria-hidden="true" />
                            <button
                              type="button"
                              className="cs-servings-btn"
                              disabled={cookServings <= 1}
                              onClick={() => handleChangeCookServings(cookServings - 1)}
                              aria-label="Giảm 1 người ăn"
                            >
                              <Minus size={12} strokeWidth={2.4} />
                            </button>
                            <span className="cs-servings-val">{cookServings} người</span>
                            <button
                              type="button"
                              className="cs-servings-btn"
                              disabled={cookServings >= 20}
                              onClick={() => handleChangeCookServings(cookServings + 1)}
                              aria-label="Tăng 1 người ăn"
                            >
                              <Plus size={12} strokeWidth={2.4} />
                            </button>
                          </div>

                          <span className="cs-section-meta">
                            Đã sẵn sàng {prepReadyCount}/{prepIngredients.length}
                          </span>
                        </div>
                      </div>

                      <ul className="cs-prep-list">
                        {prepIngredients.map(item => {
                          // Mặc định để nguyên tất cả nguyên liệu chưa tích; chỉ đánh dấu khi người dùng tự chọn
                          const isChecked = Boolean(prepChecked[item.idx])
                          return (
                            <li
                              key={item.idx}
                              className={`cs-prep-row${isChecked ? ' is-ready' : ''}`}
                            >
                              <button
                                type="button"
                                className="cs-prep-hit"
                                onClick={() => handleTogglePrepItem(item.idx)}
                              >
                                <span className={`cs-check-circle${isChecked ? ' is-on' : ''}`} aria-hidden="true">
                                  {isChecked && <Check size={12} strokeWidth={2.8} />}
                                </span>
                                <span className="cs-prep-name">{item.name}</span>
                              </button>

                              <div className="cs-prep-right">
                                {item.stockStatus && (
                                  <span className={`cs-stock-note is-${item.stockStatus.kind}`}>
                                    {item.stockStatus.label}
                                  </span>
                                )}
                                {item.qtyLabel && (
                                  <span className="cs-prep-qty">{item.qtyLabel}</span>
                                )}
                              </div>
                            </li>
                          )
                        })}
                      </ul>

                      <div className="cs-prep-tools-bar">
                        <button
                          type="button"
                          className="cs-link-action"
                          onClick={handlePushMissingToShopping}
                        >
                          <ShoppingBasket size={14} strokeWidth={2} />
                          <span>Đẩy nguyên liệu còn thiếu sang Đi chợ</span>
                        </button>
                        {onNavigate && (
                          <button
                            type="button"
                            className="cs-link-subtle"
                            onClick={() => onNavigate('shopping')}
                          >
                            Mở Sổ đi chợ →
                          </button>
                        )}
                      </div>
                    </section>

                    <section className="cs-prep-section" aria-labelledby="cs-prep-steps-head">
                      <div className="cs-section-head">
                        <div>
                          <span className="cs-section-kicker">LỘ TRÌNH CHẾ BIẾN</span>
                          <h3 id="cs-prep-steps-head">Các bước thực hiện</h3>
                        </div>
                        <span className="cs-section-meta">
                          {realSteps.length > 0 ? `${realSteps.length} bước` : 'Chưa có bước chi tiết'}
                        </span>
                      </div>

                      {realSteps.length === 0 && !loadingDetail ? (
                        <div className="cs-missing-steps">
                          <p>
                            Công thức này hiện chưa có hướng dẫn từng bước chi tiết từ máy chủ. Bạn có thể chọn món khác hoặc xem nguồn tham khảo nếu có.
                          </p>
                          {selectedDish.sourceUrl && (
                            <a
                              href={selectedDish.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="cs-link-action"
                            >
                              Mở nguồn công thức tham khảo →
                            </a>
                          )}
                        </div>
                      ) : (
                        <ol className="cs-steps-preview">
                          {realSteps.map((st, idx) => (
                            <li key={idx} className={doneSteps[idx] ? 'is-done' : ''}>
                              <span className="cs-step-index">
                                {doneSteps[idx] ? <Check size={12} strokeWidth={2.6} /> : String(idx + 1).padStart(2, '0')}
                              </span>
                              <p>{st.text}</p>
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>

                    <div className="cs-start-bar">
                      <button
                        type="button"
                        className="cs-btn-start"
                        onClick={handleStartCooking}
                        disabled={realSteps.length === 0}
                      >
                        <Flame size={17} strokeWidth={2.1} />
                        <span>
                          {hasResumeProgress
                            ? `Tiếp tục nấu (Bước ${safeStepIdx + 1}/${realSteps.length})`
                            : 'Bắt đầu nấu'}
                        </span>
                        <ArrowRight size={16} strokeWidth={2.2} />
                      </button>

                      {hasResumeProgress && (
                        <button
                          type="button"
                          className="cs-link-subtle"
                          onClick={handleRestartCooking}
                        >
                          Nấu lại từ đầu
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ── TRẠNG THÁI 2: D. FOCUS COOKING MODE & E. TIMER ── */}
              {studioMode === 'cooking' && activeStep && (
                <div className="cs-focus-wrap">
                  {/* Thanh đầu Focus Mode gọn gàng: Chuẩn bị (trái) · Tên món ăn (giữa) · Các bước (mobile) */}
                  <div className="cs-focus-topbar">
                    <div className="cs-focus-top-row">
                      <button
                        type="button"
                        className="cs-back-prep"
                        onClick={() => setStudioMode('prep')}
                      >
                        <ArrowLeft size={15} strokeWidth={2} />
                        <span>Chuẩn bị</span>
                      </button>

                      <div className="cs-focus-dish-name">
                        <strong>{stripDishEmoji(selectedDish.name)}</strong>
                      </div>

                      <div className="cs-focus-toggles">
                        <button
                          type="button"
                          className={`cs-toggle-chip cs-mobile-steps-btn${showStepsDrawer ? ' is-open' : ''}`}
                          onClick={() => setShowStepsDrawer(o => !o)}
                        >
                          <ListChecks size={13.5} strokeWidth={2} />
                          <span>Các bước</span>
                        </button>
                      </div>
                    </div>

                    <div className="cs-focus-progress-track" aria-hidden="true">
                      <div className="cs-focus-progress-fill" style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>

                  {/* Drawer danh sách bước cho Mobile */}
                  {showStepsDrawer && (
                    <div className="cs-inline-drawer cs-mobile-outline-drawer" role="region" aria-label="Danh sách các bước">
                      <div className="cs-drawer-head">
                        <strong>Chọn nhanh bước nấu</strong>
                        <button type="button" onClick={() => setShowStepsDrawer(false)} aria-label="Đóng danh sách bước">
                          <X size={15} />
                        </button>
                      </div>
                      <ol className="cs-outline-list">
                        {realSteps.map((st, idx) => (
                          <li key={idx}>
                            <button
                              type="button"
                              className={`cs-outline-btn${idx === safeStepIdx ? ' is-current' : ''}${doneSteps[idx] ? ' is-done' : ''}`}
                              onClick={() => {
                                setCurrentStepIdx(idx)
                                setShowStepsDrawer(false)
                              }}
                            >
                              <span className="cs-outline-num">
                                {doneSteps[idx] ? <Check size={12} strokeWidth={2.6} /> : String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="cs-outline-text">{st.text}</span>
                            </button>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Thanh Timer gọn trên Mobile (hiển thị ngay dưới topbar khi nấu) */}
                  <div className="cs-mobile-timer-strip" aria-label="Đồng hồ hẹn giờ nhanh">
                    <div className="cs-mobile-timer-readout">
                      <Clock size={15} strokeWidth={2} />
                      <strong>{formatTimer(timerSeconds)}</strong>
                      {selectedDish.time > 0 && <small>/ {selectedDish.time}p công thức</small>}
                    </div>
                    <div className="cs-mobile-timer-actions">
                      <button
                        type="button"
                        className={`cs-mt-btn${isTimerRunning ? ' is-running' : ''}`}
                        onClick={startPauseTimer}
                      >
                        {isTimerRunning ? <Pause size={14} /> : <Play size={14} />}
                        <span>{isTimerRunning ? 'Tạm dừng' : 'Bắt đầu'}</span>
                      </button>
                      <button type="button" className="cs-mt-ico" onClick={() => adjustTimerMinutes(1)} aria-label="Thêm 1 phút">
                        +1p
                      </button>
                      <button type="button" className="cs-mt-ico" onClick={resetTimer} aria-label="Đặt lại đồng hồ">
                        <RotateCcw size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Lưới Focus Desktop: 8fr Bước hiện tại | 4fr Timer & Lộ trình */}
                  <div className="cs-focus-grid">
                    <article className="cs-step-stage" aria-live="polite">
                      <div className="cs-step-stage-head">
                        <span className="cs-step-kicker">
                          BƯỚC {String(activeStep.stepNumber).padStart(2, '0')} / {String(realSteps.length).padStart(2, '0')}
                        </span>
                        {doneSteps[safeStepIdx] && (
                          <span className="cs-step-done-tag">
                            <Check size={12} strokeWidth={2.6} />
                            Đã xong
                          </span>
                        )}
                      </div>

                      <p className="cs-step-instruction">{activeStep.text}</p>

                      {activeStep.imageUrl && !brokenStepImgs[safeStepIdx] && (
                        <div className="cs-step-figure">
                          <img
                            src={activeStep.imageUrl}
                            alt={`Minh họa bước ${activeStep.stepNumber}`}
                            onError={() => setBrokenStepImgs(prev => ({ ...prev, [safeStepIdx]: true }))}
                          />
                        </div>
                      )}

                      <div className="cs-step-actions-desktop">
                        <button
                          type="button"
                          className="cs-btn-ghost"
                          onClick={handlePrevStep}
                          disabled={safeStepIdx === 0}
                        >
                          <ChevronLeft size={16} strokeWidth={2.2} />
                          <span>Bước trước</span>
                        </button>

                        {/* Nút chuyển bước gọn bằng kích thước nút Bước trước, giữ nguyên màu xanh chủ đạo */}
                        <button
                          type="button"
                          className="cs-btn-next"
                          onClick={handleCompleteAndNext}
                        >
                          {safeStepIdx >= realSteps.length - 1 ? (
                            <>
                              <Check size={16} strokeWidth={2.4} />
                              <span>Hoàn thành món ăn</span>
                            </>
                          ) : (
                            <>
                              <span>Bước tiếp</span>
                              <ChevronRight size={16} strokeWidth={2.2} />
                            </>
                          )}
                        </button>
                      </div>
                    </article>

                    {/* Cột phải Desktop: Timer thực tế + Danh sách các bước */}
                    <aside className="cs-focus-side">
                      <div className="cs-timer-panel">
                        <div className="cs-timer-head">
                          <span>ĐỒNG HỒ NẤU MÓN</span>
                          <span className={`cs-timer-dot${isTimerRunning ? ' is-ticking' : ''}`} />
                        </div>

                        <div className="cs-timer-digits">{formatTimer(timerSeconds)}</div>
                        <p className="cs-timer-sub">
                          Thời gian món ăn theo công thức: {selectedDish.time} phút
                        </p>

                        <div className="cs-timer-controls">
                          <button
                            type="button"
                            className={`cs-timer-main-btn${isTimerRunning ? ' is-running' : ''}`}
                            onClick={startPauseTimer}
                          >
                            {isTimerRunning ? <Pause size={15} /> : <Play size={15} />}
                            <span>
                              {isTimerRunning
                                ? 'Tạm dừng'
                                : timerSeconds === 0
                                  ? 'Hẹn lại'
                                  : timerSeconds < (selectedDish.time || 20) * 60
                                    ? 'Tiếp tục'
                                    : 'Bắt đầu'}
                            </span>
                          </button>

                          <button
                            type="button"
                            className="cs-timer-reset-btn"
                            onClick={resetTimer}
                          >
                            <RotateCcw size={14} />
                            <span>Đặt lại</span>
                          </button>
                        </div>

                        <div className="cs-timer-presets">
                          <button type="button" onClick={() => adjustTimerMinutes(-1)}>-1 phút</button>
                          <button type="button" onClick={() => adjustTimerMinutes(1)}>+1 phút</button>
                          <button type="button" onClick={() => adjustTimerMinutes(5)}>+5 phút</button>
                        </div>
                      </div>

                      <div className="cs-outline-panel">
                        <div className="cs-outline-head">
                          <h3>Các bước thực hiện</h3>
                          <span>{doneCount}/{realSteps.length} xong</span>
                        </div>
                        <ol className="cs-outline-list">
                          {realSteps.map((st, idx) => (
                            <li key={idx}>
                              <button
                                type="button"
                                className={`cs-outline-btn${idx === safeStepIdx ? ' is-current' : ''}${doneSteps[idx] ? ' is-done' : ''}`}
                                onClick={() => setCurrentStepIdx(idx)}
                              >
                                <span className="cs-outline-num">
                                  {doneSteps[idx] ? <Check size={12} strokeWidth={2.6} /> : String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="cs-outline-text">{st.text}</span>
                              </button>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </aside>
                  </div>

                  {/* Sticky Action Bar cố định đáy màn hình trên Mobile */}
                  <div className="cs-mobile-sticky-bar">
                    <button
                      type="button"
                      className="cs-btn-ghost"
                      onClick={handlePrevStep}
                      disabled={safeStepIdx === 0}
                    >
                      <ChevronLeft size={17} strokeWidth={2.2} />
                      <span>Trước</span>
                    </button>

                    <button
                      type="button"
                      className="cs-btn-next"
                      onClick={handleCompleteAndNext}
                    >
                      {safeStepIdx >= realSteps.length - 1 ? (
                        <>
                          <Check size={16} strokeWidth={2.4} />
                          <span>Hoàn thành món</span>
                        </>
                      ) : (
                        <>
                          <span>Bước tiếp</span>
                          <ChevronRight size={16} strokeWidth={2.2} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* ── TRẠNG THÁI 3: F. COOKING COMPLETION ── */}
              {studioMode === 'done' && (
                <div className="cs-done-panel">
                  <div className="cs-done-media">
                    <img
                      src={selectedDish.img}
                      alt={stripDishEmoji(selectedDish.name)}
                      onError={e => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src = dishFallback
                      }}
                    />
                  </div>

                  <div className="cs-done-copy">
                    <span className="cs-done-eyebrow">HOÀN THÀNH CHẾ BIẾN</span>
                    <h2>Món ngon đã sẵn sàng!</h2>
                    <p className="cs-done-dish-name">{stripDishEmoji(selectedDish.name)}</p>

                    <div className="cs-done-actions">
                      <button
                        type="button"
                        className="cs-btn-ghost"
                        onClick={() => {
                          handleRestartCooking()
                          onNavigate?.('recipes')
                        }}
                      >
                        Bắt đầu nấu món khác
                      </button>

                      <button
                        type="button"
                        className="cs-link-subtle"
                        onClick={() => {
                          setCurrentStepIdx(0)
                          setStudioMode('cooking')
                        }}
                      >
                        Xem lại các bước
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ── CÔNG CỤ PHỤ: CỨU MÓN LỠ TAY & MẸO BẾP ── */}
      {studioUtility === 'rescue' && (
        <div className="cook-rescue-view">
          <div className="rescue-intro-card">
            <div className="intro-badge">CẨM NANG XỬ LÝ SỰ CỐ</div>
            <h3>Cứu món lỡ tay & Mẹo bếp nhanh</h3>
            <p>
              Khi nêm quá tay, cháy đáy nồi hay canh chua bị gắt, đừng vội đổ bỏ. Hãy áp dụng ngay những mẹo dân dã
              kinh nghiệm để cứu vị món ăn chỉ trong vài phút.
            </p>
          </div>

          <div className="rescue-cards-grid">
            {RESCUE_TIPS.map(tip => (
              <div key={tip.id} className="rescue-card">
                <div className="rescue-card-top">
                  <span className="rescue-badge">{tip.badge}</span>
                  <h4 className="rescue-title">{tip.title}</h4>
                  <p className="rescue-cause"><strong>Nguyên nhân:</strong> {tip.causes}</p>
                </div>
                <div className="rescue-solution-box">
                  <strong>Cách xử lý ngay:</strong>
                  <ul>
                    {tip.solutions.map((sol, idx) => (
                      <li key={idx}>{sol}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          <div className="unit-conversion-card">
            <h4>Bảng quy đổi đơn vị đong nêm dân dã bếp Việt</h4>
            <div className="unit-grid">
              {UNIT_CONVERSIONS.map((unit, i) => (
                <div key={i} className="unit-item">
                  <strong className="unit-name">{unit.name}</strong>
                  <span className="unit-val">{unit.value}</span>
                  <small className="unit-note">{unit.note}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
