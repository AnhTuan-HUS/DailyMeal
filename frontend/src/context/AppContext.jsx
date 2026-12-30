/**
 * @file context/AppContext.jsx
 * @description Kho quản lý trạng thái nghiệp vụ trung tâm (Global Application State) của DailyMeal:
 * đồng bộ trực tiếp với Backend FastAPI gồm Công thức (`/api/v1/recipes`), Món yêu thích (`/api/v1/favorites`),
 * Thực phẩm tủ lạnh (`/api/v1/available-ingredients`), Sổ đi chợ (`/api/v1/shopping-lists`),
 * Hồ sơ ăn uống gia đình (`/api/v1/eating-profiles`), Thực đơn 7 ngày và Trung tâm thông báo.
 */
import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { initialIngredients, initialMealProfile, initialHistory, dishes as fallbackDishes } from '@/data/dishes'
import {
  recipesApi,
  eatingProfilesApi,
  ingredientsApi,
  favoritesApi,
  availableIngredientsApi,
  shoppingListsApi,
  parseQtyString,
  formatQtyDisplay,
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
import { getSlotDishIds, normalizeMealSlot } from '@/utils/mealPlan'

const AppContext = createContext(null)

const NOTIF_STORAGE_KEY = 'dm_notifications_v1'
const SAVED_STORAGE_KEY = 'dm_saved_recipe_ids_v1'
const SAVED_TIMESTAMPS_STORAGE_KEY = 'dm_saved_recipe_timestamps_v1'
const WEEK_PLAN_STORAGE_KEY = 'dm_week_plan_ids_v1'
const WEEK_PLANS_BY_KEY_STORAGE = 'dm_week_plans_by_key_v1'
const FRIDGE_STORAGE_KEY = 'dm_fridge_items_v1'
const GROCERY_ITEMS_STORAGE_KEY = 'dm_grocery_items_v1'
const GROCERY_CHECKED_STORAGE_KEY = 'dm_grocery_checked_v1'
const ACTIVE_SHOPPING_LIST_KEY = 'dm_active_shopping_list_id_v1'
const AUTO_ADD_FRIDGE_KEY = 'dm_auto_add_to_fridge_v1'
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
  const rawHeight = raw?.heightCm !== undefined && raw?.heightCm !== null && raw?.heightCm !== '' ? Number(raw.heightCm) : null
  const rawWeight = raw?.weightKg !== undefined && raw?.weightKg !== null && raw?.weightKg !== '' ? Number(raw.weightKg) : null

  return {
    id: raw?.id ?? resolvedProfileId ?? (Date.now() + index),
    profileId: resolvedProfileId,
    profile_id: resolvedProfileId,
    role: raw?.role || 'khac',
    relationLabel: typeof raw?.relationLabel === 'string' ? raw.relationLabel.trim() : '',
    name: String(raw?.name || raw?.profile_name || 'Thành viên').trim() || 'Thành viên',
    birth_year: birthYear,
    age: computedAge,
    sex,
    activity_level: activityLevel,
    heightCm: Number.isFinite(rawHeight) && rawHeight > 0 ? Math.round(rawHeight) : null,
    weightKg: Number.isFinite(rawWeight) && rawWeight > 0 ? Math.round(rawWeight * 10) / 10 : null,
    goal: typeof raw?.goal === 'string' ? raw.goal.trim() : '',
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
      if (Array.isArray(parsed)) {
        return parsed.map((m, idx) => normalizeMemberRecord(m, idx))
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  // Khi chưa thiết lập gì, danh sách thành viên bắt đầu trống (0 thành viên)
  return []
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
    relationLabel: existing?.relationLabel || '',
    name: profile.profile_name,
    birth_year: Number.isInteger(profile.birth_year) ? profile.birth_year : (existing?.birth_year ?? null),
    age: typeof profile.age === 'number' && Number.isFinite(profile.age) ? profile.age : (existing?.age ?? null),
    sex: SEX_VALUES.includes(profile.sex) ? profile.sex : (existing?.sex ?? null),
    activity_level: ACTIVITY_LEVEL_VALUES.includes(profile.activity_level)
      ? profile.activity_level
      : (existing?.activity_level ?? DEFAULT_ACTIVITY_LEVEL),
    heightCm: existing?.heightCm ?? null,
    weightKg: existing?.weightKg ?? null,
    goal: existing?.goal || '',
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
  // Tài khoản mới / chưa lên kế hoạch sẽ bắt đầu với thực đơn trống để hiển thị trạng thái chờ gợi ý
  return createEmptyWeekPlan()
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
  const [fridgeRecords, setFridgeRecords] = useState([])
  const [fridgeSyncStatus, setFridgeSyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [favoritesSyncStatus, setFavoritesSyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [shoppingLists, setShoppingLists] = useState([])
  const [activeShoppingListId, setActiveShoppingListId] = useState(() => {
    try {
      const raw = Number(localStorage.getItem(ACTIVE_SHOPPING_LIST_KEY))
      return Number.isInteger(raw) && raw > 0 ? raw : null
    } catch {
      return null
    }
  })
  const [activeShoppingList, setActiveShoppingList] = useState(null)
  const [shoppingSyncStatus, setShoppingSyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [autoAddPurchasedToFridge, setAutoAddPurchasedToFridge] = useState(() => {
    try {
      const raw = localStorage.getItem(AUTO_ADD_FRIDGE_KEY)
      return raw === null ? true : raw === '1'
    } catch {
      return true
    }
  })
  const [ingredients, setIngredients] = useState(loadInitialGroceryItems)
  const [checked, setChecked] = useState(loadInitialGroceryChecked)
  const [members, setMembers] = useState(loadInitialMembers)
  const [focusedMemberId, setFocusedMemberId] = useState(null)
  const [mealProfile, setMealProfile] = useState(loadInitialMealProfile)
  const [history, setHistory] = useState(loadInitialHistory)
  const [familyMeta, setFamilyMeta] = useState(loadInitialFamilyMeta)
  const [familySyncStatus, setFamilySyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [notifications, setNotifications] = useState(loadInitialNotifications)

  // Ref lưu đệm ID nguyên liệu & trạng thái hiện hành để đồng bộ bất đồng bộ không bị lệch closure
  const ingredientIdCacheRef = useRef(new Map())
  const activeShoppingListIdRef = useRef(activeShoppingListId)
  const ingredientsRef = useRef(ingredients)
  const checkedRef = useRef(checked)
  const fridgeRecordsRef = useRef(fridgeRecords)
  const expiryNotifiedRef = useRef(false)

  useEffect(() => {
    activeShoppingListIdRef.current = activeShoppingListId
    try {
      if (activeShoppingListId) localStorage.setItem(ACTIVE_SHOPPING_LIST_KEY, String(activeShoppingListId))
      else localStorage.removeItem(ACTIVE_SHOPPING_LIST_KEY)
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [activeShoppingListId])

  useEffect(() => {
    ingredientsRef.current = ingredients
  }, [ingredients])

  useEffect(() => {
    checkedRef.current = checked
  }, [checked])

  useEffect(() => {
    fridgeRecordsRef.current = fridgeRecords
  }, [fridgeRecords])

  useEffect(() => {
    try {
      localStorage.setItem(AUTO_ADD_FRIDGE_KEY, autoAddPurchasedToFridge ? '1' : '0')
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [autoAddPurchasedToFridge])

  // Khi người dùng mới đăng ký tài khoản, xóa kế hoạch mẫu & danh sách thành viên cũ để bắt đầu trống hoàn toàn
  useEffect(() => {
    function handleNewAccountRegistered() {
      setWeekPlan(createEmptyWeekPlan())
      setWeekPlansByKey({})
      setMembers([])
      try {
        localStorage.removeItem(WEEK_PLAN_STORAGE_KEY)
        localStorage.removeItem(WEEK_PLANS_BY_KEY_STORAGE)
        localStorage.removeItem(FAMILY_MEMBERS_STORAGE_KEY)
      } catch {
        // Bỏ qua lỗi bộ nhớ
      }
    }
    window.addEventListener('dm:new-account-registered', handleNewAccountRegistered)
    return () => window.removeEventListener('dm:new-account-registered', handleNewAccountRegistered)
  }, [])

  /**
   * Tra cứu `ingredient_id` thật trong bảng `ingredient` theo tên nguyên liệu (kèm cache nội bộ).
   * Dùng chung khi thêm vào Tủ lạnh (`/api/v1/available-ingredients`) và Đi chợ (`/api/v1/shopping-lists`).
   */
  const resolveIngredientId = useCallback(async (rawName, knownId = null) => {
    const numKnown = Number(knownId)
    if (Number.isInteger(numKnown) && numKnown > 0) return numKnown

    const clean = String(rawName || '').trim()
    if (!clean) return null
    const key = clean.toLowerCase()
    if (ingredientIdCacheRef.current.has(key)) {
      return ingredientIdCacheRef.current.get(key)
    }

    // Ưu tiên tìm trong tủ lạnh đã đồng bộ trước khi gọi API
    const fromFridge = fridgeRecordsRef.current.find(
      r => String(r?.ingredient_name || '').trim().toLowerCase() === key && r?.ingredient_id
    )
    if (fromFridge?.ingredient_id) {
      ingredientIdCacheRef.current.set(key, Number(fromFridge.ingredient_id))
      return Number(fromFridge.ingredient_id)
    }

    try {
      const { items } = await ingredientsApi.list({ q: clean, limit: 8 })
      if (!Array.isArray(items) || items.length === 0) return null
      const exact = items.find(it => String(it?.ingredient_name || '').trim().toLowerCase() === key)
      const picked = exact || items[0]
      const resolved = Number(picked?.ingredient_id)
      if (Number.isInteger(resolved) && resolved > 0) {
        ingredientIdCacheRef.current.set(key, resolved)
        return resolved
      }
    } catch {
      // Bỏ qua lỗi mạng khi tra cứu ID nguyên liệu
    }
    return null
  }, [])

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
      if (!Array.isArray(prev) || prev.length !== 7) return createEmptyWeekPlan()
      return prev.map(day => {
        if (!day) return { breakfast: null, lunch: null, dinner: null }
        return day
      })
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

  // Tự động tải chi tiết từ `GET /api/v1/recipes/{id}` theo lô nhỏ (6 món/lượt) để tránh nghẽn kết nối
  useEffect(() => {
    const neededIds = new Set(saved)
    if (Array.isArray(weekPlan)) {
      weekPlan.forEach(day => {
        if (!day) return
        MEAL_KEYS.forEach(k => {
          getSlotDishIds(day[k]).forEach(id => neededIds.add(id))
        })
      })
    }
    const missingIds = Array.from(neededIds)
      .filter(id => !dishCache[id])
      .slice(0, 24)
    if (missingIds.length === 0) return undefined

    let active = true
    ;(async () => {
      const batchSize = 6
      for (let i = 0; i < missingIds.length && active; i += batchSize) {
        const chunk = missingIds.slice(i, i + batchSize)
        const results = await Promise.allSettled(chunk.map(id => recipesApi.get(id)))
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
      }
    })()

    return () => {
      active = false
    }
  }, [saved, weekPlan, dishCache])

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
        setMembers(prev => profiles.map(p => mapEatingProfileToMember(p, prev)))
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

  /** Nạp lại danh sách món ăn yêu thích từ Backend `/api/v1/favorites`. */
  const reloadFavorites = useCallback(async () => {
    if (!isAuthenticated) {
      setFavoritesSyncStatus('local')
      return
    }
    setFavoritesSyncStatus('syncing')
    try {
      const { items } = await favoritesApi.list({ page: 1, limit: 100 })
      const nextSaved = new Set()
      const nextTs = {}
      const cached = {}
      items.forEach(item => {
        nextSaved.add(item.recipe_id)
        nextTs[item.recipe_id] = item.savedAt
        if (item.recipe?.id) cached[item.recipe.id] = item.recipe
      })
      setSaved(nextSaved)
      setSavedTimestamps(nextTs)
      if (Object.keys(cached).length > 0) {
        setDishCache(prev => ({ ...prev, ...cached }))
      }
      setFavoritesSyncStatus('synced')
    } catch {
      setFavoritesSyncStatus('local')
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      setFavoritesSyncStatus('local')
      return
    }
    reloadFavorites()
  }, [isAuthenticated, reloadFavorites])

  /** Nạp lại danh sách thực phẩm sẵn có trong tủ lạnh từ Backend `/api/v1/available-ingredients`. */
  const reloadFridge = useCallback(async () => {
    if (!isAuthenticated) {
      setFridgeSyncStatus('local')
      return []
    }
    setFridgeSyncStatus('syncing')
    try {
      const records = await availableIngredientsApi.list()
      setFridgeRecords(records)
      setFridgeItems(records.map(r => r.ingredient_name).filter(Boolean))
      records.forEach(r => {
        if (r.ingredient_name && r.ingredient_id) {
          ingredientIdCacheRef.current.set(r.ingredient_name.toLowerCase(), r.ingredient_id)
        }
      })
      setFridgeSyncStatus('synced')

      // Tạo thông báo nhắc hạn sử dụng 1 lần trong phiên nếu có thực phẩm sắp hết hạn / đã quá hạn
      if (!expiryNotifiedRef.current) {
        const urgent = records.filter(
          r => r.is_expired || (r.days_until_expiry !== null && r.days_until_expiry <= 2)
        )
        if (urgent.length > 0) {
          expiryNotifiedRef.current = true
          const preview = urgent
            .slice(0, 3)
            .map(r => r.ingredient_name)
            .join(', ')
          setNotifications(prev => [
            {
              id: Date.now() + 7,
              category: 'fridge',
              title: `Tủ lạnh có ${urgent.length} thực phẩm cần dùng sớm`,
              message: `${preview}${urgent.length > 3 ? ` và ${urgent.length - 3} loại khác` : ''} sắp hoặc đã đến hạn sử dụng.`,
              time: 'Vừa đồng bộ',
              read: false,
              targetPage: 'shopping',
              actionLabel: 'Mở tủ lạnh',
            },
            ...prev.filter(n => n.id !== 103),
          ])
        }
      }
      return records
    } catch {
      setFridgeSyncStatus('local')
      return []
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      setFridgeSyncStatus('local')
      return
    }
    reloadFridge()
  }, [isAuthenticated, reloadFridge])

  /** Đồng bộ dữ liệu chi tiết một `ShoppingListDetailOut` từ Backend vào trạng thái `ingredients` & `checked`. */
  const hydrateShoppingDetail = useCallback(detail => {
    if (!detail) return
    setActiveShoppingList(detail)
    setActiveShoppingListId(detail.shopping_list_id)
    const serverItems = Array.isArray(detail.items) ? detail.items : []
    const nextTuples = []
    const nextChecked = new Set()
    serverItems.forEach((it, idx) => {
      const name = String(it.ingredient_name || '').trim()
      if (!name) return
      const qtyStr = formatQtyDisplay(it.quantity, it.unit)
      const stall = it.market_stall || 'Khác'
      nextTuples.push([name, qtyStr, stall, Number(it.ingredient_id)])
      if (it.is_purchased) nextChecked.add(idx)
      if (it.ingredient_id) {
        ingredientIdCacheRef.current.set(name.toLowerCase(), Number(it.ingredient_id))
      }
    })
    setIngredients(nextTuples)
    setChecked(nextChecked)
  }, [])

  /** Nạp lại danh sách các đợt đi chợ từ Backend `/api/v1/shopping-lists` và chi tiết đợt đang chọn. */
  const reloadShoppingLists = useCallback(
    async (preferredListId = null) => {
      if (!isAuthenticated) {
        setShoppingSyncStatus('local')
        return null
      }
      setShoppingSyncStatus('syncing')
      try {
        const { items: lists } = await shoppingListsApi.list({ page: 1, limit: 30 })
        setShoppingLists(lists)
        if (lists.length === 0) {
          setActiveShoppingList(null)
          setActiveShoppingListId(null)
          setIngredients([])
          setChecked(new Set())
          setShoppingSyncStatus('synced')
          return null
        }
        const targetId =
          (preferredListId && lists.some(l => l.shopping_list_id === preferredListId) && preferredListId) ||
          (activeShoppingListIdRef.current &&
            lists.some(l => l.shopping_list_id === activeShoppingListIdRef.current) &&
            activeShoppingListIdRef.current) ||
          lists[0].shopping_list_id

        const detail = await shoppingListsApi.get(targetId)
        hydrateShoppingDetail(detail)
        setShoppingSyncStatus('synced')
        return detail
      } catch {
        setShoppingSyncStatus('local')
        return null
      }
    },
    [isAuthenticated, hydrateShoppingDetail]
  )

  useEffect(() => {
    if (!isAuthenticated) {
      setShoppingSyncStatus('local')
      return
    }
    reloadShoppingLists()
  }, [isAuthenticated, reloadShoppingLists])

  /** Đảm bảo người dùng đã có ít nhất một danh sách đi chợ đang hoạt động trên Backend trước khi thêm mặt hàng. */
  const ensureActiveShoppingListId = useCallback(async () => {
    if (!isAuthenticated) return null
    if (activeShoppingListIdRef.current) return activeShoppingListIdRef.current
    try {
      const { items: lists } = await shoppingListsApi.list({ page: 1, limit: 10 })
      if (lists.length > 0) {
        const firstId = lists[0].shopping_list_id
        setShoppingLists(lists)
        setActiveShoppingListId(firstId)
        activeShoppingListIdRef.current = firstId
        return firstId
      }
      const created = await shoppingListsApi.create({ list_name: 'Sổ đi chợ gia đình' })
      if (created?.shopping_list_id) {
        setShoppingLists([created])
        setActiveShoppingListId(created.shopping_list_id)
        activeShoppingListIdRef.current = created.shopping_list_id
        return created.shopping_list_id
      }
    } catch {
      setShoppingSyncStatus('local')
    }
    return null
  }, [isAuthenticated])

  const selectShoppingList = useCallback(
    async listId => {
      if (!isAuthenticated || !listId) return null
      setShoppingSyncStatus('syncing')
      try {
        const detail = await shoppingListsApi.get(listId)
        hydrateShoppingDetail(detail)
        setShoppingSyncStatus('synced')
        return detail
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, hydrateShoppingDetail]
  )

  const createShoppingList = useCallback(
    async listName => {
      if (!isAuthenticated) return null
      setShoppingSyncStatus('syncing')
      try {
        const created = await shoppingListsApi.create({ list_name: listName || 'Sổ đi chợ mới' })
        await reloadShoppingLists(created?.shopping_list_id)
        return created
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, reloadShoppingLists]
  )

  const renameShoppingList = useCallback(
    async (listId, listName) => {
      if (!isAuthenticated || !listId) return null
      setShoppingSyncStatus('syncing')
      try {
        const updated = await shoppingListsApi.update(listId, { list_name: listName })
        await reloadShoppingLists(listId)
        return updated
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, reloadShoppingLists]
  )

  const deleteShoppingList = useCallback(
    async listId => {
      if (!isAuthenticated || !listId) return
      setShoppingSyncStatus('syncing')
      try {
        await shoppingListsApi.remove(listId)
        if (activeShoppingListIdRef.current === listId) {
          activeShoppingListIdRef.current = null
          setActiveShoppingListId(null)
        }
        await reloadShoppingLists()
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, reloadShoppingLists]
  )

  const effectiveFamilySyncStatus = isAuthenticated ? familySyncStatus : 'local'
  const effectiveFridgeSyncStatus = isAuthenticated ? fridgeSyncStatus : 'local'
  const effectiveShoppingSyncStatus = isAuthenticated ? shoppingSyncStatus : 'local'
  const effectiveFavoritesSyncStatus = isAuthenticated ? favoritesSyncStatus : 'local'

  // Danh sách hồ sơ cũ còn thiếu năm sinh hoặc giới tính (dùng cho badge và modal nhắc cập nhật Issue #56)
  const incompleteMembers = useMemo(
    () => members.filter(m => isProfileMissingNutrition(m)),
    [members]
  )

  /**
   * Đăng ký 1 món hoặc 1 danh sách món vào bộ nhớ đệm trong một lần cập nhật duy nhất.
   * Bỏ qua món đã có trong cache nếu bản mới không đầy đủ hơn (tránh clone state & re-render thừa).
   */
  const registerDishInCache = useCallback(input => {
    const list = Array.isArray(input) ? input : [input]
    const valid = list.filter(d => d?.id)
    if (valid.length === 0) return
    setDishCache(prev => {
      let next = null
      for (const dish of valid) {
        const existing = prev[dish.id]
        const incomingHasSteps = Array.isArray(dish.rawSteps) && dish.rawSteps.length > 0
        const existingHasSteps = Array.isArray(existing?.rawSteps) && existing.rawSteps.length > 0
        // Giữ nguyên nếu món đã có trong cache và bản mới không giàu dữ liệu hơn
        if (existing && (existing === dish || (!incomingHasSteps && (existingHasSteps || existing.name === dish.name)))) {
          continue
        }
        if (!next) next = { ...prev }
        next[dish.id] = dish
      }
      return next || prev
    })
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
   * Lưu hoặc bỏ lưu một công thức yêu thích (đồng bộ trực tiếp `POST/DELETE /api/v1/favorites/{id}` khi đã đăng nhập).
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

    if (isAuthenticated) {
      const req = isRemoving ? favoritesApi.remove(numId) : favoritesApi.add(numId)
      req
        .then(res => {
          setFavoritesSyncStatus('synced')
          if (!isRemoving && res?.recipe?.id) {
            setDishCache(prev => ({ ...prev, [res.recipe.id]: res.recipe }))
          }
        })
        .catch(err => {
          // 409 (đã lưu sẵn) hoặc 404 (đã xóa trước đó) vẫn khớp trạng thái hiện tại
          if (err?.status === 409 || err?.status === 404) {
            setFavoritesSyncStatus('synced')
          } else {
            setFavoritesSyncStatus('local')
          }
        })
    }
  }, [saved, dishCache, catalogDishes, pushNotification, isAuthenticated])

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

  /** Đổi ngẫu nhiên 1 món trong bữa (hỗ trợ cả bữa 1 món lẫn đổi đích danh 1 vị trí trong mâm nhiều món). */
  const swapWeekMeal = useCallback(
    (dayIdx, mealKey, weekKey = currentWeekKey, dishIndex = 0) => {
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        const currentEntries = normalizeMealSlot(next[dayIdx]?.[mealKey], mealKey)
        const currentId = currentEntries[dishIndex]?.id ?? currentEntries[0]?.id ?? null
        const usedInWeek = new Set()
        next.forEach(day => {
          MEAL_KEYS.forEach(k => {
            getSlotDishIds(day?.[k]).forEach(id => usedInWeek.add(id))
          })
        })
        const dayFamilies = new Set()
        MEAL_KEYS.forEach(k => {
          getSlotDishIds(next[dayIdx]?.[k]).forEach(id => {
            if (id === currentId) return
            const found = dishCache[id] || catalogDishes.find(d => d.id === id)
            if (found) dayFamilies.add(dishFamilyKey(found))
          })
        })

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
          const pickedId = pool[Math.floor(Math.random() * pool.length)].id
          if (currentEntries.length > 1) {
            next[dayIdx][mealKey] = currentEntries.map((entry, idx) =>
              idx === dishIndex ? { ...entry, id: pickedId } : entry
            )
          } else {
            next[dayIdx][mealKey] = pickedId
          }
        }
        return next
      })
    },
    [catalogDishes, dishCache, currentWeekKey, members, mutateWeekByKey]
  )

  /** Đặt trọn bộ 1 món hoặc nhiều món (`Array<{ id, role }>`) vào một bữa ăn cụ thể trong kế hoạch tuần. */
  const setWeekMeal = useCallback(
    (dayIdx, mealKey, dishOrItems, weekKey = currentWeekKey) => {
      if (dishOrItems === undefined) return
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (!next[dayIdx]) return next
        if (dishOrItems === null) {
          next[dayIdx][mealKey] = null
        } else if (Array.isArray(dishOrItems)) {
          const cleanList = normalizeMealSlot(dishOrItems, mealKey)
          next[dayIdx][mealKey] = cleanList.length > 0 ? cleanList : null
        } else {
          const numId = Number(dishOrItems)
          if (Number.isFinite(numId) && numId > 0) {
            next[dayIdx][mealKey] = numId
          }
        }
        return next
      })
    },
    [currentWeekKey, mutateWeekByKey]
  )

  /** Thêm một món vào bữa ăn (hỗ trợ nhiều món cho cả Bữa sáng, Bữa trưa và Bữa tối). */
  const addDishToWeekMeal = useCallback(
    (dayIdx, mealKey, dishId, role = null, weekKey = currentWeekKey) => {
      const numId = Number(dishId)
      if (!Number.isFinite(numId) || numId <= 0) return
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (!next[dayIdx]) return next
        const existing = normalizeMealSlot(next[dayIdx][mealKey], mealKey)
        if (existing.some(e => e.id === numId)) return next
        const inferredRole =
          mealKey === 'breakfast'
            ? 'breakfast'
            : role || (existing.length === 0 ? 'main' : existing.length === 1 ? 'soup' : 'side')
        next[dayIdx][mealKey] = [...existing, { id: numId, role: inferredRole }]
        return next
      })
    },
    [currentWeekKey, mutateWeekByKey]
  )

  /** Thay thế một món cụ thể theo chỉ số `dishIndex` trong bữa ăn nhiều món. */
  const replaceDishInWeekMeal = useCallback(
    (dayIdx, mealKey, dishIndex, newDishId, weekKey = currentWeekKey) => {
      const numId = Number(newDishId)
      if (!Number.isFinite(numId) || numId <= 0) return
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (!next[dayIdx]) return next
        const existing = normalizeMealSlot(next[dayIdx][mealKey], mealKey)
        if (existing.length === 0) {
          next[dayIdx][mealKey] = [{ id: numId, role: mealKey === 'breakfast' ? 'breakfast' : 'main' }]
          return next
        }
        next[dayIdx][mealKey] = existing.map((entry, idx) =>
          idx === dishIndex ? { ...entry, id: numId } : entry
        )
        return next
      })
    },
    [currentWeekKey, mutateWeekByKey]
  )

  /** Xóa toàn bộ bữa ăn (nếu `dishIndex` bỏ trống) hoặc xóa riêng 1 món theo `dishIndex` trong mâm. */
  const removeWeekMeal = useCallback(
    (dayIdx, mealKey, weekKey = currentWeekKey, dishIndex = null) => {
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (!next[dayIdx]) return next
        if (dishIndex === null || dishIndex === undefined) {
          next[dayIdx][mealKey] = null
          return next
        }
        const existing = normalizeMealSlot(next[dayIdx][mealKey], mealKey)
        const remaining = existing.filter((_, idx) => idx !== dishIndex)
        next[dayIdx][mealKey] = remaining.length > 0 ? remaining : null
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

  /** Thêm hoặc cập nhật một thực phẩm trong tủ lạnh (đồng bộ `POST/PUT /api/v1/available-ingredients`). */
  const addFridgeItem = useCallback(
    (rawName, options = {}) => {
      const clean = String(rawName || '').trim()
      if (!clean) return
      const key = clean.toLowerCase()
      setFridgeItems(prev => (prev.some(item => item.toLowerCase() === key) ? prev : [...prev, clean]))

      if (isAuthenticated) {
        setFridgeSyncStatus('syncing')
        resolveIngredientId(clean, options.ingredient_id)
          .then(async ingId => {
            if (!ingId) {
              setFridgeSyncStatus('local')
              return
            }
            const qty = options.quantity !== undefined ? Number(options.quantity) : 1
            const unit = String(options.unit || 'phần').trim() || 'phần'
            const existing = fridgeRecordsRef.current.find(r => r.ingredient_id === ingId)
            const savedRecord = existing
              ? await availableIngredientsApi.update(ingId, {
                  quantity: qty,
                  unit,
                  ...('expiry_date' in options ? { expiry_date: options.expiry_date } : {}),
                })
              : await availableIngredientsApi.create({
                  ingredient_id: ingId,
                  quantity: qty,
                  unit,
                  expiry_date: options.expiry_date ?? null,
                })
            if (savedRecord) {
              setFridgeRecords(prev => {
                const exists = prev.some(r => r.ingredient_id === savedRecord.ingredient_id)
                return exists
                  ? prev.map(r => (r.ingredient_id === savedRecord.ingredient_id ? savedRecord : r))
                  : [savedRecord, ...prev]
              })
              setFridgeItems(prev => {
                const nameKey = savedRecord.ingredient_name.toLowerCase()
                const filtered = prev.filter(x => x.toLowerCase() !== key && x.toLowerCase() !== nameKey)
                return [savedRecord.ingredient_name, ...filtered]
              })
            }
            setFridgeSyncStatus('synced')
          })
          .catch(() => {
            setFridgeSyncStatus('local')
          })
      }
    },
    [isAuthenticated, resolveIngredientId]
  )

  /** Cập nhật số lượng, đơn vị hoặc hạn sử dụng thực phẩm trong tủ lạnh (`PUT /api/v1/available-ingredients/{id}`). */
  const updateFridgeItem = useCallback(
    async (ingredientId, patch = {}) => {
      const id = Number(ingredientId)
      if (!Number.isInteger(id) || id <= 0) return null
      if (!isAuthenticated) return null
      setFridgeSyncStatus('syncing')
      try {
        const updated = await availableIngredientsApi.update(id, patch)
        if (updated) {
          setFridgeRecords(prev => prev.map(r => (r.ingredient_id === id ? updated : r)))
        }
        setFridgeSyncStatus('synced')
        return updated
      } catch (err) {
        setFridgeSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated]
  )

  /** Xóa thực phẩm khỏi tủ lạnh theo tên hoặc `ingredient_id` (`DELETE /api/v1/available-ingredients/{id}`). */
  const removeFridgeItem = useCallback(
    rawNameOrId => {
      const asNum = Number(rawNameOrId)
      const byId = Number.isInteger(asNum) && asNum > 0
      const targetRecord = byId
        ? fridgeRecordsRef.current.find(r => r.ingredient_id === asNum)
        : fridgeRecordsRef.current.find(
            r => String(r.ingredient_name || '').trim().toLowerCase() === String(rawNameOrId || '').trim().toLowerCase()
          )

      const key = String(targetRecord?.ingredient_name || rawNameOrId || '').trim().toLowerCase()
      setFridgeItems(prev => prev.filter(item => item.toLowerCase() !== key))
      if (targetRecord?.ingredient_id) {
        setFridgeRecords(prev => prev.filter(r => r.ingredient_id !== targetRecord.ingredient_id))
      }

      if (isAuthenticated && (targetRecord?.ingredient_id || byId)) {
        const delId = targetRecord?.ingredient_id || asNum
        availableIngredientsApi
          .remove(delId)
          .then(() => setFridgeSyncStatus('synced'))
          .catch(() => setFridgeSyncStatus('local'))
      }
    },
    [isAuthenticated]
  )

  /** Bật/tắt nhanh trạng thái có sẵn trong tủ lạnh (đồng bộ trực tiếp với `/api/v1/available-ingredients`). */
  const toggleFridgeItem = useCallback(
    (rawName, options = {}) => {
      const clean = String(rawName || '').trim()
      if (!clean) return false
      const key = clean.toLowerCase()
      const exists = fridgeItems.some(item => item.toLowerCase() === key)
      if (exists) {
        removeFridgeItem(clean)
        return false
      }
      addFridgeItem(clean, options)
      return true
    },
    [fridgeItems, addFridgeItem, removeFridgeItem]
  )

  /**
   * Đánh dấu đã mua / chưa mua một nguyên liệu trong giỏ đi chợ.
   * Khi đã đăng nhập: gọi `PATCH /api/v1/shopping-lists/{id}/items/{ingredient_id}/purchase`
   * và tự động làm mới Tủ lạnh nếu bật `autoAddToFridge`.
   */
  const checkIngredient = useCallback(
    (idx, val, options = {}) => {
      const isPurchased = Boolean(val)
      setChecked(prev => {
        const next = new Set(prev)
        if (isPurchased) next.add(idx)
        else next.delete(idx)
        return next
      })

      if (isAuthenticated) {
        const targetTuple = ingredientsRef.current[idx]
        const ingId = Number(targetTuple?.[3])
        const listId = activeShoppingListIdRef.current
        const autoAdd =
          options.autoAddToFridge !== undefined ? Boolean(options.autoAddToFridge) : autoAddPurchasedToFridge
        if (listId && Number.isInteger(ingId) && ingId > 0) {
          shoppingListsApi
            .setPurchaseStatus(listId, ingId, {
              is_purchased: isPurchased,
              auto_add_to_fridge: isPurchased && autoAdd,
            })
            .then(() => {
              setShoppingSyncStatus('synced')
              if (isPurchased && autoAdd) {
                reloadFridge()
              }
            })
            .catch(() => setShoppingSyncStatus('local'))
        }
      }
    },
    [isAuthenticated, autoAddPurchasedToFridge, reloadFridge]
  )

  /** Thêm một nguyên liệu cần mua vào sổ đi chợ (đồng bộ `POST /api/v1/shopping-lists/{id}/items`). */
  const addIngredient = useCallback(
    (name, qty = '1 phần', marketStall, ingredientId = null) => {
      const cleanName = String(name || '').trim()
      if (!cleanName) return
      const tuple = ingredientId
        ? [cleanName, qty, marketStall || 'Khác', Number(ingredientId)]
        : marketStall
          ? [cleanName, qty, marketStall]
          : [cleanName, qty]
      setIngredients(prev => [...prev, tuple])
      pushNotification({
        category: 'shopping',
        title: 'Đã thêm nguyên liệu vào giỏ đi chợ',
        message: `Đã bổ sung "${cleanName}" (${qty}) vào danh sách cần mua.`,
        targetPage: 'shopping',
        actionLabel: 'Xem giỏ đi chợ',
      })

      if (isAuthenticated) {
        setShoppingSyncStatus('syncing')
        Promise.all([ensureActiveShoppingListId(), resolveIngredientId(cleanName, ingredientId)])
          .then(async ([listId, resolvedIngId]) => {
            if (!listId || !resolvedIngId) {
              setShoppingSyncStatus('local')
              return
            }
            const { quantity, unit } = parseQtyString(qty)
            try {
              await shoppingListsApi.addItem(listId, {
                ingredient_id: resolvedIngId,
                quantity,
                unit,
              })
            } catch (err) {
              // Nếu mặt hàng đã có trong danh sách (409), tự động cập nhật số lượng mới
              if (err?.status === 409) {
                await shoppingListsApi.updateItem(listId, resolvedIngId, { quantity, unit })
              } else {
                throw err
              }
            }
            await reloadShoppingLists(listId)
          })
          .catch(() => setShoppingSyncStatus('local'))
      }
    },
    [isAuthenticated, pushNotification, ensureActiveShoppingListId, resolveIngredientId, reloadShoppingLists]
  )

  /**
   * Thêm hàng loạt nguyên liệu của món ăn / thực đơn vào giỏ Đi chợ (tự động lọc trùng, loại trừ đồ tủ lạnh
   * và đồng bộ trực tiếp lên Backend `/api/v1/shopping-lists/{id}/items`).
   */
  const addBulkIngredients = useCallback(
    rawList => {
      if (!Array.isArray(rawList) || rawList.length === 0) {
        return { addedCount: 0, skippedFromFridge: 0 }
      }
      const fridgeKeys = new Set(fridgeItems.map(f => f.toLowerCase().trim()))
      const existingNames = new Set(ingredients.map(it => String(it[0] || '').toLowerCase().trim()))
      const appended = []
      const syncPayloads = []
      let skippedFromFridge = 0

      rawList.forEach(entry => {
        if (!entry) return
        let name = ''
        let qty = '1 phần'
        let stall = undefined
        let ingId = null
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
          if (entry.ingredient_id) ingId = Number(entry.ingredient_id)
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
          appended.push(ingId ? [name, qty, stall || 'Khác', ingId] : stall ? [name, qty, stall] : [name, qty])
          syncPayloads.push({ name, qty, ingId })
        }
      })

      if (appended.length > 0) {
        setIngredients(prev => [...prev, ...appended])
      }

      if (isAuthenticated && syncPayloads.length > 0) {
        setShoppingSyncStatus('syncing')
        ensureActiveShoppingListId()
          .then(async listId => {
            if (!listId) return
            await Promise.allSettled(
              syncPayloads.map(async item => {
                const resolvedId = await resolveIngredientId(item.name, item.ingId)
                if (!resolvedId) return
                const { quantity, unit } = parseQtyString(item.qty)
                try {
                  await shoppingListsApi.addItem(listId, {
                    ingredient_id: resolvedId,
                    quantity,
                    unit,
                  })
                } catch (err) {
                  if (err?.status === 409) {
                    await shoppingListsApi.updateItem(listId, resolvedId, { quantity, unit })
                  }
                }
              })
            )
            await reloadShoppingLists(listId)
          })
          .catch(() => setShoppingSyncStatus('local'))
      }

      return { addedCount: appended.length, skippedFromFridge }
    },
    [fridgeItems, ingredients, isAuthenticated, ensureActiveShoppingListId, resolveIngredientId, reloadShoppingLists]
  )

  /** Chỉnh sửa số lượng / nhóm mặt hàng trong giỏ đi chợ (`PUT /api/v1/shopping-lists/{id}/items/{ingredient_id}`). */
  const updateIngredient = useCallback(
    (idx, patch = {}) => {
      const targetTuple = ingredientsRef.current[idx]
      const nextQtyText = patch.qty !== undefined ? String(patch.qty).trim() || '1 phần' : targetTuple?.[1]
      setIngredients(prev =>
        prev.map((item, i) => {
          if (i !== idx) return item
          const nextName = patch.name !== undefined ? String(patch.name).trim() || item[0] : item[0]
          const nextQty = patch.qty !== undefined ? String(patch.qty).trim() || '1 phần' : item[1]
          const nextGroup = patch.marketStall !== undefined ? patch.marketStall : item[2]
          const ingId = item[3]
          if (ingId) return [nextName, nextQty, nextGroup || 'Khác', ingId]
          return nextGroup ? [nextName, nextQty, nextGroup] : [nextName, nextQty]
        })
      )

      if (isAuthenticated) {
        const listId = activeShoppingListIdRef.current
        const ingId = Number(targetTuple?.[3])
        if (listId && Number.isInteger(ingId) && ingId > 0) {
          const { quantity, unit } = parseQtyString(nextQtyText)
          shoppingListsApi
            .updateItem(listId, ingId, { quantity, unit })
            .then(() => setShoppingSyncStatus('synced'))
            .catch(() => setShoppingSyncStatus('local'))
        }
      }
    },
    [isAuthenticated]
  )

  /** Xóa nguyên liệu khỏi danh sách đi chợ (`DELETE /api/v1/shopping-lists/{id}/items/{ingredient_id}`). */
  const removeIngredient = useCallback(
    idx => {
      const targetTuple = ingredientsRef.current[idx]
      setIngredients(prev => prev.filter((_, i) => i !== idx))
      setChecked(prev => {
        const next = new Set()
        prev.forEach(i => {
          if (i < idx) next.add(i)
          else if (i > idx) next.add(i - 1)
        })
        return next
      })

      if (isAuthenticated) {
        const listId = activeShoppingListIdRef.current
        const ingId = Number(targetTuple?.[3])
        if (listId && Number.isInteger(ingId) && ingId > 0) {
          shoppingListsApi
            .removeItem(listId, ingId)
            .then(() => setShoppingSyncStatus('synced'))
            .catch(() => setShoppingSyncStatus('local'))
        }
      }
    },
    [isAuthenticated]
  )

  /** Dọn sạch toàn bộ các mặt hàng đã đánh dấu mua trong sổ đi chợ (đồng bộ xóa trên Backend). */
  const clearChecked = useCallback(() => {
    const toRemoveIds = []
    ingredientsRef.current.forEach((item, idx) => {
      if (checkedRef.current.has(idx) && Number.isInteger(Number(item?.[3]))) {
        toRemoveIds.push(Number(item[3]))
      }
    })
    setIngredients(prev => prev.filter((_, i) => !checked.has(i)))
    setChecked(new Set())

    if (isAuthenticated && activeShoppingListIdRef.current && toRemoveIds.length > 0) {
      const listId = activeShoppingListIdRef.current
      Promise.allSettled(toRemoveIds.map(ingId => shoppingListsApi.removeItem(listId, ingId)))
        .then(() => reloadShoppingLists(listId))
        .catch(() => setShoppingSyncStatus('local'))
    }
  }, [checked, isAuthenticated, reloadShoppingLists])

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

  /** Ghi nhận ngay một mâm cơm vừa chốt (từ `/api/v1/recommendations/meal-sets/details`) vào lịch sử hiển thị. */
  const recordConfirmedMeal = useCallback(entry => {
    if (!entry) return
    const now = new Date()
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    setHistory(prev => [
      {
        id: `confirmed-${Date.now()}`,
        daysAgo: 0,
        status: 'cooked',
        cookedAt: now.toISOString(),
        cookedTime: timeStr,
        mealKey: entry.mealKey || 'dinner',
        dishId: entry.dishes?.[0]?.id ?? null,
        dishes: entry.dishes || [],
        totalKcal: Number(entry.totalKcal) || 1200,
        estimatedPrice: Number(entry.estimatedPrice) || 0,
        tag: entry.tag || 'Đã chốt',
      },
      ...prev,
    ])
  }, [])

  // Ghi nhớ object context để tránh kích hoạt re-render dây chuyền khi Provider render lại không đổi dữ liệu
  const contextValue = useMemo(
    () => ({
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
      reloadFavorites,
      favoritesSyncStatus: effectiveFavoritesSyncStatus,
      weekPlan,
      currentWeekKey,
      getPlanForWeek,
      swapWeekMeal,
      setWeekMeal,
      addDishToWeekMeal,
      replaceDishInWeekMeal,
      removeWeekMeal,
      clearDayMeals,
      clearWeekMeals,
      suggestDayMeals,
      regenerateWeekPlan,
      fridgeItems,
      fridgeRecords,
      fridgeSyncStatus: effectiveFridgeSyncStatus,
      reloadFridge,
      toggleFridgeItem,
      addFridgeItem,
      updateFridgeItem,
      removeFridgeItem,
      shoppingLists,
      activeShoppingListId,
      activeShoppingList,
      shoppingSyncStatus: effectiveShoppingSyncStatus,
      autoAddPurchasedToFridge,
      setAutoAddPurchasedToFridge,
      reloadShoppingLists,
      selectShoppingList,
      createShoppingList,
      renameShoppingList,
      deleteShoppingList,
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
      recordConfirmedMeal,
      notifications,
      pushNotification,
      markNotificationRead,
      markAllNotificationsRead,
      removeNotification,
      clearAllNotifications,
      resetNotifications,
    }),
    [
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
      reloadFavorites,
      effectiveFavoritesSyncStatus,
      weekPlan,
      currentWeekKey,
      getPlanForWeek,
      swapWeekMeal,
      setWeekMeal,
      addDishToWeekMeal,
      replaceDishInWeekMeal,
      removeWeekMeal,
      clearDayMeals,
      clearWeekMeals,
      suggestDayMeals,
      regenerateWeekPlan,
      fridgeItems,
      fridgeRecords,
      effectiveFridgeSyncStatus,
      reloadFridge,
      toggleFridgeItem,
      addFridgeItem,
      updateFridgeItem,
      removeFridgeItem,
      shoppingLists,
      activeShoppingListId,
      activeShoppingList,
      effectiveShoppingSyncStatus,
      autoAddPurchasedToFridge,
      setAutoAddPurchasedToFridge,
      reloadShoppingLists,
      selectShoppingList,
      createShoppingList,
      renameShoppingList,
      deleteShoppingList,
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
      effectiveFamilySyncStatus,
      history,
      setHistoryStatus,
      recordConfirmedMeal,
      notifications,
      pushNotification,
      markNotificationRead,
      markAllNotificationsRead,
      removeNotification,
      clearAllNotifications,
      resetNotifications,
    ]
  )

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  )
}

// oxlint-disable-next-line react/only-export-components
export function useApp() {
  return useContext(AppContext)
}
