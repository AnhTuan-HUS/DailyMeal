/**
 * @file context/FamilyPlanContext.jsx
 * @description Context chuyên biệt quản lý Kho công thức (`/api/v1/recipes`), Món yêu thích
 * (`/api/v1/favorites`), Thực đơn 7 ngày, Hồ sơ ăn uống gia đình (`/api/v1/eating-profiles`)
 * và Lịch sử mâm cơm. Cô lập dữ liệu cục bộ theo `userScope` (`user_id`).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { initialMealProfile, initialHistory, dishes as fallbackDishes } from '@/data/dishes'
import {
  recipesApi,
  eatingProfilesApi,
  ingredientsApi,
  favoritesApi,
  mealHistoryApi,
  mealPlansApi,
  buildMealPlanSlotPayload,
  mapPlanSlotItemToLiteDish,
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
import { getWeekKey, getLocalDateStr, getCalendarDateForWeekDay, getWeekKeyAndDayIndex } from '@/utils/date'
import { clampServings } from '@/utils/servings'
import { getSlotDishIds, normalizeMealSlot } from '@/utils/mealPlan'
import { getScopedStorageKey, getUserScopeId } from '@/utils/userStorage'

const FamilyPlanContext = createContext(null)

const SAVED_STORAGE_KEY = 'dm_saved_recipe_ids_v1'
const SAVED_TIMESTAMPS_STORAGE_KEY = 'dm_saved_recipe_timestamps_v1'
const WEEK_PLAN_STORAGE_KEY = 'dm_week_plan_ids_v1'
const WEEK_PLANS_BY_KEY_STORAGE = 'dm_week_plans_by_key_v1'
const PLAN_SERVINGS_STORAGE_KEY = 'dm_plan_servings_v1'
const MEAL_PLAN_MIGRATED_KEY = 'dm_meal_plan_migrated_v1'
const FAMILY_MEMBERS_STORAGE_KEY = 'dm_family_members_v1'
const FAMILY_PROFILE_STORAGE_KEY = 'dm_family_meal_profile_v1'
const FAMILY_HISTORY_STORAGE_KEY = 'dm_family_history_v1'
const FAMILY_META_STORAGE_KEY = 'dm_family_meta_v1'
const SYNCED_PAST_MEALS_STORAGE_KEY = 'dm_synced_past_meals_v1'
const MEAL_KEYS = ['breakfast', 'lunch', 'dinner']
const ARCHIVE_MEAL_META = {
  breakfast: { label: 'Bữa sáng', hour: '07:30:00' },
  lunch: { label: 'Bữa trưa', hour: '12:00:00' },
  dinner: { label: 'Bữa tối', hour: '18:30:00' },
}

/**
 * Chuẩn hóa bản ghi thành viên gia đình thống nhất giữa UI và đặc tả dinh dưỡng RDA (`birth_year`, `age`, `sex`, `activity_level`).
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

function loadInitialMembers(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(FAMILY_MEMBERS_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.map((m, idx) => normalizeMemberRecord(m, idx))
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return []
}

function loadInitialMealProfile(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(FAMILY_PROFILE_STORAGE_KEY, scope))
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

function loadInitialHistory(scope, isAuth) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(FAMILY_HISTORY_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return isAuth ? [] : initialHistory
}

function loadInitialFamilyMeta(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(FAMILY_META_STORAGE_KEY, scope))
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
    m =>
      (m.profileId && m.profileId === profile.profile_id) ||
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

function createEmptyWeekPlan() {
  return Array.from({ length: 7 }, () => ({ breakfast: null, lunch: null, dinner: null }))
}

/** Kiểm tra một ngày trong thực đơn có ít nhất 1 món ăn ở Sáng / Trưa / Tối hay không. */
function hasAnyDishInDay(dayObj) {
  if (!dayObj || typeof dayObj !== 'object') return false
  return MEAL_KEYS.some(k => getSlotDishIds(dayObj[k]).length > 0)
}

