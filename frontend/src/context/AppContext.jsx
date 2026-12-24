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
  ingredientsApi,
  RESTRICTION_TYPES,
  SEX_VALUES,
  ACTIVITY_LEVEL_VALUES,
  DEFAULT_ACTIVITY_LEVEL,
  MIN_BIRTH_YEAR,
  getCurrentYear,
  computeAgeFromBirthYear,
  isProfileMissingNutrition,
} from '@/services'
import { useAuth } from '@/context/AuthContext'
import { getDishAllergyMatches } from '@/utils/allergies'
import { getWeekKey } from '@/utils/date'

const AppContext = createContext(null)

const NOTIF_STORAGE_KEY = 'dm_notifications_v1'
const SAVED_STORAGE_KEY = 'dm_saved_recipe_ids_v1'
const SAVED_TIMESTAMPS_STORAGE_KEY = 'dm_saved_recipe_timestamps_v1'
const WEEK_PLAN_STORAGE_KEY = 'dm_week_plan_ids_v1'
const WEEK_PLANS_BY_KEY_STORAGE = 'dm_week_plans_by_key_v1'
const FRIDGE_STORAGE_KEY = 'dm_fridge_items_v1'
const GROCERY_ITEMS_STORAGE_KEY = 'dm_grocery_items_v1'
const GROCERY_CHECKED_STORAGE_KEY = 'dm_grocery_checked_v1'
const FAMILY_MEMBERS_STORAGE_KEY = 'dm_family_members_v1'
const FAMILY_PROFILE_STORAGE_KEY = 'dm_family_meal_profile_v1'
const FAMILY_HISTORY_STORAGE_KEY = 'dm_family_history_v1'
const FAMILY_META_STORAGE_KEY = 'dm_family_meta_v1'
const MEAL_KEYS = ['breakfast', 'lunch', 'dinner']

/**
 * Chuẩn hóa bản ghi thành viên gia đình thống nhất giữa giao diện mới của Phạm Tuấn
 * và đặc tả dinh dưỡng Issue #56 (`birth_year`, `age`, `sex`, `activity_level`).
 */
function normalizeMemberRecord(raw, index = 0) {
  const maxYear = getCurrentYear()
  const rawBirthYear =
    raw?.birth_year !== undefined && raw?.birth_year !== null && raw?.birth_year !== ''
      ? Number(raw.birth_year)
      : null
  const birthYear =
    Number.isInteger(rawBirthYear) && rawBirthYear >= MIN_BIRTH_YEAR && rawBirthYear <= maxYear
      ? rawBirthYear
      : null

  const rawAge =
    raw?.age !== undefined && raw?.age !== null && raw?.age !== '' ? Number(raw.age) : null
  // Ưu tiên `age` từ API hoặc tính từ `birth_year`; nếu hồ sơ cũ thiếu cả 2 thì giữ `null` để hiện nhắc cập nhật
  const computedAge =
    rawAge !== null && Number.isFinite(rawAge)
      ? Math.max(0, Math.min(120, rawAge))
      : computeAgeFromBirthYear(birthYear)

  const sex = SEX_VALUES.includes(raw?.sex) ? raw.sex : null
  const activityLevel = ACTIVITY_LEVEL_VALUES.includes(raw?.activity_level)
    ? raw.activity_level
    : DEFAULT_ACTIVITY_LEVEL

  const isChild =
    computedAge !== null
      ? computedAge < 12
      : raw?.isChild !== undefined
        ? Boolean(raw.isChild)
        : raw?.is_child !== undefined
          ? Boolean(raw.is_child)
          : false
  const isElderly =
    computedAge !== null
      ? !isChild && computedAge >= 60
      : raw?.isElderly !== undefined
        ? Boolean(raw.isElderly && !isChild)
        : raw?.is_elderly !== undefined
          ? Boolean(raw.is_elderly && !isChild)
          : false

  const spiceNum = Number(raw?.spiceLevel ?? raw?.spice_level)
  const resolvedProfileId = raw?.profileId ?? raw?.profile_id ?? null

  return {
    id: raw?.id ?? resolvedProfileId ?? (Date.now() + index),
    profileId: resolvedProfileId,
    profile_id: resolvedProfileId,
    role: raw?.role || 'khac',
    name: String(raw?.name || raw?.profile_name || 'Thành viên').trim() || 'Thành viên',
    birth_year: birthYear,
    age: computedAge,
    sex,
    activity_level: activityLevel,
    isChild,
    isElderly,
    is_child: isChild,
    is_elderly: isElderly,
    spiceLevel: Number.isFinite(spiceNum) ? Math.max(0, Math.min(5, spiceNum)) : 2,
    likes: Array.isArray(raw?.likes) ? raw.likes.filter(Boolean) : [],
    allergies: Array.isArray(raw?.allergies) ? raw.allergies.filter(Boolean) : [],
    cannotEat: Array.isArray(raw?.cannotEat) ? raw.cannotEat.filter(Boolean) : [],
    dislikes: Array.isArray(raw?.dislikes) ? raw.dislikes.filter(Boolean) : [],
    restrictionRefs: Array.isArray(raw?.restrictionRefs) ? raw.restrictionRefs : [],
    avatarPreset: typeof raw?.avatarPreset === 'string' ? raw.avatarPreset : '',
    avatarDataUrl: typeof raw?.avatarDataUrl === 'string' ? raw.avatarDataUrl : '',
  }
}

