/**
 * @file context/AppContext.jsx
 * @description Kho quản lý trạng thái nghiệp vụ trung tâm (Global Application State) của DailyMeal:
 * đồng bộ trực tiếp kho Công thức món ăn từ Backend API (`/api/v1/recipes`), Bộ sưu tập món đã lưu (`saved`),
 * Thực đơn 7 ngày (`weekPlan`), Danh sách đi chợ (`ingredients`, `checked`), Hồ sơ gia đình và Trung tâm thông báo.
 */
import { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react'
import { initialIngredients, familyMembers, initialMealProfile, initialHistory, dishes as fallbackDishes } from '@/data/dishes'
import { recipesApi } from '@/services'
import { useAuth } from '@/context/AuthContext'
import { getDishAllergyMatches } from '@/utils/allergies'

const AppContext = createContext(null)

const NOTIF_STORAGE_KEY = 'dm_notifications_v1'
const SAVED_STORAGE_KEY = 'dm_saved_recipe_ids_v1'
const WEEK_PLAN_STORAGE_KEY = 'dm_week_plan_ids_v1'
const MEAL_KEYS = ['breakfast', 'lunch', 'dinner']

const SEED_NOTIFICATIONS = [
  {
    id: 101,
    category: 'meal',
    title: 'Đến giờ chuẩn bị bữa cơm rồi!',
    message: 'Thực đơn hôm nay đã sẵn sàng từ kho công thức Việt. Bấm vào đây để xem hướng dẫn nấu từng bước.',
    time: '15 phút trước',
    read: false,
    targetPage: 'cook',
    actionLabel: 'Vào bếp ngay',
  },
  {
    id: 102,
    category: 'shopping',
    title: 'Giỏ đi chợ còn nguyên liệu cần mua',
    message: 'Kiểm tra danh sách nguyên liệu phân theo quầy chợ để chuẩn bị cho thực đơn tuần này.',
    time: '1 giờ trước',
    read: false,
    targetPage: 'shopping',
    actionLabel: 'Mở giỏ đi chợ',
  },
  {
    id: 103,
    category: 'fridge',
    title: 'Cảnh báo tủ lạnh: Cứu thực phẩm sắp hết hạn',
    message: 'Ưu tiên chế biến nguyên liệu tươi sống trong ngày. Xem ngay gợi ý món ngon!',
    time: '3 giờ trước',
    read: false,
    targetPage: 'recipes',
    actionLabel: 'Khám phá món ngon',
  },
  {
    id: 104,
    category: 'family',
    title: 'Cập nhật lưu ý khẩu vị gia đình',
    message: 'Hệ thống tự động cảnh báo các món chứa nguyên liệu dị ứng của thành viên gia đình.',
    time: 'Hôm qua',
    read: true,
    targetPage: 'family',
    actionLabel: 'Xem hồ sơ gia đình',
  },
]

function loadInitialNotifications() {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return SEED_NOTIFICATIONS
}

function loadInitialSavedIds() {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(Number).filter(n => Number.isFinite(n) && n > 0))
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return new Set([1, 2])
}

/**
 * Lấy từ khóa chủ đề đầu tên món (VD: "cánh gà", "thịt kho") để tránh lặp cùng một món nhiều biến thể trong ngày.
 */