function loadInitialWeekPlansByKey(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(WEEK_PLANS_BY_KEY_STORAGE, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return {}
}

/** Đọc bản đồ số người ăn tùy chỉnh theo từng ngày (`YYYY-MM-DD -> 1..20`) gắn riêng cho tài khoản. */
function loadInitialServingsByDate(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(PLAN_SERVINGS_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const clean = {}
        Object.entries(parsed).forEach(([k, v]) => {
          const num = Number(v)
          if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(num) && num >= 1 && num <= 20) {
            clean[k] = Math.round(num)
          }
        })
        return clean
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return {}
}

function loadInitialSavedIds(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(SAVED_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(Number).filter(n => Number.isFinite(n) && n > 0))
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return new Set()
}

function loadInitialSavedTimestamps(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(SAVED_TIMESTAMPS_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return {}
}

function dishFamilyKey(dish) {
  return String(dish?.name || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ')
}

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

function loadInitialWeekPlanIds(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(WEEK_PLAN_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length === 7) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return createEmptyWeekPlan()
}

/**
 * Provider quản lý Kho công thức, Món yêu thích, Thực đơn tuần, Gia đình và Lịch sử mâm cơm.
 *
 * @param {{ children: import('react').ReactNode }} props
 * @returns {JSX.Element}
 */
export function FamilyPlanProvider({ children }) {
  const { user, isAuthenticated } = useAuth()
  const userScope = getUserScopeId(user)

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

  // Ngày hiện tại (YYYY-MM-DD) tự động cập nhật ngay sau 00:00 (12h đêm) hoặc khi quay lại tab
  const [todayDateStr, setTodayDateStr] = useState(() => getLocalDateStr(new Date()))
  useEffect(() => {
    let timerId = null
    const syncToday = () => {
      const latest = getLocalDateStr(new Date())
      setTodayDateStr(prev => (prev === latest ? prev : latest))
    }
    const scheduleNextMidnight = () => {
      const now = new Date()
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        2
      )
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime())
      timerId = window.setTimeout(() => {
        syncToday()
        scheduleNextMidnight()
      }, delayMs)
    }
    scheduleNextMidnight()
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') syncToday()
    }
    window.addEventListener('focus', syncToday)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    return () => {
      if (timerId) window.clearTimeout(timerId)
      window.removeEventListener('focus', syncToday)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
    }
  }, [])

  const currentWeekKey = useMemo(() => {
    // Re-evaluate tuần hiện tại mỗi khi đồng hồ qua 00:00 sang ngày mới
    void todayDateStr
    return getWeekKey(0)
  }, [todayDateStr])
  const [saved, setSaved] = useState(() => loadInitialSavedIds(userScope))
  const [savedTimestamps, setSavedTimestamps] = useState(() => loadInitialSavedTimestamps(userScope))
  const [favoritesSyncStatus, setFavoritesSyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [weekPlan, setWeekPlan] = useState(() => loadInitialWeekPlanIds(userScope))
  const [weekPlansByKey, setWeekPlansByKey] = useState(() => loadInitialWeekPlansByKey(userScope))
  const [servingsByDate, setServingsByDate] = useState(() => loadInitialServingsByDate(userScope))
  const [mealPlanSyncStatus, setMealPlanSyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [members, setMembers] = useState(() => loadInitialMembers(userScope))
  const [focusedMemberId, setFocusedMemberId] = useState(null)
  const [mealProfile, setMealProfile] = useState(() => loadInitialMealProfile(userScope))
  const [history, setHistory] = useState(() => loadInitialHistory(userScope, isAuthenticated))
  const [familyMeta, setFamilyMeta] = useState(() => loadInitialFamilyMeta(userScope))
  const [familySyncStatus, setFamilySyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))

  // Ref giữ bản chụp mới nhất để các hàm đồng bộ bất đồng bộ với `/api/v1/meal-plans` không bị lệch closure
  const weekPlanRef = useRef(weekPlan)
  const weekPlansByKeyRef = useRef(weekPlansByKey)
  const servingsByDateRef = useRef(servingsByDate)
  const defaultFamilyServingsRef = useRef(1)
  const loadedWeeksRef = useRef(new Set())
  const fetchedFullDishIdsRef = useRef(new Set())

  useEffect(() => {
    weekPlanRef.current = weekPlan
  }, [weekPlan])

  useEffect(() => {
    weekPlansByKeyRef.current = weekPlansByKey
  }, [weekPlansByKey])

  useEffect(() => {
    servingsByDateRef.current = servingsByDate
  }, [servingsByDate])

  useEffect(() => {
    defaultFamilyServingsRef.current = clampServings(members?.length || 1, 1)
  }, [members])

  useEffect(() => {
    loadedWeeksRef.current = new Set()
  }, [userScope, isAuthenticated])

  // Xóa sạch kế hoạch, thành viên và lịch sử mẫu khi người dùng mới đăng ký tài khoản
  useEffect(() => {
    function handleNewAccountRegistered() {
      setWeekPlan(createEmptyWeekPlan())
      setWeekPlansByKey({})
      setServingsByDate({})
      setMembers([])
      setHistory([])
      try {
        localStorage.removeItem(getScopedStorageKey(WEEK_PLAN_STORAGE_KEY, userScope))
        localStorage.removeItem(getScopedStorageKey(WEEK_PLANS_BY_KEY_STORAGE, userScope))
        localStorage.removeItem(getScopedStorageKey(PLAN_SERVINGS_STORAGE_KEY, userScope))
        localStorage.removeItem(getScopedStorageKey(FAMILY_MEMBERS_STORAGE_KEY, userScope))
        localStorage.removeItem(getScopedStorageKey(FAMILY_HISTORY_STORAGE_KEY, userScope))
      } catch {
        // Bỏ qua lỗi bộ nhớ
      }
    }
    window.addEventListener('dm:new-account-registered', handleNewAccountRegistered)
    return () => window.removeEventListener('dm:new-account-registered', handleNewAccountRegistered)
  }, [userScope])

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

  // Tự động tải chi tiết theo lô nhỏ (6 món/lượt) cho toàn bộ món nằm trong thực đơn các tuần và món đã lưu
  // (ưu tiên thực đơn tuần hiện tại trước để không bị ẩn món sau khi đăng xuất & đăng nhập lại)
  useEffect(() => {
    const neededIds = new Set()
    const collectPlanIds = plan => {
      if (!Array.isArray(plan)) return
      plan.forEach(day => {
        if (!day) return
        MEAL_KEYS.forEach(k => {
          getSlotDishIds(day[k]).forEach(id => {
            const num = Number(id)
            if (Number.isInteger(num) && num > 0) neededIds.add(num)
          })
        })
      })
    }
    // 1. Ưu tiên tuyệt đối các món đang hiển thị trong tuần hiện tại
    collectPlanIds(weekPlan)
    // 2. Tiếp theo là các tuần khác đã nạp trong bộ nhớ
    if (weekPlansByKey && typeof weekPlansByKey === 'object') {
      Object.values(weekPlansByKey).forEach(collectPlanIds)
    }
    // 3. Sau cùng mới tới danh sách món đã lưu
    saved.forEach(id => {
      const num = Number(id)
      if (Number.isInteger(num) && num > 0) neededIds.add(num)
    })

    const missingIds = Array.from(neededIds).filter(
      id => (!dishCache[id] || dishCache[id]._isLitePlanItem) && !fetchedFullDishIdsRef.current.has(id)
    )
    if (missingIds.length === 0) return undefined

    let active = true
    ;(async () => {
      const batchSize = 6
      for (let i = 0; i < missingIds.length && active; i += batchSize) {
        const chunk = missingIds.slice(i, i + batchSize)
        chunk.forEach(id => fetchedFullDishIdsRef.current.add(id))
        const results = await Promise.allSettled(chunk.map(id => recipesApi.get(id)))
        if (!active) return
        const fetched = []
        results.forEach((r, idx) => {
          const reqId = chunk[idx]
          if (r.status === 'fulfilled' && r.value?.id) {
            fetched.push(r.value)
          } else if (r.status === 'rejected' && r.reason?.status !== 404) {
            // Lỗi mạng tạm thời: gỡ cờ để lần render sau có thể thử tải lại thay vì ẩn món vĩnh viễn
            fetchedFullDishIdsRef.current.delete(reqId)
          }
        })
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
  }, [saved, weekPlan, weekPlansByKey, dishCache])

  // Đồng bộ các khóa lưu trữ cục bộ theo đúng tài khoản
  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(SAVED_STORAGE_KEY, userScope), JSON.stringify(Array.from(saved)))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [saved, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(SAVED_TIMESTAMPS_STORAGE_KEY, userScope), JSON.stringify(savedTimestamps))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [savedTimestamps, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(WEEK_PLAN_STORAGE_KEY, userScope), JSON.stringify(weekPlan))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [weekPlan, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(WEEK_PLANS_BY_KEY_STORAGE, userScope), JSON.stringify(weekPlansByKey))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [weekPlansByKey, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(FAMILY_MEMBERS_STORAGE_KEY, userScope), JSON.stringify(members))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [members, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(FAMILY_PROFILE_STORAGE_KEY, userScope), JSON.stringify(mealProfile))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [mealProfile, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(FAMILY_HISTORY_STORAGE_KEY, userScope), JSON.stringify(history))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [history, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(FAMILY_META_STORAGE_KEY, userScope), JSON.stringify(familyMeta))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [familyMeta, userScope])

  // Đồng bộ hồ sơ ăn uống từ `/api/v1/eating-profiles`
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
    if (!isAuthenticated) return undefined
    let active = true
    ;(async () => {
      try {
        const { items } = await favoritesApi.list({ page: 1, limit: 100 })
        if (!active) return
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
        if (!active) return
        setFavoritesSyncStatus('local')
      }
    })()
    return () => {
      active = false
    }
  }, [isAuthenticated])

  /**
   * Nạp dữ liệu thực đơn từ phản hồi `MealPlanRangeOut` của Backend (`/api/v1/meal-plans`)
   * vào state cục bộ (`weekPlan`, `weekPlansByKey`, `servingsByDate`) và gieo thông tin món rút gọn vào `dishCache`.
   */
  const hydrateServerMealPlanRange = useCallback(
    (rangeData, coveredWeekKeys = []) => {
      const weekBuckets = {}
      coveredWeekKeys.forEach(wk => {
        if (wk) weekBuckets[wk] = createEmptyWeekPlan()
      })

      const servingsUpdates = {}
      const liteDishes = []

      ;(rangeData?.days || []).forEach(dayOut => {
        const dateStr = String(dayOut?.plan_date || '').slice(0, 10)
        const mapped = getWeekKeyAndDayIndex(dateStr)
        if (!mapped) return
        const { weekKey: wk, dayIdx } = mapped
        if (!weekBuckets[wk]) weekBuckets[wk] = createEmptyWeekPlan()

        const daySlots = { breakfast: null, lunch: null, dinner: null }
        MEAL_KEYS.forEach(mealKey => {
          const slotItems = Array.isArray(dayOut[mealKey]) ? dayOut[mealKey] : []
          if (slotItems.length > 0) {
            daySlots[mealKey] = slotItems.map(it => ({
              id: Number(it.recipe_id),
              role: it.dish_role || (mealKey === 'breakfast' ? 'breakfast' : 'main'),
            }))
            slotItems.forEach(it => {
              const lite = mapPlanSlotItemToLiteDish(it)
              if (lite) liteDishes.push(lite)
            })
          }
        })

        weekBuckets[wk][dayIdx] = daySlots
        if (Number.isFinite(Number(dayOut?.servings)) && Number(dayOut.servings) >= 1) {
          servingsUpdates[dateStr] = clampServings(dayOut.servings, 1)
        }
      })

      if (liteDishes.length > 0) {
        setDishCache(prev => {
          let next = null
          liteDishes.forEach(d => {
            if (!prev[d.id]) {
              if (!next) next = { ...prev }
              next[d.id] = d
            }
          })
          return next || prev
        })
      }

      if (weekBuckets[currentWeekKey]) {
        weekPlanRef.current = weekBuckets[currentWeekKey]
        setWeekPlan(weekBuckets[currentWeekKey])
      }

      const otherWeeks = Object.entries(weekBuckets).filter(([wk]) => wk !== currentWeekKey)
      if (otherWeeks.length > 0) {
        setWeekPlansByKey(prev => {
          const next = { ...prev }
          otherWeeks.forEach(([wk, days]) => {
            next[wk] = days
          })
          weekPlansByKeyRef.current = next
          return next
        })
      }

      if (Object.keys(servingsUpdates).length > 0) {
        setServingsByDate(prev => {
          const next = { ...prev, ...servingsUpdates }
          servingsByDateRef.current = next
          return next
        })
      }

      coveredWeekKeys.forEach(wk => {
        if (wk) loadedWeeksRef.current.add(wk)
      })
    },
    [currentWeekKey]
  )

  /** Đọc số người ăn hiệu lực cho một ngày từ ref mới nhất (ưu tiên tùy chỉnh riêng, fallback số thành viên gia đình). */
  const getEffectiveServingsSync = useCallback(dateKey => {
    const key = String(dateKey || '').trim()
    const stored = Number(servingsByDateRef.current?.[key])
    if (key && Number.isFinite(stored) && stored >= 1) {
      return clampServings(stored, 1)
    }
    return defaultFamilyServingsRef.current || 1
  }, [])

  /** Đồng bộ 1 ngày (hoặc 1 bữa cụ thể trong ngày) lên `/api/v1/meal-plans/days/{plan_date}`. */
  const syncDayToBackend = useCallback(
    (weekKey, dayIdx, nextDayObj, options = {}) => {
      if (!isAuthenticated) return
      const planDate = getCalendarDateForWeekDay(weekKey || currentWeekKey, dayIdx)
      if (!planDate) return

      const servingsVal =
        options.servingsOverride !== undefined && options.servingsOverride !== null
          ? clampServings(options.servingsOverride, 1)
          : getEffectiveServingsSync(planDate)

      setMealPlanSyncStatus('syncing')
      const req = options.onlyMealKey
        ? (() => {
            const slotItems = buildMealPlanSlotPayload(nextDayObj?.[options.onlyMealKey], options.onlyMealKey)
            if (slotItems.length === 0) {
              return mealPlansApi.deleteDay(planDate, options.onlyMealKey)
            }
            return mealPlansApi.upsertDay(planDate, {
              servings: servingsVal,
              [options.onlyMealKey]: nextDayObj[options.onlyMealKey],
            })
          })()
        : hasAnyDishInDay(nextDayObj)
          ? mealPlansApi.upsertDay(planDate, {
              servings: servingsVal,
              breakfast: nextDayObj?.breakfast ?? [],
              lunch: nextDayObj?.lunch ?? [],
              dinner: nextDayObj?.dinner ?? [],
            })
          : mealPlansApi.deleteDay(planDate)

      req
        .then(() => setMealPlanSyncStatus('synced'))
        .catch(() => setMealPlanSyncStatus('local'))
    },
    [isAuthenticated, currentWeekKey, getEffectiveServingsSync]
  )

  /** Đồng bộ trọn bộ 7 ngày của 1 tuần lên `PUT /api/v1/meal-plans/week` trong 1 transaction. */
  const syncWeekToBackend = useCallback(
    (weekKey, nextDaysArray, servingsOverride = null) => {
      if (!isAuthenticated) return
      const targetWeek = weekKey || currentWeekKey
      const toDate = getCalendarDateForWeekDay(targetWeek, 6)
      if (!targetWeek || !toDate) return

      const daysPayload = []
      ;(Array.isArray(nextDaysArray) ? nextDaysArray : []).forEach((dayObj, dIdx) => {
        if (!hasAnyDishInDay(dayObj)) return
        const planDate = getCalendarDateForWeekDay(targetWeek, dIdx)
        if (!planDate) return
        const dayServ =
          servingsOverride !== undefined && servingsOverride !== null
            ? clampServings(servingsOverride, 1)
            : getEffectiveServingsSync(planDate)
        daysPayload.push({
          plan_date: planDate,
          servings: dayServ,
          breakfast: dayObj?.breakfast ?? [],
          lunch: dayObj?.lunch ?? [],
          dinner: dayObj?.dinner ?? [],
        })
      })

      setMealPlanSyncStatus('syncing')
      mealPlansApi
        .upsertWeek({
          fromDate: targetWeek,
          toDate,
          replaceRange: true,
          days: daysPayload,
        })
        .then(() => setMealPlanSyncStatus('synced'))
        .catch(() => setMealPlanSyncStatus('local'))
    },
    [isAuthenticated, currentWeekKey, getEffectiveServingsSync]
  )

  /**
   * Tải thực đơn 1 tuần bất kỳ từ Backend (`/api/v1/meal-plans`) khi người dùng chuyển tuần trên `PlanPage`.
   * Bỏ qua nếu tuần đó đã được nạp sẵn trong phiên hiện tại (trừ khi truyền `force: true`).
   */
  const loadWeekPlan = useCallback(
    async (weekKey, { force = false } = {}) => {
      if (!isAuthenticated || !weekKey) return null
      if (!force && loadedWeeksRef.current.has(weekKey)) return null
      const toDate = getCalendarDateForWeekDay(weekKey, 6)
      if (!toDate) return null

      loadedWeeksRef.current.add(weekKey)
      setMealPlanSyncStatus('syncing')
      try {
        const res = await mealPlansApi.getRange({ fromDate: weekKey, toDate })
        hydrateServerMealPlanRange(res, [weekKey])
        setMealPlanSyncStatus('synced')
        return res
      } catch {
        loadedWeeksRef.current.delete(weekKey)
        setMealPlanSyncStatus('local')
        return null
      }
    },
    [isAuthenticated, hydrateServerMealPlanRange]
  )

  // Khởi nạp 3 tuần liên tiếp (Tuần trước · Tuần hiện tại · Tuần sau = 21 ngày) từ PostgreSQL ngay khi đăng nhập
  useEffect(() => {
    if (!isAuthenticated) {
      setMealPlanSyncStatus('local')
      return undefined
    }
    let active = true
    const prevWeekKey = getWeekKey(-1)
    const nextWeekKey = getWeekKey(1)
    const coveredWeeks = [prevWeekKey, currentWeekKey, nextWeekKey]
    const toDate = getCalendarDateForWeekDay(nextWeekKey, 6)
    const migratedStorageKey = getScopedStorageKey(MEAL_PLAN_MIGRATED_KEY, userScope)

    setMealPlanSyncStatus('syncing')
    ;(async () => {
      try {
        const rangeRes = await mealPlansApi.getRange({ fromDate: prevWeekKey, toDate })
        if (!active) return

        let alreadyMigrated = false
        try {
          alreadyMigrated = localStorage.getItem(migratedStorageKey) === '1'
        } catch {
          alreadyMigrated = false
        }

        // Di trú 1 lần duy nhất nếu tài khoản từng có thực đơn cục bộ trước khi Backend mở bảng `meal_plan`
        if (rangeRes.days.length === 0 && !alreadyMigrated) {
          const localCurrent = weekPlanRef.current
          const hasLocalCurrent = Array.isArray(localCurrent) && localCurrent.some(hasAnyDishInDay)
          if (hasLocalCurrent) {
            const curSunday = getCalendarDateForWeekDay(currentWeekKey, 6)
            const daysPayload = []
            localCurrent.forEach((dayObj, dIdx) => {
              if (!hasAnyDishInDay(dayObj)) return
              const planDate = getCalendarDateForWeekDay(currentWeekKey, dIdx)
              if (!planDate) return
              daysPayload.push({
                plan_date: planDate,
                servings: getEffectiveServingsSync(planDate),
                breakfast: dayObj?.breakfast ?? [],
                lunch: dayObj?.lunch ?? [],
                dinner: dayObj?.dinner ?? [],
              })
            })
            if (curSunday && daysPayload.length > 0) {
              const pushed = await mealPlansApi
                .upsertWeek({
                  fromDate: currentWeekKey,
                  toDate: curSunday,
                  replaceRange: true,
                  days: daysPayload,
                })
                .catch(() => null)
              if (!active) return
              try {
                localStorage.setItem(migratedStorageKey, '1')
              } catch {
                // Bỏ qua lỗi bộ nhớ
              }
              if (pushed) {
                hydrateServerMealPlanRange(pushed, [currentWeekKey])
                loadedWeeksRef.current.add(prevWeekKey)
                loadedWeeksRef.current.add(nextWeekKey)
                setMealPlanSyncStatus('synced')
                return
              }
            }
          }
        }

        try {
          localStorage.setItem(migratedStorageKey, '1')
        } catch {
          // Bỏ qua lỗi bộ nhớ
        }
        hydrateServerMealPlanRange(rangeRes, coveredWeeks)
        setMealPlanSyncStatus('synced')
      } catch {
        if (!active) return
        setMealPlanSyncStatus('local')
      }
    })()

    return () => {
      active = false
    }
  }, [isAuthenticated, userScope, currentWeekKey, hydrateServerMealPlanRange, getEffectiveServingsSync])

  // Tự động lưu các bữa thuộc NGÀY ĐÃ QUA (sau 00:00 / 12h đêm của ngày đó: dateStr < todayDateStr),
  // tách riêng Bữa sáng / Bữa trưa / Bữa tối và bỏ qua hoàn toàn bữa trống không có món.
  useEffect(() => {
    let active = true
    const ledgerKey = getScopedStorageKey(SYNCED_PAST_MEALS_STORAGE_KEY, userScope)

    let syncedMap = {}
    try {
      const raw = localStorage.getItem(ledgerKey)
      const parsed = raw ? JSON.parse(raw) : {}
      if (parsed && typeof parsed === 'object') syncedMap = parsed
    } catch {
      syncedMap = {}
    }

    // Gom toàn bộ các tuần đã lên thực đơn cùng tuần hiện tại để rà soát ngày đã qua 00:00
    const allWeeks = { ...weekPlansByKey, [currentWeekKey]: weekPlan }
    const pendingJobs = []

    Object.entries(allWeeks).forEach(([wkKey, days]) => {
      if (!Array.isArray(days) || days.length !== 7) return
      days.forEach((daySlots, dayIdx) => {
        if (!daySlots || typeof daySlots !== 'object') return
        const dateStr = getCalendarDateForWeekDay(wkKey, dayIdx)
        // Chỉ lưu khi đã qua 00:00 (12h đêm) sang ngày mới; không lưu ngày hôm nay hoặc tương lai
        if (!dateStr || dateStr >= todayDateStr) return

        MEAL_KEYS.forEach(mealKey => {
          const ids = Array.from(
            new Set(
              getSlotDishIds(daySlots[mealKey])
                .map(Number)
                .filter(id => Number.isInteger(id) && id > 0)
            )
          ).slice(0, 15)
          // Bữa nào không có món nào thì bỏ qua, không lưu
          if (ids.length === 0) return

          // Mỗi (ngày, bữa) chỉ lưu đúng 1 lần theo chữ ký slot để tránh sinh bản ghi trùng
          const slotKey = `${dateStr}|${mealKey}`
          const legacySig = `${dateStr}|${mealKey}|${ids.slice().sort((a, b) => a - b).join(',')}`
          if (syncedMap[slotKey] || syncedMap[legacySig]) return

          const meta = ARCHIVE_MEAL_META[mealKey] || ARCHIVE_MEAL_META.dinner
          const [, mm, dd] = dateStr.split('-')
          pendingJobs.push({
            slotKey,
            legacySig,
            dateStr,
            mealKey,
            payload: {
              meal_name: `${meta.label} ${dd}/${mm}`,
              cooked_at: `${dateStr}T${meta.hour}`,
              recipe_ids: ids,
            },
          })
        })
      })
    })

    if (pendingJobs.length === 0) return undefined

    // Chế độ khách chưa đăng nhập: tự động lưu ngày đã qua vào lịch sử cục bộ tách theo Sáng / Trưa / Tối
    if (!isAuthenticated) {
      setHistory(prev => {
        const existingKeys = new Set(
          (Array.isArray(prev) ? prev : [])
            .filter(h => h?.dateKey && h?.mealKey)
            .map(h => `${h.dateKey}|${h.mealKey}`)
        )
        const additions = []
        pendingJobs.forEach(job => {
          if (existingKeys.has(job.slotKey)) return
          existingKeys.add(job.slotKey)
          const dishNames = job.payload.recipe_ids
            .map(id => dishCache[id]?.name || catalogDishes.find(d => d.id === id)?.name)
            .filter(Boolean)
          if (dishNames.length === 0) return
          additions.push({
            id: `archived-${job.dateStr}-${job.mealKey}`,
            dateKey: job.dateStr,
            date: job.payload.cooked_at,
            mealKey: job.mealKey,
            mealName: job.payload.meal_name,
            dishes: dishNames,
            recipeIds: job.payload.recipe_ids,
            status: 'cooked',
            tag: 'Đã lưu',
          })
          syncedMap[job.slotKey] = Date.now()
        })
        try {
          localStorage.setItem(ledgerKey, JSON.stringify(syncedMap))
        } catch {
          // Bỏ qua lỗi bộ nhớ
        }
        return additions.length > 0 ? [...additions, ...(Array.isArray(prev) ? prev : [])] : prev
      })
      return undefined
    }

    ;(async () => {
      let syncedCount = 0
      for (const job of pendingJobs) {
        if (!active) break
        try {
          await mealHistoryApi.create(job.payload)
          syncedMap[job.slotKey] = Date.now()
          syncedMap[job.legacySig] = Date.now()
          syncedCount += 1
        } catch (err) {
          // Nếu công thức đã bị xóa khỏi DB (404) hoặc lỗi validate (422) thì đánh dấu bỏ qua để tránh gọi lại vô hạn
          if (err?.status === 404 || err?.status === 422 || err?.status === 400) {
            syncedMap[job.slotKey] = -1
            syncedMap[job.legacySig] = -1
          }
        }
      }
      if (!active) return
      try {
        localStorage.setItem(ledgerKey, JSON.stringify(syncedMap))
      } catch {
        // Bỏ qua lỗi bộ nhớ
      }
      if (syncedCount > 0) {
        window.dispatchEvent(new CustomEvent('dm:meal-history-synced'))
      }
    })()

    return () => {
      active = false
    }
  }, [isAuthenticated, userScope, todayDateStr, currentWeekKey, weekPlan, weekPlansByKey, dishCache, catalogDishes])

  const incompleteMembers = useMemo(
    () => members.filter(m => isProfileMissingNutrition(m)),
    [members]
  )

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
        if (existing && (existing === dish || (!incomingHasSteps && (existingHasSteps || existing.name === dish.name)))) {
          continue
        }
        if (!next) next = { ...prev }
        next[dish.id] = dish
      }
      return next || prev
    })
  }, [])

  const toggleSave = useCallback(
    (id, dishObj) => {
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
            if (err?.status === 409 || err?.status === 404) {
              setFavoritesSyncStatus('synced')
            } else {
              setFavoritesSyncStatus('local')
            }
          })
      }
    },
    [saved, isAuthenticated]
  )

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

      const base =
        targetKey === currentWeekKey
          ? Array.isArray(weekPlanRef.current) && weekPlanRef.current.length === 7
            ? weekPlanRef.current
            : createEmptyWeekPlan()
          : Array.isArray(weekPlansByKeyRef.current?.[targetKey]) && weekPlansByKeyRef.current[targetKey].length === 7
            ? weekPlansByKeyRef.current[targetKey]
            : createEmptyWeekPlan()

      const nextWeek = updater(base)
      if (targetKey === currentWeekKey) {
        weekPlanRef.current = nextWeek
        setWeekPlan(nextWeek)
      } else {
        const nextMap = { ...weekPlansByKeyRef.current, [targetKey]: nextWeek }
        weekPlansByKeyRef.current = nextMap
        setWeekPlansByKey(nextMap)
      }
      return nextWeek
    },
    [currentWeekKey]
  )

  const swapWeekMeal = useCallback(
    (dayIdx, mealKey, weekKey = currentWeekKey, dishIndex = 0) => {
      const nextWeek = mutateWeekByKey(weekKey, prev => {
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
      if (nextWeek?.[dayIdx]) {
        syncDayToBackend(weekKey, dayIdx, nextWeek[dayIdx], { onlyMealKey: mealKey })
      }
    },
    [catalogDishes, dishCache, currentWeekKey, members, mutateWeekByKey, syncDayToBackend]
  )

  const setWeekMeal = useCallback(
    (dayIdx, mealKey, dishOrItems, weekKey = currentWeekKey) => {
      if (dishOrItems === undefined) return
      const nextWeek = mutateWeekByKey(weekKey, prev => {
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
      if (nextWeek?.[dayIdx]) {
        syncDayToBackend(weekKey, dayIdx, nextWeek[dayIdx], { onlyMealKey: mealKey })
      }
    },
    [currentWeekKey, mutateWeekByKey, syncDayToBackend]
  )

  const addDishToWeekMeal = useCallback(
    (dayIdx, mealKey, dishId, role = null, weekKey = currentWeekKey) => {
      const numId = Number(dishId)
      if (!Number.isFinite(numId) || numId <= 0) return
      const nextWeek = mutateWeekByKey(weekKey, prev => {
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
      if (nextWeek?.[dayIdx]) {
        syncDayToBackend(weekKey, dayIdx, nextWeek[dayIdx], { onlyMealKey: mealKey })
      }
    },
    [currentWeekKey, mutateWeekByKey, syncDayToBackend]
  )

  const replaceDishInWeekMeal = useCallback(
    (dayIdx, mealKey, dishIndex, newDishId, weekKey = currentWeekKey) => {
      const numId = Number(newDishId)
      if (!Number.isFinite(numId) || numId <= 0) return
      const nextWeek = mutateWeekByKey(weekKey, prev => {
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
      if (nextWeek?.[dayIdx]) {
        syncDayToBackend(weekKey, dayIdx, nextWeek[dayIdx], { onlyMealKey: mealKey })
      }
    },
    [currentWeekKey, mutateWeekByKey, syncDayToBackend]
  )

  const removeWeekMeal = useCallback(
    (dayIdx, mealKey, weekKey = currentWeekKey, dishIndex = null) => {
      const nextWeek = mutateWeekByKey(weekKey, prev => {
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
      if (nextWeek?.[dayIdx]) {
        syncDayToBackend(weekKey, dayIdx, nextWeek[dayIdx], { onlyMealKey: mealKey })
      }
    },
    [currentWeekKey, mutateWeekByKey, syncDayToBackend]
  )

  const clearDayMeals = useCallback(
    (dayIdx, weekKey = currentWeekKey) => {
      mutateWeekByKey(weekKey, prev => {
        const next = prev.map(d => ({ ...d }))
        if (next[dayIdx]) {
          next[dayIdx] = { breakfast: null, lunch: null, dinner: null }
        }
        return next
      })
      if (isAuthenticated) {
        const planDate = getCalendarDateForWeekDay(weekKey || currentWeekKey, dayIdx)
        if (planDate) {
          setMealPlanSyncStatus('syncing')
          mealPlansApi
            .deleteDay(planDate)
            .then(() => setMealPlanSyncStatus('synced'))
            .catch(() => setMealPlanSyncStatus('local'))
        }
      }
    },
    [currentWeekKey, isAuthenticated, mutateWeekByKey]
  )

  const clearWeekMeals = useCallback(
    (weekKey = currentWeekKey) => {
      const empty = createEmptyWeekPlan()
      mutateWeekByKey(weekKey, () => empty)
      syncWeekToBackend(weekKey, empty)
    },
    [currentWeekKey, mutateWeekByKey, syncWeekToBackend]
  )

  /**
   * Lưu trọn bộ 3 bữa Sáng/Trưa/Tối (+ số người ăn tùy chọn) cho 1 ngày trong 1 lời gọi API duy nhất
   * (`PUT /api/v1/meal-plans/days/{plan_date}` hoặc `DELETE` nếu cả ngày trống).
   */
  const saveDayPlan = useCallback(
    (dayIdx, dayMealsObj, weekKey = currentWeekKey, servingsOverride = null) => {
      const targetWeek = weekKey || currentWeekKey
      const cleanDay = {
        breakfast: dayMealsObj?.breakfast
          ? (() => {
              const list = normalizeMealSlot(dayMealsObj.breakfast, 'breakfast')
              return list.length > 0 ? list : null
            })()
          : null,
        lunch: dayMealsObj?.lunch
          ? (() => {
              const list = normalizeMealSlot(dayMealsObj.lunch, 'lunch')
              return list.length > 0 ? list : null
            })()
          : null,
        dinner: dayMealsObj?.dinner
          ? (() => {
              const list = normalizeMealSlot(dayMealsObj.dinner, 'dinner')
              return list.length > 0 ? list : null
            })()
          : null,
      }

      mutateWeekByKey(targetWeek, prev => {
        const next = prev.map(d => ({ ...d }))
        if (next[dayIdx]) next[dayIdx] = cleanDay
        return next
      })

      let resolvedServings = servingsOverride
      if (servingsOverride !== null && servingsOverride !== undefined) {
        const planDate = getCalendarDateForWeekDay(targetWeek, dayIdx)
        const nextVal = clampServings(servingsOverride, 1)
        resolvedServings = nextVal
        if (planDate) {
          setServingsByDate(prev => {
            if (prev[planDate] === nextVal) return prev
            const next = { ...prev, [planDate]: nextVal }
            servingsByDateRef.current = next
            return next
          })
        }
      }

      syncDayToBackend(targetWeek, dayIdx, cleanDay, { servingsOverride: resolvedServings })
    },
    [currentWeekKey, mutateWeekByKey, syncDayToBackend]
  )

  /**
   * Lưu trọn bộ 7 ngày (+ số người ăn tùy chọn) của 1 tuần trong 1 transaction duy nhất
   * (`PUT /api/v1/meal-plans/week` với `replace_range=true`).
   */
  const saveWeekPlan = useCallback(
    (weekKey = currentWeekKey, nextDaysArray, servingsOverride = null) => {
      const targetWeek = weekKey || currentWeekKey
      const cleanWeek = Array.from({ length: 7 }, (_, dIdx) => {
        const src = nextDaysArray?.[dIdx] || {}
        const cleanSlot = mealKey => {
          const list = normalizeMealSlot(src[mealKey], mealKey)
          return list.length > 0 ? list : null
        }
        return {
          breakfast: cleanSlot('breakfast'),
          lunch: cleanSlot('lunch'),
          dinner: cleanSlot('dinner'),
        }
      })

      mutateWeekByKey(targetWeek, () => cleanWeek)

      let resolvedServings = servingsOverride
      if (servingsOverride !== null && servingsOverride !== undefined) {
        const nextVal = clampServings(servingsOverride, 1)
        resolvedServings = nextVal
        setServingsByDate(prev => {
          const next = { ...prev }
          for (let d = 0; d < 7; d += 1) {
            const dk = getCalendarDateForWeekDay(targetWeek, d)
            if (dk) next[dk] = nextVal
          }
          servingsByDateRef.current = next
          return next
        })
      }

      syncWeekToBackend(targetWeek, cleanWeek, resolvedServings)
    },
    [currentWeekKey, mutateWeekByKey, syncWeekToBackend]
  )

  const suggestDayMeals = useCallback(
    (dayIdx, weekKey = currentWeekKey) => {
      const nextWeek = mutateWeekByKey(weekKey, prev => {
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
      if (nextWeek?.[dayIdx]) {
        syncDayToBackend(weekKey, dayIdx, nextWeek[dayIdx])
      }
    },
    [catalogDishes, currentWeekKey, members, mutateWeekByKey, syncDayToBackend]
  )

  const regenerateWeekPlan = useCallback(
    (weekKey = currentWeekKey) => {
      const nextWeek = mutateWeekByKey(weekKey, () => buildWeekPlanIds(catalogDishes, members))
      syncWeekToBackend(weekKey, nextWeek)
    },
    [catalogDishes, currentWeekKey, members, mutateWeekByKey, syncWeekToBackend]
  )

  const addMember = useCallback(
    data => {
      const created = normalizeMemberRecord({ ...data, id: Date.now() })
      setMembers(prev => [...prev, created])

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
    [isAuthenticated]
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

  // Lưu bền vững số người ăn tùy chỉnh theo từng ngày (cô lập theo user_id, không mất khi đăng xuất/đăng nhập lại)
  useEffect(() => {
    try {
      localStorage.setItem(
        getScopedStorageKey(PLAN_SERVINGS_STORAGE_KEY, userScope),
        JSON.stringify(servingsByDate)
      )
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [servingsByDate, userScope])

  /** Số người ăn mặc định lấy theo số thành viên gia đình hiện có (tối thiểu 1). */
  const defaultFamilyServings = useMemo(
    () => clampServings(members?.length || 1, 1),
    [members]
  )

  /**
   * Trả về số người ăn áp dụng cho một ngày (`YYYY-MM-DD`):
   * ưu tiên số người người dùng tự chỉnh riêng ở Lên thực đơn, nếu chưa chỉnh thì lấy mặc định theo Gia đình.
   */
  const getDayServings = useCallback(
    dateKey => {
      const key = String(dateKey || '').trim()
      if (key && Number.isFinite(Number(servingsByDate[key]))) {
        return clampServings(servingsByDate[key], defaultFamilyServings)
      }
      return defaultFamilyServings
    },
    [servingsByDate, defaultFamilyServings]
  )

  /**
   * Lưu số người ăn cho 1 ngày cụ thể (`null` để đặt lại về số thành viên gia đình).
   * Khi ngày đó đã có ít nhất 1 món ăn trên lịch, tự đồng bộ `servings` lên `PUT /api/v1/meal-plans/days/{plan_date}`.
   */
  const setDayServings = useCallback(
    (dateKey, count) => {
      const key = String(dateKey || '').trim()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return

      const nextVal =
        count === null || count === undefined ? defaultFamilyServingsRef.current : clampServings(count, 1)

      setServingsByDate(prev => {
        if (count === null || count === undefined) {
          if (!(key in prev)) return prev
          const next = { ...prev }
          delete next[key]
          servingsByDateRef.current = next
          return next
        }
        if (prev[key] === nextVal) return prev
        const next = { ...prev, [key]: nextVal }
        servingsByDateRef.current = next
        return next
      })

      if (isAuthenticated) {
        const mapped = getWeekKeyAndDayIndex(key)
        if (mapped) {
          const wkArr =
            mapped.weekKey === currentWeekKey
              ? weekPlanRef.current
              : weekPlansByKeyRef.current?.[mapped.weekKey]
          const dayObj = wkArr?.[mapped.dayIdx]
          // Backend yêu cầu ngày phải có ít nhất 1 món mới cập nhật riêng `servings` (tránh 422 ở ngày trống)
          if (hasAnyDishInDay(dayObj)) {
            setMealPlanSyncStatus('syncing')
            mealPlansApi
              .upsertDay(key, { servings: nextVal })
              .then(() => setMealPlanSyncStatus('synced'))
              .catch(() => setMealPlanSyncStatus('local'))
          }
        }
      }
    },
    [isAuthenticated, currentWeekKey]
  )

  /**
   * Áp dụng đồng loạt một số người ăn cho cả 7 ngày thuộc tuần `weekKey`
   * và đồng bộ lên Backend (`PUT /api/v1/meal-plans/week`) nếu tuần đó đã có món.
   */
  const setWeekServings = useCallback(
    (weekKey, count) => {
      const targetWeek = weekKey || currentWeekKey
      const nextVal = clampServings(count, 1)
      setServingsByDate(prev => {
        const next = { ...prev }
        for (let d = 0; d < 7; d += 1) {
          const dk = getCalendarDateForWeekDay(targetWeek, d)
          if (dk) next[dk] = nextVal
        }
        servingsByDateRef.current = next
        return next
      })

      if (isAuthenticated) {
        const wkArr =
          targetWeek === currentWeekKey
            ? weekPlanRef.current
            : weekPlansByKeyRef.current?.[targetWeek]
        if (Array.isArray(wkArr) && wkArr.some(hasAnyDishInDay)) {
          syncWeekToBackend(targetWeek, wkArr, nextVal)
        }
      }
    },
    [isAuthenticated, currentWeekKey, syncWeekToBackend]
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

  const effectiveFamilySyncStatus = isAuthenticated ? familySyncStatus : 'local'
  const effectiveFavoritesSyncStatus = isAuthenticated ? favoritesSyncStatus : 'local'
  const effectiveMealPlanSyncStatus = isAuthenticated ? mealPlanSyncStatus : 'local'

  const value = useMemo(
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
      mealPlanSyncStatus: effectiveMealPlanSyncStatus,
      loadWeekPlan,
      saveDayPlan,
      saveWeekPlan,
      weekPlan,
      currentWeekKey,
      getPlanForWeek,
      servingsByDate,
      defaultFamilyServings,
      getDayServings,
      setDayServings,
      setWeekServings,
      swapWeekMeal,
      setWeekMeal,
      addDishToWeekMeal,
      replaceDishInWeekMeal,
      removeWeekMeal,
      clearDayMeals,
      clearWeekMeals,
      suggestDayMeals,
      regenerateWeekPlan,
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
      effectiveMealPlanSyncStatus,
      loadWeekPlan,
      saveDayPlan,
      saveWeekPlan,
      weekPlan,
      currentWeekKey,
      getPlanForWeek,
      servingsByDate,
      defaultFamilyServings,
      getDayServings,
      setDayServings,
      setWeekServings,
      swapWeekMeal,
      setWeekMeal,
      addDishToWeekMeal,
      replaceDishInWeekMeal,
      removeWeekMeal,
      clearDayMeals,
      clearWeekMeals,
      suggestDayMeals,
      regenerateWeekPlan,
      members,
      incompleteMembers,
      focusedMemberId,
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
    ]
  )

  return <FamilyPlanContext.Provider value={value}>{children}</FamilyPlanContext.Provider>
}

/**
 * Hook truy cập riêng phân hệ Kho món ăn, Thực đơn tuần, Gia đình & Lịch sử
 * (không bị re-render khi Đi chợ hoặc Thông báo thay đổi).
 */
// oxlint-disable-next-line react/only-export-components
export function useFamilyPlan() {
  return useContext(FamilyPlanContext)
}