function loadInitialMembers() {
  try {
    const raw = localStorage.getItem(FAMILY_MEMBERS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((m, idx) => normalizeMemberRecord(m, idx))
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return familyMembers.map((m, idx) => normalizeMemberRecord(m, idx))
}

function loadInitialMealProfile() {
  try {
    const raw = localStorage.getItem(FAMILY_PROFILE_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ...initialMealProfile, ...parsed }
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return initialMealProfile
}

function loadInitialHistory() {
  try {
    const raw = localStorage.getItem(FAMILY_HISTORY_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return initialHistory
}

function loadInitialFamilyMeta() {
  try {
    const raw = localStorage.getItem(FAMILY_META_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return {
          familyName: String(parsed.familyName || ''),
          familyNote: String(parsed.familyNote || ''),
        }
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return { familyName: '', familyNote: '' }
}

function mapEatingProfileToMember(profile, localMatches = []) {
  const existing = localMatches.find(
    m => (m.profileId && m.profileId === profile.profile_id) ||
      m.name.trim().toLowerCase() === String(profile.profile_name || '').trim().toLowerCase()
  )
  const restrictions = Array.isArray(profile.restrictions) ? profile.restrictions : []
  const byType = type => restrictions.filter(r => r.restriction_type === type).map(r => r.ingredient_name).filter(Boolean)

  const mergeTerms = (serverTerms, localTerms) => {
    const map = new Map()
    ;[...serverTerms, ...(Array.isArray(localTerms) ? localTerms : [])].forEach(t => {
      const clean = String(t || '').trim()
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean)
    })
    return Array.from(map.values())
  }

  return normalizeMemberRecord({
    id: existing?.id ?? profile.profile_id,
    profileId: profile.profile_id,
    role: existing?.role || profile.role || (profile.is_child ? 'con-trai' : profile.is_elderly ? 'ong' : 'khac'),
    name: profile.profile_name,
    birth_year: Number.isInteger(profile.birth_year) ? profile.birth_year : (existing?.birth_year ?? null),
    age: typeof profile.age === 'number' && Number.isFinite(profile.age) ? profile.age : (existing?.age ?? null),
    sex: SEX_VALUES.includes(profile.sex) ? profile.sex : (existing?.sex ?? null),
    activity_level: ACTIVITY_LEVEL_VALUES.includes(profile.activity_level)
      ? profile.activity_level
      : (existing?.activity_level ?? DEFAULT_ACTIVITY_LEVEL),
    isChild: Boolean(profile.is_child),
    isElderly: Boolean(profile.is_elderly),
    spiceLevel: profile.spice_level ?? 2,
    likes: existing?.likes || profile.likes || [],
    allergies: mergeTerms(byType(RESTRICTION_TYPES.ALLERGY), existing?.allergies),
    cannotEat: mergeTerms(byType(RESTRICTION_TYPES.CANNOT_EAT), existing?.cannotEat),
    dislikes: mergeTerms(byType(RESTRICTION_TYPES.DISLIKE), existing?.dislikes),
    restrictionRefs: restrictions,
    avatarPreset: existing?.avatarPreset || '',
    avatarDataUrl: existing?.avatarDataUrl || '',
  })
}

async function resolveRestrictionsForMember(member) {
  const groups = [
    { terms: member.allergies || [], type: RESTRICTION_TYPES.ALLERGY },
    { terms: member.cannotEat || [], type: RESTRICTION_TYPES.CANNOT_EAT },
    { terms: member.dislikes || [], type: RESTRICTION_TYPES.DISLIKE },
  ]
  const refLookup = new Map()
  ;(member.restrictionRefs || []).forEach(r => {
    if (r?.ingredient_name && r?.ingredient_id) {
      refLookup.set(r.ingredient_name.trim().toLowerCase(), Number(r.ingredient_id))
    }
  })

  const out = []
  const seenKey = new Set()
  for (const grp of groups) {
    for (const rawTerm of grp.terms) {
      const term = String(rawTerm || '').trim()
      if (!term) continue
      const key = term.toLowerCase()
      let ingId = refLookup.get(key)
      if (!ingId) {
        try {
          const { items } = await ingredientsApi.list({ q: term, limit: 6 })
          const exact = items.find(it => String(it?.ingredient_name || '').trim().toLowerCase() === key)
          const match = exact || items[0]
          if (match?.ingredient_id) ingId = Number(match.ingredient_id)
        } catch {
          // Không tìm thấy nguyên liệu trên CSDL vẫn lưu cục bộ
        }
      }
      if (ingId && !seenKey.has(`${ingId}:${grp.type}`)) {
        seenKey.add(`${ingId}:${grp.type}`)
        out.push({ ingredient_id: ingId, restriction_type: grp.type })
      }
    }
  }
  return out
}

function loadInitialGroceryItems() {
  try {
    const raw = localStorage.getItem(GROCERY_ITEMS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter(it => Array.isArray(it) && String(it[0] || '').trim())
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return initialIngredients
}

function loadInitialGroceryChecked() {
  try {
    const raw = localStorage.getItem(GROCERY_CHECKED_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(Number).filter(n => Number.isInteger(n) && n >= 0))
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return new Set()
}

function createEmptyWeekPlan() {
  return Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: null }))
}

function loadInitialWeekPlansByKey() {
  try {
    const raw = localStorage.getItem(WEEK_PLANS_BY_KEY_STORAGE)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return {}
}

function loadInitialFridgeItems() {
  try {
    const raw = localStorage.getItem(FRIDGE_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.map(x => String(x || '').trim()).filter(Boolean)
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return []
}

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

function loadInitialSavedTimestamps() {
  try {
    const raw = localStorage.getItem(SAVED_TIMESTAMPS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return {}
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
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [lastPlanSavedAt, setLastPlanSavedAt] = useState('')
  const [dishCache, setDishCache] = useState(() => {
    const map = {}
    fallbackDishes.forEach(d => {
      map[d.id] = d
    })
    return map
  })

  const currentWeekKey = useMemo(() => getWeekKey(0), [])
  const [saved, setSaved] = useState(loadInitialSavedIds)
  const [savedTimestamps, setSavedTimestamps] = useState(loadInitialSavedTimestamps)
  const [weekPlan, setWeekPlan] = useState(loadInitialWeekPlanIds)
  const [weekPlansByKey, setWeekPlansByKey] = useState(loadInitialWeekPlansByKey)
  const [fridgeItems, setFridgeItems] = useState(loadInitialFridgeItems)
  const [ingredients, setIngredients] = useState(loadInitialGroceryItems)
  const [checked, setChecked] = useState(loadInitialGroceryChecked)
  const [members, setMembers] = useState(loadInitialMembers)
  const [focusedMemberId, setFocusedMemberId] = useState(null)
  const [mealProfile, setMealProfile] = useState(loadInitialMealProfile)
  const [history, setHistory] = useState(loadInitialHistory)
  const [familyMeta, setFamilyMeta] = useState(loadInitialFamilyMeta)
  const [familySyncStatus, setFamilySyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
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
        prev.every(day =>
          day &&
          MEAL_KEYS.every(k => day[k] == null || idSet.has(day[k]))
        )
      return allValid ? prev : buildWeekPlanIds(items)
    })
  }, [])

  // Nạp danh sách món ăn thật từ Backend PostgreSQL ngay khi khởi động ứng dụng
  const reloadCatalog = useCallback(async () => {
    setCatalogLoading(true)
    setCatalogError('')
    try {
      const res = await recipesApi.list({ page: 1, limit: 60 })
      applyCatalogResult(res)
    } catch {
      setCatalogError('Không thể kết nối máy chủ công thức, đang dùng dữ liệu dự phòng.')
    } finally {
      setCatalogLoading(false)
    }
  }, [applyCatalogResult])

  useEffect(() => {
    let active = true
    recipesApi
      .list({ page: 1, limit: 60 })
      .then(res => {
        if (!active) return
        applyCatalogResult(res)
        setCatalogError('')
        setCatalogLoading(false)
      })
      .catch(() => {
        if (!active) return
        setCatalogError('Chưa kết nối được kho công thức trực tuyến, đang dùng dữ liệu dự phòng.')
        setCatalogLoading(false)
      })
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
      localStorage.setItem(SAVED_TIMESTAMPS_STORAGE_KEY, JSON.stringify(savedTimestamps))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [savedTimestamps])

  useEffect(() => {
    try {
      localStorage.setItem(WEEK_PLAN_STORAGE_KEY, JSON.stringify(weekPlan))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [weekPlan])

  useEffect(() => {
    try {
      localStorage.setItem(WEEK_PLANS_BY_KEY_STORAGE, JSON.stringify(weekPlansByKey))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [weekPlansByKey])

  useEffect(() => {
    try {
      localStorage.setItem(FRIDGE_STORAGE_KEY, JSON.stringify(fridgeItems))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [fridgeItems])

  useEffect(() => {
    try {
      localStorage.setItem(GROCERY_ITEMS_STORAGE_KEY, JSON.stringify(ingredients))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [ingredients])

  useEffect(() => {
    try {
      localStorage.setItem(GROCERY_CHECKED_STORAGE_KEY, JSON.stringify(Array.from(checked)))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [checked])

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [notifications])

  useEffect(() => {
    try {
      localStorage.setItem(FAMILY_MEMBERS_STORAGE_KEY, JSON.stringify(members))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [members])

  useEffect(() => {
    try {
      localStorage.setItem(FAMILY_PROFILE_STORAGE_KEY, JSON.stringify(mealProfile))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [mealProfile])

  useEffect(() => {
    try {
      localStorage.setItem(FAMILY_HISTORY_STORAGE_KEY, JSON.stringify(history))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [history])

  useEffect(() => {
    try {
      localStorage.setItem(FAMILY_META_STORAGE_KEY, JSON.stringify(familyMeta))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [familyMeta])

  // Đồng bộ danh sách hồ sơ ăn uống từ `/api/v1/eating-profiles` khi người dùng đã đăng nhập
  useEffect(() => {
    if (!isAuthenticated) return undefined
    let active = true
    eatingProfilesApi
      .list()
      .then(profiles => {
        if (!active) return
        if (profiles.length > 0) {
          setMembers(prev => profiles.map(p => mapEatingProfileToMember(p, prev)))
        }
        setFamilySyncStatus('synced')
      })
      .catch(() => {
        if (!active) return
        setFamilySyncStatus('local')
      })
    return () => {
      active = false
    }
  }, [isAuthenticated])

  const effectiveFamilySyncStatus = isAuthenticated ? familySyncStatus : 'local'

  // Danh sách hồ sơ cũ còn thiếu năm sinh hoặc giới tính (dùng cho badge và modal nhắc cập nhật Issue #56)
  const incompleteMembers = useMemo(
    () => members.filter(m => isProfileMissingNutrition(m)),
    [members]
  )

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
    if (!Number.isFinite(numId) || numId <= 0) return
    if (dishObj?.id) {
      setDishCache(prev => ({ ...prev, [dishObj.id]: dishObj }))
    }
    const isRemoving = saved.has(numId)
    setSaved(prev => {
      const next = new Set(prev)
      if (isRemoving) next.delete(numId)
      else next.add(numId)
      return next
    })
    setSavedTimestamps(tsPrev => {
      const tsNext = { ...tsPrev }
      if (isRemoving) delete tsNext[numId]
      else tsNext[numId] = Date.now()
      return tsNext
    })
    if (!isRemoving) {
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
  }, [saved, dishCache, catalogDishes, pushNotification])

  /** Danh sách đầy đủ các đối tượng món ăn đã lưu của người dùng kèm thứ tự thời gian lưu. */
  const savedDishes = useMemo(() => {
    return Array.from(saved)
      .map((id, idx) => {
        const dish = dishCache[id] || catalogDishes.find(d => d.id === id)
        if (!dish) return null
        return { ...dish, savedAt: Number(savedTimestamps[id]) || idx + 1 }
      })
      .filter(Boolean)
  }, [saved, savedTimestamps, dishCache, catalogDishes])

  const getPlanForWeek = useCallback(
    (weekKey = currentWeekKey) => {
      if (!weekKey || weekKey === currentWeekKey) return weekPlan
      const stored = weekPlansByKey[weekKey]
      return Array.isArray(stored) && stored.length === 7 ? stored : createEmptyWeekPlan()
    },
    [currentWeekKey, weekPlan, weekPlansByKey]
  )

  const mutateWeekByKey = useCallback(
    (weekKey, updater) => {
      const targetKey = weekKey || currentWeekKey
      const now = new Date()
      const savedStamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      setLastPlanSavedAt(savedStamp)
      if (targetKey === currentWeekKey) {
        setWeekPlan(prev => updater(prev))
      } else {
        setWeekPlansByKey(prev => {
          const base =
            Array.isArray(prev[targetKey]) && prev[targetKey].length === 7
              ? prev[targetKey]
              : createEmptyWeekPlan()
          return { ...prev, [targetKey]: updater(base) }
        })
      }
    },
    [currentWeekKey]
  )

  /** Đổi ngẫu nhiên 1 bữa trong kế hoạch thực đơn tuần (tránh lặp trong tuần và tránh dị ứng gia đình). */
  const swapWeekMeal = useCallback(
    (dayIdx, mealKey, weekKey = currentWeekKey) => {
      mutateWeekByKey(weekKey, prev => {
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
    },
    [catalogDishes, currentWeekKey, members, mutateWeekByKey]
  )

  /** Đặt đích danh một món ăn vào bữa đã chọn trong kế hoạch tuần. */
  const setWeekMeal = useCallback(
    (dayIdx, mealKey, dishId, weekKey = currentWeekKey) => {
      if (!dishId) return
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (next[dayIdx]) {
          next[dayIdx][mealKey] = dishId
        }
        return next
      })
    },
    [currentWeekKey, mutateWeekByKey]
  )

  /** Xóa món khỏi 1 bữa ăn (đặt về trạng thái trống `null`). */
  const removeWeekMeal = useCallback(
    (dayIdx, mealKey, weekKey = currentWeekKey) => {
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (next[dayIdx]) {
          next[dayIdx][mealKey] = null
        }
        return next
      })
    },
    [currentWeekKey, mutateWeekByKey]
  )

  /** Xóa toàn bộ 3 bữa của một ngày. */
  const clearDayMeals = useCallback(
    (dayIdx, weekKey = currentWeekKey) => {
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (next[dayIdx]) {
          next[dayIdx] = { breakfast: null, lunch: null, dinner: null }
        }
        return next
      })
    },
    [currentWeekKey, mutateWeekByKey]
  )

  /** Làm trống thực đơn của tuần đang xem để tự lên từ đầu. */
  const clearWeekMeals = useCallback(
    (weekKey = currentWeekKey) => {
      mutateWeekByKey(weekKey, () => createEmptyWeekPlan())
    },
    [currentWeekKey, mutateWeekByKey]
  )

  /** Gợi ý nhanh 3 bữa cân bằng cho một ngày đang trống hoặc muốn làm mới. */
  const suggestDayMeals = useCallback(
    (dayIdx, weekKey = currentWeekKey) => {
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        const generated = buildWeekPlanIds(catalogDishes, members)
        const usedInOtherDays = new Set()
        next.forEach((d, idx) => {
          if (idx === dayIdx) return
          MEAL_KEYS.forEach(k => {
            if (d?.[k]) usedInOtherDays.add(d[k])
          })
        })
        const safePool = catalogDishes.filter(d => getDishAllergyMatches(d, members).length === 0)
        const working = safePool.length >= 3 ? safePool : catalogDishes
        const pickedFamilies = new Set()
        const dayObj = { ...next[dayIdx] }

        MEAL_KEYS.forEach((k, slotIndex) => {
          const fresh = working.filter(
            d => !usedInOtherDays.has(d.id) && !pickedFamilies.has(dishFamilyKey(d))
          )
          const fallbackCandidate = generated[dayIdx % 7]?.[k] || working[slotIndex % working.length]?.id
          if (fresh.length > 0) {
            const chosen = fresh[Math.floor(Math.random() * fresh.length)]
            dayObj[k] = chosen.id
            usedInOtherDays.add(chosen.id)
            pickedFamilies.add(dishFamilyKey(chosen))
          } else {
            dayObj[k] = fallbackCandidate || null
          }
        })
        next[dayIdx] = dayObj
        return next
      })
    },
    [catalogDishes, currentWeekKey, members, mutateWeekByKey]
  )

  /** Tạo mới toàn bộ kế hoạch 7 ngày × 3 bữa từ kho công thức CSDL. */
  const regenerateWeekPlan = useCallback(
    (weekKey = currentWeekKey) => {
      mutateWeekByKey(weekKey, () => buildWeekPlanIds(catalogDishes, members))
    },
    [catalogDishes, currentWeekKey, members, mutateWeekByKey]
  )

  const toggleFridgeItem = useCallback(rawName => {
    const clean = String(rawName || '').trim()
    if (!clean) return false
    const key = clean.toLowerCase()
    let added = false
    setFridgeItems(prev => {
      const exists = prev.some(item => item.toLowerCase() === key)
      if (exists) {
        return prev.filter(item => item.toLowerCase() !== key)
      }
      added = true
      return [...prev, clean]
    })
    return added
  }, [])

  const addFridgeItem = useCallback(rawName => {
    const clean = String(rawName || '').trim()
    if (!clean) return
    const key = clean.toLowerCase()
    setFridgeItems(prev => (prev.some(item => item.toLowerCase() === key) ? prev : [...prev, clean]))
  }, [])

  const removeFridgeItem = useCallback(rawName => {
    const key = String(rawName || '').trim().toLowerCase()
    setFridgeItems(prev => prev.filter(item => item.toLowerCase() !== key))
  }, [])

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
   * Thêm hàng loạt nguyên liệu của món ăn / thực đơn vào giỏ Đi chợ (tự động lọc trùng & loại trừ đồ sẵn trong tủ lạnh).
   */
  const addBulkIngredients = useCallback(
    rawList => {
      if (!Array.isArray(rawList) || rawList.length === 0) {
        return { addedCount: 0, skippedFromFridge: 0 }
      }
      const fridgeKeys = new Set(fridgeItems.map(f => f.toLowerCase().trim()))
      const existingNames = new Set(ingredients.map(it => String(it[0] || '').toLowerCase().trim()))
      const appended = []
      let skippedFromFridge = 0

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
          const qStr = Number.isFinite(qNum)
            ? (Number.isInteger(qNum) ? String(qNum) : String(Number(qNum.toFixed(2))))
            : ''
          qty = [qStr, entry.unit].filter(Boolean).join(' ') || '1 phần'
          stall = entry.market_stall
        }
        const key = name.toLowerCase()
        if (!name) return
        const inFridge =
          fridgeKeys.has(key) ||
          (key.length >= 3 &&
            Array.from(fridgeKeys).some(fk => fk.length >= 3 && (key.includes(fk) || fk.includes(key))))
        if (inFridge) {
          skippedFromFridge++
          return
        }
        if (!existingNames.has(key)) {
          existingNames.add(key)
          appended.push(stall ? [name, qty, stall] : [name, qty])
        }
      })

      if (appended.length > 0) {
        setIngredients(prev => [...prev, ...appended])
      }
      return { addedCount: appended.length, skippedFromFridge }
    },
    [fridgeItems, ingredients]
  )

  const updateIngredient = useCallback((idx, patch = {}) => {
    setIngredients(prev =>
      prev.map((item, i) => {
        if (i !== idx) return item
        const nextName = patch.name !== undefined ? String(patch.name).trim() || item[0] : item[0]
        const nextQty = patch.qty !== undefined ? String(patch.qty).trim() || '1 phần' : item[1]
        const nextGroup = patch.marketStall !== undefined ? patch.marketStall : item[2]
        return nextGroup ? [nextName, nextQty, nextGroup] : [nextName, nextQty]
      })
    )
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

  const addMember = useCallback(
    data => {
      const created = normalizeMemberRecord({ ...data, id: Date.now() })
      setMembers(prev => [...prev, created])
      pushNotification({
        category: 'family',
        title: `Đã thêm thành viên ${created.name}`,
        message: 'Hồ sơ khẩu vị và dị ứng của gia đình đã được cập nhật cho thực đơn tuần.',
        targetPage: 'family',
        actionLabel: 'Xem gia đình',
      })

      if (isAuthenticated) {
        setFamilySyncStatus('syncing')
        resolveRestrictionsForMember(created)
          .then(restrictions =>
            eatingProfilesApi.create({
              profile_name: created.name,
              role: created.role,
              birth_year: created.birth_year,
              sex: created.sex,
              activity_level: created.activity_level,
              is_child: Boolean(created.isChild),
              is_elderly: Boolean(created.isElderly && !created.isChild),
              spice_level: created.spiceLevel,
              likes: created.likes,
              allergies: created.allergies,
              restrictions,
            })
          )
          .then(savedProfile => {
            setMembers(prev =>
              prev.map(m =>
                m.id === created.id
                  ? normalizeMemberRecord({
                      ...m,
                      profileId: savedProfile?.profile_id ?? m.profileId,
                      birth_year: Number.isInteger(savedProfile?.birth_year) ? savedProfile.birth_year : m.birth_year,
                      age: typeof savedProfile?.age === 'number' ? savedProfile.age : m.age,
                      sex: SEX_VALUES.includes(savedProfile?.sex) ? savedProfile.sex : m.sex,
                      activity_level: ACTIVITY_LEVEL_VALUES.includes(savedProfile?.activity_level)
                        ? savedProfile.activity_level
                        : m.activity_level,
                      isChild: typeof savedProfile?.is_child === 'boolean' ? savedProfile.is_child : m.isChild,
                      isElderly: typeof savedProfile?.is_elderly === 'boolean' ? savedProfile.is_elderly : m.isElderly,
                      restrictionRefs: savedProfile?.restrictions || m.restrictionRefs,
                    })
                  : m
              )
            )
            setFamilySyncStatus('synced')
          })
          .catch(() => {
            setFamilySyncStatus('local')
          })
      }

      return created
    },
    [isAuthenticated, pushNotification]
  )

  const updateMember = useCallback(
    (id, data) => {
      let mergedSnapshot = null
      setMembers(prev =>
        prev.map(m => {
          if (m.id !== id) return m
          mergedSnapshot = normalizeMemberRecord({ ...m, ...data, id: m.id, profileId: m.profileId })
          return mergedSnapshot
        })
      )

      if (isAuthenticated && mergedSnapshot) {
        const target = mergedSnapshot
        setFamilySyncStatus('syncing')
        resolveRestrictionsForMember(target)
          .then(restrictions => {
            const payload = {
              profile_name: target.name,
              role: target.role,
              birth_year: target.birth_year,
              sex: target.sex,
              activity_level: target.activity_level,
              is_child: Boolean(target.isChild),
              is_elderly: Boolean(target.isElderly && !target.isChild),
              spice_level: target.spiceLevel,
              likes: target.likes,
              allergies: target.allergies,
              restrictions,
            }
            return target.profileId
              ? eatingProfilesApi.update(target.profileId, payload)
              : eatingProfilesApi.create(payload)
          })
          .then(savedProfile => {
            setMembers(prev =>
              prev.map(m =>
                m.id === id
                  ? normalizeMemberRecord({
                      ...m,
                      profileId: savedProfile?.profile_id ?? m.profileId,
                      birth_year: Number.isInteger(savedProfile?.birth_year) ? savedProfile.birth_year : m.birth_year,
                      age: typeof savedProfile?.age === 'number' ? savedProfile.age : m.age,
                      sex: SEX_VALUES.includes(savedProfile?.sex) ? savedProfile.sex : m.sex,
                      activity_level: ACTIVITY_LEVEL_VALUES.includes(savedProfile?.activity_level)
                        ? savedProfile.activity_level
                        : m.activity_level,
                      isChild: typeof savedProfile?.is_child === 'boolean' ? savedProfile.is_child : m.isChild,
                      isElderly: typeof savedProfile?.is_elderly === 'boolean' ? savedProfile.is_elderly : m.isElderly,
                      restrictionRefs: savedProfile?.restrictions || m.restrictionRefs,
                    })
                  : m
              )
            )
            setFamilySyncStatus('synced')
          })
          .catch(() => {
            setFamilySyncStatus('local')
          })
      }
    },
    [isAuthenticated]
  )

  /** Cập nhật nhanh một phần trường hồ sơ qua `PATCH /api/v1/eating-profiles/{id}` (tự fallback PUT). */
  const patchMember = useCallback(
    (id, partial) => {
      let mergedSnapshot = null
      setMembers(prev =>
        prev.map(m => {
          if (m.id !== id) return m
          mergedSnapshot = normalizeMemberRecord({ ...m, ...partial, id: m.id, profileId: m.profileId })
          return mergedSnapshot
        })
      )
      if (isAuthenticated && mergedSnapshot?.profileId) {
        setFamilySyncStatus('syncing')
        eatingProfilesApi
          .patch(mergedSnapshot.profileId, partial)
          .then(savedProfile => {
            setMembers(prev =>
              prev.map(m =>
                m.id === id
                  ? normalizeMemberRecord({
                      ...m,
                      birth_year: Number.isInteger(savedProfile?.birth_year) ? savedProfile.birth_year : m.birth_year,
                      age: typeof savedProfile?.age === 'number' ? savedProfile.age : m.age,
                      sex: SEX_VALUES.includes(savedProfile?.sex) ? savedProfile.sex : m.sex,
                      activity_level: ACTIVITY_LEVEL_VALUES.includes(savedProfile?.activity_level)
                        ? savedProfile.activity_level
                        : m.activity_level,
                    })
                  : m
              )
            )
            setFamilySyncStatus('synced')
          })
          .catch(() => setFamilySyncStatus('local'))
      }
    },
    [isAuthenticated]
  )

  const removeMember = useCallback(
    id => {
      let removedProfileId = null
      setMembers(prev => {
        const target = prev.find(m => m.id === id)
        removedProfileId = target?.profileId ?? null
        return prev.filter(m => m.id !== id)
      })

      if (isAuthenticated && removedProfileId) {
        setFamilySyncStatus('syncing')
        eatingProfilesApi
          .remove(removedProfileId)
          .then(() => setFamilySyncStatus('synced'))
          .catch(() => setFamilySyncStatus('local'))
      }
    },
    [isAuthenticated]
  )

  const updateMealProfile = useCallback(patch => {
    setMealProfile(prev => ({ ...prev, ...patch }))
  }, [])

  const updateFamilyMeta = useCallback(patch => {
    setFamilyMeta(prev => ({ ...prev, ...patch }))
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
        catalogLoading,
        catalogError,
        lastPlanSavedAt,
        dishCache,
        registerDishInCache,
        reloadCatalog,
        saved,
        savedDishes,
        toggleSave,
        weekPlan,
        currentWeekKey,
        getPlanForWeek,
        swapWeekMeal,
        setWeekMeal,
        removeWeekMeal,
        clearDayMeals,
        clearWeekMeals,
        suggestDayMeals,
        regenerateWeekPlan,
        fridgeItems,
        toggleFridgeItem,
        addFridgeItem,
        removeFridgeItem,
        ingredients,
        checked,
        checkIngredient,
        addIngredient,
        addBulkIngredients,
        updateIngredient,
        removeIngredient,
        clearChecked,
        members,
        incompleteMembers,
        focusedMemberId,
        setFocusedMemberId,
        addMember,
        updateMember,
        patchMember,
        removeMember,
        mealProfile,
        updateMealProfile,
        familyMeta,
        updateFamilyMeta,
        familySyncStatus: effectiveFamilySyncStatus,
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
