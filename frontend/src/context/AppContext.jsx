/**
 * @file context/AppContext.jsx
 * @description Kho quản lý trạng thái nghiệp vụ trung tâm (Global Application State) của DailyMeal:
 * đồng bộ trực tiếp kho Công thức món ăn từ Backend API (`/api/v1/recipes`), Bộ sưu tập món đã lưu (`saved`),
 * Thực đơn 7 ngày (`weekPlan`), Danh sách đi chợ (`ingredients`, `checked`), Hồ sơ gia đình và Trung tâm thông báo.
 */
import { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react'
import { initialIngredients, familyMembers, initialMealProfile, initialHistory, dishes as fallbackDishes } from '@/data/dishes'
import {
  recipesApi,
  eatingProfilesApi,
  buildEatingProfileCreatePayload,
  buildEatingProfileUpdatePayload,
  isProfileMissingNutrition,
  loadMockEatingProfiles,
  normalizeEatingProfile,
  saveMockEatingProfiles,
} from '@/services'
import { useAuth } from '@/context/AuthContext'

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
 * Sinh kế hoạch thực đơn 7 ngày × 3 bữa cân bằng từ danh sách món ăn hiện có.
 */
function buildWeekPlanIds(pool) {
  const safePool = Array.isArray(pool) && pool.length > 0 ? pool : fallbackDishes
  const used = new Set()
  const plan = []

  for (let day = 0; day < 7; day++) {
    const dayEntry = {}
    for (const key of MEAL_KEYS) {
      let candidates = safePool.filter(d => !used.has(d.id))
      if (candidates.length === 0) {
        used.clear()
        candidates = [...safePool]
      }
      const picked = candidates[Math.floor(Math.random() * candidates.length)]
      dayEntry[key] = picked.id
      used.add(picked.id)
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
  const [members, setMembers] = useState(() => loadMockEatingProfiles(familyMembers))
  const [membersLoading, setMembersLoading] = useState(false)
  const [membersSource, setMembersSource] = useState('mock')
  const [mealProfile, setMealProfile] = useState(initialMealProfile)
  const [history, setHistory] = useState(initialHistory)
  const [notifications, setNotifications] = useState(loadInitialNotifications)

  // Danh sách các hồ sơ cũ còn thiếu birth_year hoặc sex cần nhắc cập nhật
  const incompleteMembers = useMemo(
    () => members.filter(isProfileMissingNutrition),
    [members]
  )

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
      const res = await recipesApi.list({ page: 1, limit: 36 })
      applyCatalogResult(res)
    } catch {
      // Giữ nguyên dữ liệu dự phòng khi máy chủ chưa sẵn sàng
    }
  }, [applyCatalogResult])

  useEffect(() => {
    let active = true
    recipesApi
      .list({ page: 1, limit: 36 })
      .then(res => {
        if (active) applyCatalogResult(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [applyCatalogResult])

  // Đồng bộ danh sách hồ sơ ăn uống từ `/api/v1/eating-profiles` khi người dùng đã đăng nhập;
  // tự động quay về chế độ mock đúng contract nếu Backend chưa sẵn sàng.
  const reloadMembers = useCallback(async () => {
    if (!isAuthenticated) {
      setMembers(loadMockEatingProfiles(familyMembers))
      setMembersSource('mock')
      return
    }
    setMembersLoading(true)
    try {
      const apiProfiles = await eatingProfilesApi.list()
      setMembers(apiProfiles)
      setMembersSource('api')
    } catch {
      setMembers(loadMockEatingProfiles(familyMembers))
      setMembersSource('mock')
    } finally {
      setMembersLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    reloadMembers()
  }, [reloadMembers])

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

  /** Đổi ngẫu nhiên 1 bữa trong kế hoạch thực đơn tuần từ kho món ăn thật. */
  const swapWeekMeal = useCallback((dayIdx, mealKey) => {
    setWeekPlan(prev => {
      const next = prev.map(d => ({ ...d }))
      const currentId = next[dayIdx]?.[mealKey]
      const others = catalogDishes.filter(d => d.id !== currentId)
      if (others.length > 0) {
        next[dayIdx][mealKey] = others[Math.floor(Math.random() * others.length)].id
      }
      return next
    })
  }, [catalogDishes])

  /** Tạo mới toàn bộ kế hoạch 7 ngày × 3 bữa từ kho công thức CSDL. */
  const regenerateWeekPlan = useCallback(() => {
    setWeekPlan(buildWeekPlanIds(catalogDishes))
  }, [catalogDishes])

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

  /**
   * Thêm mới hồ sơ ăn uống qua `POST /api/v1/eating-profiles` kèm payload 3 trường dinh dưỡng mới.
   * Tự động fallback sang mock đúng contract nếu Backend chưa sẵn sàng; giữ nguyên lỗi 400/422 để hiển thị trên form.
   */
  const addMember = useCallback(async data => {
    if (isAuthenticated) {
      try {
        const created = await eatingProfilesApi.create(data)
        setMembers(prev => [...prev, created])
        setMembersSource('api')
        pushNotification({
          category: 'family',
          title: `Đã thêm thành viên ${created.name}`,
          message: 'Hồ sơ dinh dưỡng, khẩu vị và dị ứng của gia đình đã được cập nhật.',
          targetPage: 'family',
          actionLabel: 'Xem gia đình',
        })
        return created
      } catch (err) {
        if (err?.status >= 400 && err?.status < 500 && err?.status !== 401 && err?.status !== 404) {
          throw err
        }
      }
    }

    // Chế độ mock đúng contract trong lúc chờ Backend sẵn sàng
    const payload = buildEatingProfileCreatePayload(data)
    const mockId = Date.now()
    const createdMock = normalizeEatingProfile(
      {
        ...payload,
        id: mockId,
        profile_id: mockId,
        role: data.role,
        likes: Array.isArray(data.likes) ? data.likes : [],
        allergies: Array.isArray(data.allergies) ? data.allergies : [],
      },
      { useOverlay: false, source: 'mock' }
    )
    setMembers(prev => {
      const next = [...prev, createdMock]
      saveMockEatingProfiles(next)
      return next
    })
    setMembersSource('mock')
    pushNotification({
      category: 'family',
      title: `Đã thêm thành viên ${createdMock.name}`,
      message: 'Hồ sơ dinh dưỡng, khẩu vị và dị ứng của gia đình đã được cập nhật.',
      targetPage: 'family',
      actionLabel: 'Xem gia đình',
    })
    return createdMock
  }, [isAuthenticated, pushNotification])

  /**
   * Cập nhật hồ sơ ăn uống qua `PUT /api/v1/eating-profiles/{profile_id}` (hoặc `PATCH`).
   */
  const updateMember = useCallback(async (id, data, { usePatch = false } = {}) => {
    if (isAuthenticated && membersSource === 'api') {
      try {
        const updated = usePatch
          ? await eatingProfilesApi.patch(id, data)
          : await eatingProfilesApi.update(id, data)
        setMembers(prev => prev.map(m => (m.id === id ? updated : m)))
        return updated
      } catch (err) {
        if (err?.status >= 400 && err?.status < 500 && err?.status !== 401 && err?.status !== 404) {
          throw err
        }
      }
    }

    const patchPayload = buildEatingProfileUpdatePayload(data)
    let updatedMock = null
    setMembers(prev => {
      const next = prev.map(m => {
        if (m.id !== id) return m
        updatedMock = normalizeEatingProfile(
          {
            ...m,
            ...patchPayload,
            role: data.role ?? m.role,
            likes: Array.isArray(data.likes) ? data.likes : m.likes,
            allergies: Array.isArray(data.allergies) ? data.allergies : m.allergies,
            age: undefined, // Cho phép tính lại age khớp với birth_year vừa cập nhật
          },
          { useOverlay: false, source: 'mock' }
        )
        return updatedMock
      })
      saveMockEatingProfiles(next)
      return next
    })
    return updatedMock
  }, [isAuthenticated, membersSource])

  /**
   * Cập nhật từng phần hồ sơ ăn uống qua `PATCH /api/v1/eating-profiles/{profile_id}`.
   */
  const patchMember = useCallback(
    (id, data) => updateMember(id, data, { usePatch: true }),
    [updateMember]
  )

  /**
   * Xóa hồ sơ ăn uống qua `DELETE /api/v1/eating-profiles/{profile_id}`.
   */
  const removeMember = useCallback(async id => {
    if (isAuthenticated && membersSource === 'api') {
      try {
        await eatingProfilesApi.remove(id)
      } catch (err) {
        if (err?.status >= 400 && err?.status < 500 && err?.status !== 401 && err?.status !== 404) {
          throw err
        }
      }
    }
    setMembers(prev => {
      const next = prev.filter(m => m.id !== id)
      if (membersSource !== 'api') saveMockEatingProfiles(next)
      return next
    })
  }, [isAuthenticated, membersSource])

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
        regenerateWeekPlan,
        ingredients,
        checked,
        checkIngredient,
        addIngredient,
        addBulkIngredients,
        removeIngredient,
        clearChecked,
        members,
        membersLoading,
        membersSource,
        incompleteMembers,
        reloadMembers,
        addMember,
        updateMember,
        patchMember,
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