function dishFamilyKey(dish) {
  return String(dish?.name || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ')
}

/**
 * Sinh kế hoạch thực đơn 7 ngày × 3 bữa đa dạng, cân bằng dinh dưỡng và tránh nguyên liệu dị ứng gia đình.
 */
function buildWeekPlanIds(pool, members = []) {
  const safePool = Array.isArray(pool) && pool.length > 0 ? pool : fallbackDishes
  const allergyFreePool = safePool.filter(d => getDishAllergyMatches(d, members).length === 0)
  const workingPool = allergyFreePool.length >= 9 ? allergyFreePool : safePool

  const used = new Set()
  const plan = []

  const pickCandidate = (candidates, usedFamilies) => {
    const freshFamily = candidates.filter(d => !usedFamilies.has(dishFamilyKey(d)))
    const list = freshFamily.length > 0 ? freshFamily : candidates
    return list[Math.floor(Math.random() * list.length)]
  }

  for (let day = 0; day < 7; day++) {
    const dayEntry = {}
    const dayFamilies = new Set()

    for (const key of MEAL_KEYS) {
      let candidates = workingPool.filter(d => !used.has(d.id))
      if (candidates.length === 0) {
        used.clear()
        candidates = [...workingPool]
      }

      let preferred = candidates
      if (key === 'breakfast') {
        const fastOrLight = candidates.filter(
          d => (Number(d.time) || 30) <= 30 || /(bún|phở|cháo|miến|xôi|bánh|trứng)/i.test(d.name || '')
        )
        if (fastOrLight.length > 0) preferred = fastOrLight
      } else if (key === 'dinner') {
        const soupOrVeg = candidates.filter(
          d => d.type === 'canh' || d.type === 'rau' || /(canh|súp|xào|luộc|gỏi|nộm|rau)/i.test(d.name || '')
        )
        if (soupOrVeg.length > 0) preferred = soupOrVeg
      } else if (key === 'lunch') {
        const mainSavory = candidates.filter(d => d.type === 'man')
        if (mainSavory.length > 0) preferred = mainSavory
      }

      const picked = pickCandidate(preferred, dayFamilies)
      dayEntry[key] = picked.id
      used.add(picked.id)
      dayFamilies.add(dishFamilyKey(picked))
    }
    plan.push(dayEntry)
  }
  return plan
}

function loadInitialWeekPlanIds() {
  try {
    const raw = localStorage.getItem(WEEK_PLAN_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length === 7) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return buildWeekPlanIds(fallbackDishes)
}

export function AppProvider({ children }) {
  const { isAuthenticated } = useAuth()

  // Kho món ăn đồng bộ từ PostgreSQL (`/api/v1/recipes`), fallback sang `fallbackDishes` khi chưa tải xong
  const [catalogDishes, setCatalogDishes] = useState(fallbackDishes)
  const [totalRecipesCount, setTotalRecipesCount] = useState(fallbackDishes.length)
  const [dishCache, setDishCache] = useState(() => {
    const map = {}
    fallbackDishes.forEach(d => {
      map[d.id] = d
    })
    return map
  })

  const [saved, setSaved] = useState(loadInitialSavedIds)
  const [weekPlan, setWeekPlan] = useState(loadInitialWeekPlanIds)
  const [ingredients, setIngredients] = useState(initialIngredients)
  const [checked, setChecked] = useState(new Set())
  const [members, setMembers] = useState(familyMembers)
  const [mealProfile, setMealProfile] = useState(initialMealProfile)
  const [history, setHistory] = useState(initialHistory)
  const [notifications, setNotifications] = useState(loadInitialNotifications)

  const applyCatalogResult = useCallback(({ items, meta }) => {
    if (!Array.isArray(items) || items.length === 0) return
    setCatalogDishes(items)
    setTotalRecipesCount(meta?.total_items || items.length)
    setDishCache(prev => {
      const next = { ...prev }
      items.forEach(d => {
        if (d?.id) next[d.id] = d
      })
      return next
    })
    setWeekPlan(prev => {
      const idSet = new Set(items.map(d => d.id))
      const allValid =
        Array.isArray(prev) &&
        prev.length === 7 &&
        prev.every(day => idSet.has(day?.breakfast) && idSet.has(day?.lunch) && idSet.has(day?.dinner))
      return allValid ? prev : buildWeekPlanIds(items)
    })
  }, [])

  // Nạp danh sách món ăn thật từ Backend PostgreSQL ngay khi khởi động ứng dụng
  const reloadCatalog = useCallback(async () => {
    try {
      const res = await recipesApi.list({ page: 1, limit: 60 })
      applyCatalogResult(res)
    } catch {
      // Giữ nguyên dữ liệu dự phòng khi máy chủ chưa sẵn sàng
    }
  }, [applyCatalogResult])

  useEffect(() => {
    let active = true
    recipesApi
      .list({ page: 1, limit: 60 })
      .then(res => {
        if (active) applyCatalogResult(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [applyCatalogResult])

  // Tự động tải chi tiết từ `GET /api/v1/recipes/{id}` cho các món đã lưu chưa có trong bộ nhớ đệm
  useEffect(() => {
    const missingIds = Array.from(saved).filter(id => !dishCache[id])
    if (missingIds.length === 0) return
    let active = true
    Promise.allSettled(missingIds.map(id => recipesApi.get(id))).then(results => {
      if (!active) return
      const fetched = results
        .filter(r => r.status === 'fulfilled' && r.value?.id)
        .map(r => r.value)
      if (fetched.length > 0) {
        setDishCache(prev => {
          const next = { ...prev }
          fetched.forEach(d => {
            next[d.id] = d
          })
          return next
        })
      }
    })
    return () => {
      active = false
    }
  }, [saved, dishCache])

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(Array.from(saved)))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [saved])

  useEffect(() => {
    try {
      localStorage.setItem(WEEK_PLAN_STORAGE_KEY, JSON.stringify(weekPlan))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [weekPlan])

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [notifications])

  const registerDishInCache = useCallback(dish => {
    if (!dish?.id) return
    setDishCache(prev => (prev[dish.id] === dish ? prev : { ...prev, [dish.id]: dish }))
  }, [])

  const pushNotification = useCallback(({ category = 'system', title, message, targetPage = 'home', actionLabel = 'Xem chi tiết' }) => {
    if (!isAuthenticated) return
    setNotifications(prev => [
      {
        id: Date.now() + Math.floor(Math.random() * 1000),
        category,
        title,
        message,
        time: 'Vừa xong',
        read: false,
        targetPage,
        actionLabel,
      },
      ...prev,
    ])
  }, [isAuthenticated])

  const markNotificationRead = useCallback(id => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)))
  }, [])

  const markAllNotificationsRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  const removeNotification = useCallback(id => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  const clearAllNotifications = useCallback(() => {
    setNotifications([])
  }, [])

  const resetNotifications = useCallback(() => {
    setNotifications(SEED_NOTIFICATIONS)
  }, [])

  /**
   * Lưu hoặc bỏ lưu một công thức yêu thích, đồng thời lưu đối tượng món vào bộ đệm `dishCache`.
   */
  const toggleSave = useCallback((id, dishObj) => {
    const numId = Number(id)
    if (dishObj?.id) {
      setDishCache(prev => ({ ...prev, [dishObj.id]: dishObj }))
    }
    setSaved(prev => {
      const next = new Set(prev)
      const isRemoving = next.has(numId)
      if (isRemoving) {
        next.delete(numId)
      } else {
        next.add(numId)
        const dish = dishObj || dishCache[numId] || catalogDishes.find(d => d.id === numId)
        if (dish) {
          pushNotification({
            category: 'meal',
            title: `Đã lưu món "${dish.name}"`,
            message: `Món ăn đã được thêm vào Bộ sưu tập yêu thích (${dish.time} phút • ${dish.cal}).`,
            targetPage: 'saved',
            actionLabel: 'Xem món đã lưu',
          })
        }
      }
      return next
    })
  }, [dishCache, catalogDishes, pushNotification])

  /** Danh sách đầy đủ các đối tượng món ăn đã lưu của người dùng. */
  const savedDishes = useMemo(() => {
    return Array.from(saved)
      .map(id => dishCache[id] || catalogDishes.find(d => d.id === id))
      .filter(Boolean)
  }, [saved, dishCache, catalogDishes])

  /** Đổi ngẫu nhiên 1 bữa trong kế hoạch thực đơn tuần (tránh lặp trong tuần và tránh dị ứng gia đình). */
  const swapWeekMeal = useCallback((dayIdx, mealKey) => {
    setWeekPlan(prev => {
      const next = prev.map(d => ({ ...d }))
      const currentId = next[dayIdx]?.[mealKey]
      const usedInWeek = new Set()
      next.forEach(day => {
        MEAL_KEYS.forEach(k => {
          if (day?.[k]) usedInWeek.add(day[k])
        })
      })
      const dayFamilies = new Set(
        MEAL_KEYS.filter(k => k !== mealKey)
          .map(k => catalogDishes.find(d => d.id === next[dayIdx]?.[k]))
          .filter(Boolean)
          .map(dishFamilyKey)
      )

      const others = catalogDishes.filter(d => d.id !== currentId)
      const safeOthers = others.filter(d => getDishAllergyMatches(d, members).length === 0)
      const safeFreshWeek = safeOthers.filter(
        d => !usedInWeek.has(d.id) && !dayFamilies.has(dishFamilyKey(d))
      )
      const safeFreshDay = safeOthers.filter(d => !dayFamilies.has(dishFamilyKey(d)))

      const pool =
        safeFreshWeek.length > 0
          ? safeFreshWeek
          : safeFreshDay.length > 0
            ? safeFreshDay
            : safeOthers.length > 0
              ? safeOthers
              : others

      if (pool.length > 0) {
        next[dayIdx][mealKey] = pool[Math.floor(Math.random() * pool.length)].id
      }
      return next
    })
  }, [catalogDishes, members])

  /** Đặt đích danh một món ăn vào bữa đã chọn trong kế hoạch tuần. */
  const setWeekMeal = useCallback((dayIdx, mealKey, dishId) => {
    if (!dishId) return
    setWeekPlan(prev => {
      const next = prev.map(d => ({ ...d }))
      if (next[dayIdx]) {
        next[dayIdx][mealKey] = dishId
      }
      return next
    })
  }, [])

  /** Tạo mới toàn bộ kế hoạch 7 ngày × 3 bữa từ kho công thức CSDL. */
  const regenerateWeekPlan = useCallback(() => {
    setWeekPlan(buildWeekPlanIds(catalogDishes, members))
  }, [catalogDishes, members])

  const checkIngredient = useCallback((idx, val) => {
    setChecked(prev => {
      const next = new Set(prev)
      if (val) next.add(idx)
      else next.delete(idx)
      return next
    })
  }, [])

  const addIngredient = useCallback((name, qty = '1 phần', marketStall) => {
    setIngredients(prev => [...prev, marketStall ? [name, qty, marketStall] : [name, qty]])
    pushNotification({
      category: 'shopping',
      title: 'Đã thêm nguyên liệu vào giỏ đi chợ',
      message: `Đã bổ sung "${name}" (${qty}) vào danh sách cần mua.`,
      targetPage: 'shopping',
      actionLabel: 'Xem giỏ đi chợ',
    })
  }, [pushNotification])

  /**
   * Thêm hàng loạt nguyên liệu của món ăn / thực đơn vào giỏ Đi chợ (tự động lọc trùng tên nguyên liệu).
   */
  const addBulkIngredients = useCallback(rawList => {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return { addedCount: 0, skippedFromFridge: 0 }
    }
    let addedCount = 0
    setIngredients(prev => {
      const existingNames = new Set(prev.map(it => String(it[0] || '').toLowerCase().trim()))
      const appended = []
      rawList.forEach(entry => {
        if (!entry) return
        let name = ''
        let qty = '1 phần'
        let stall = undefined
        if (typeof entry === 'string') {
          const m = entry.trim().match(/^([\d.,]+\s*\S+)\s+(.+)$/)
          if (m) {
            qty = m[1].trim()
            name = m[2].trim()
          } else {
            name = entry.trim()
          }
        } else if (typeof entry === 'object') {
          name = (entry.ingredient_name || entry.name || '').trim()
          const qNum = Number(entry.quantity)
          const qStr = Number.isFinite(qNum) ? (Number.isInteger(qNum) ? String(qNum) : String(Number(qNum.toFixed(2)))) : ''
          qty = [qStr, entry.unit].filter(Boolean).join(' ') || '1 phần'
          stall = entry.market_stall
        }
        const key = name.toLowerCase()
        if (name && !existingNames.has(key)) {
          existingNames.add(key)
          appended.push(stall ? [name, qty, stall] : [name, qty])
          addedCount++
        }
      })
      return appended.length > 0 ? [...prev, ...appended] : prev
    })
    return { addedCount, skippedFromFridge: 0 }
  }, [])

  const removeIngredient = useCallback(idx => {
    setIngredients(prev => prev.filter((_, i) => i !== idx))
    setChecked(prev => {
      const next = new Set()
      prev.forEach(i => { if (i < idx) next.add(i); else if (i > idx) next.add(i - 1) })
      return next
    })
  }, [])

  const clearChecked = useCallback(() => {
    setIngredients(prev => prev.filter((_, i) => !checked.has(i)))
    setChecked(new Set())
  }, [checked])

  const addMember = useCallback(data => {
    setMembers(prev => [...prev, { ...data, id: Date.now() }])
    pushNotification({
      category: 'family',
      title: `Đã thêm thành viên ${data.name}`,
      message: 'Hồ sơ khẩu vị và dị ứng của gia đình đã được cập nhật cho thực đơn tuần.',
      targetPage: 'family',
      actionLabel: 'Xem gia đình',
    })
  }, [pushNotification])

  const updateMember = useCallback((id, data) => {
    setMembers(prev => prev.map(m => (m.id === id ? { ...m, ...data } : m)))
  }, [])

  const removeMember = useCallback(id => {
    setMembers(prev => prev.filter(m => m.id !== id))
  }, [])

  const updateMealProfile = useCallback(patch => {
    setMealProfile(prev => ({ ...prev, ...patch }))
  }, [])

  const setHistoryStatus = useCallback((daysAgo, status, swappedTo) => {
    setHistory(prev =>
      prev.map(h =>
        h.daysAgo === daysAgo
          ? { ...h, status, swappedTo: status === 'swapped' ? swappedTo : undefined }
          : h
      )
    )
  }, [])

  return (
    <AppContext.Provider
      value={{
        catalogDishes,
        totalRecipesCount,
        dishCache,
        registerDishInCache,
        reloadCatalog,
        saved,
        savedDishes,
        toggleSave,
        weekPlan,
        swapWeekMeal,
        setWeekMeal,
        regenerateWeekPlan,
        ingredients,
        checked,
        checkIngredient,
        addIngredient,
        addBulkIngredients,
        removeIngredient,
        clearChecked,
        members,
        addMember,
        updateMember,
        removeMember,
        mealProfile,
        updateMealProfile,
        history,
        setHistoryStatus,
        notifications,
        pushNotification,
        markNotificationRead,
        markAllNotificationsRead,
        removeNotification,
        clearAllNotifications,
        resetNotifications,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

// oxlint-disable-next-line react/only-export-components
export function useApp() {
  return useContext(AppContext)
}
