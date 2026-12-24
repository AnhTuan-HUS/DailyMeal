/**
 * @file services/eatingProfilesApi.js
 * @description Service hợp nhất quản lý Hồ sơ ăn uống (`/api/v1/eating-profiles`) kết nối trọn bộ
 * endpoint Backend và đáp ứng đầy đủ đặc tả Issue #56:
 *   - `birth_year` (integer, 1900..năm hiện tại)
 *   - `sex` ('MALE' | 'FEMALE')
 *   - `activity_level` ('LIGHT' | 'MODERATE' | 'HEAVY', mặc định 'LIGHT')
 *   - `restrictions` (`ALLERGY`, `CANNOT_EAT`, `DISLIKE`) & `spice_level`
 *
 * Hỗ trợ `GET`, `POST`, `PUT`, `PATCH` (tự fallback sang `PUT` khi HTTP 405), `DELETE`
 * cùng lớp overlay cục bộ để hiển thị liền mạch ngay cả khi Backend chưa chạy migration 003.
 */
import { http } from './http'

/** Các mã phân loại hạn chế nguyên liệu đồng bộ với Backend (`eating_profiles.py`). */
export const RESTRICTION_TYPES = {
  ALLERGY: 'ALLERGY',
  CANNOT_EAT: 'CANNOT_EAT',
  DISLIKE: 'DISLIKE',
}

/** Năm sinh nhỏ nhất hợp lệ theo ràng buộc CHECK constraint của CSDL. */
export const MIN_BIRTH_YEAR = 1900

/** Giá trị enum hợp lệ cho trường giới tính (`sex`). */
export const SEX_VALUES = ['MALE', 'FEMALE']

/** Giá trị enum hợp lệ cho trường mức độ vận động (`activity_level`). */
export const ACTIVITY_LEVEL_VALUES = ['LIGHT', 'MODERATE', 'HEAVY']

/** Mức độ vận động mặc định theo chuẩn Vietnam RDA 2016. */
export const DEFAULT_ACTIVITY_LEVEL = 'LIGHT'

/** Danh sách lựa chọn Giới tính hiển thị trên giao diện. */
export const SEX_OPTIONS = [
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
]

/** Danh sách lựa chọn Mức độ vận động kèm mô tả ngắn theo bảng PAL (SEAPHN 2023). */
export const ACTIVITY_LEVEL_OPTIONS = [
  {
    value: 'LIGHT',
    label: 'Nhẹ',
    fullLabel: 'Vận động nhẹ',
    desc: 'Văn phòng, học sinh, sinh viên, ít vận động',
  },
  {
    value: 'MODERATE',
    label: 'Trung bình',
    fullLabel: 'Vận động trung bình',
    desc: 'Nội trợ, bán hàng, đi bộ / vận động thường xuyên',
  },
  {
    value: 'HEAVY',
    label: 'Nặng',
    fullLabel: 'Vận động nặng',
    desc: 'Xây dựng, nông nghiệp, khuân vác, vận động viên',
  },
]

const UI_META_STORAGE_KEY = 'dm_eating_profile_ui_meta_v1'
const NUTRITION_OVERLAY_STORAGE_KEY = 'dm_eating_profile_nutrition_overlay_v1'
const MOCK_PROFILES_STORAGE_KEY = 'dm_eating_profiles_mock_v1'

/**
 * Lấy năm dương lịch hiện tại làm ngưỡng trên hợp lệ cho `birth_year`.
 *
 * @returns {number} Năm hiện tại (VD: 2026).
 */
export function getCurrentYear() {
  return new Date().getFullYear()
}

/**
 * Tính số tuổi từ năm sinh hợp lệ (dùng để hiển thị xem trước trên form hoặc chế độ cục bộ).
 *
 * @param {number | string | null | undefined} birthYear - Năm sinh cần quy đổi.
 * @returns {number | null} Số tuổi hợp lệ (`currentYear - birthYear`), hoặc `null` nếu không hợp lệ.
 */
export function computeAgeFromBirthYear(birthYear) {
  if (birthYear === '' || birthYear === null || birthYear === undefined) return null
  const num = Number(birthYear)
  const maxYear = getCurrentYear()
  if (!Number.isInteger(num) || num < MIN_BIRTH_YEAR || num > maxYear) return null
  return maxYear - num
}

/**
 * Kiểm tra hợp lệ 3 trường dinh dưỡng (`birth_year`, `sex`, `activity_level`) theo contract Backend.
 *
 * @param {{ birth_year?: number | string | null, sex?: string | null, activity_level?: string | null }} fields
 * @returns {{ valid: boolean, errors: { birth_year: string, sex: string, activity_level: string } }}
 */
export function validateNutritionFields({ birth_year, sex, activity_level }) {
  const maxYear = getCurrentYear()
  const errors = { birth_year: '', sex: '', activity_level: '' }

  // 1. Kiểm tra năm sinh: bắt buộc, số nguyên trong khoảng [1900, năm hiện tại]
  if (birth_year === '' || birth_year === null || birth_year === undefined) {
    errors.birth_year = 'Vui lòng nhập năm sinh.'
  } else {
    const parsedYear = Number(birth_year)
    if (!Number.isInteger(parsedYear) || parsedYear < MIN_BIRTH_YEAR || parsedYear > maxYear) {
      errors.birth_year = `Năm sinh phải là số nguyên từ ${MIN_BIRTH_YEAR} đến ${maxYear}.`
    }
  }

  // 2. Kiểm tra giới tính: bắt buộc chọn MALE hoặc FEMALE
  if (!sex || !SEX_VALUES.includes(sex)) {
    errors.sex = 'Vui lòng chọn giới tính (Nam hoặc Nữ).'
  }

  // 3. Kiểm tra mức độ vận động: thuộc LIGHT | MODERATE | HEAVY
  const resolvedActivity = activity_level || DEFAULT_ACTIVITY_LEVEL
  if (!ACTIVITY_LEVEL_VALUES.includes(resolvedActivity)) {
    errors.activity_level = 'Mức độ vận động không hợp lệ.'
  }

  return {
    valid: !errors.birth_year && !errors.sex && !errors.activity_level,
    errors,
  }
}

/**
 * Kiểm tra xem hồ sơ ăn uống có đang thiếu thông tin dinh dưỡng bắt buộc (`birth_year` hoặc `sex`) hay không.
 *
 * @param {object | null | undefined} profile - Đối tượng hồ sơ thành viên.
 * @returns {boolean} `true` nếu thiếu `birth_year` hoặc thiếu `sex`.
 */
export function isProfileMissingNutrition(profile) {
  if (!profile) return true
  const hasBirthYear =
    Number.isInteger(profile.birth_year) &&
    profile.birth_year >= MIN_BIRTH_YEAR &&
    profile.birth_year <= getCurrentYear()
  const hasSex = SEX_VALUES.includes(profile.sex)
  return !hasBirthYear || !hasSex
}

/**
 * Liệt kê danh sách tên trường tiếng Việt còn thiếu của một hồ sơ để hiển thị nhắc cập nhật rõ ràng.
 *
 * @param {object} profile - Hồ sơ thành viên.
 * @returns {string[]} VD: `['năm sinh', 'giới tính']`.
 */
export function getMissingNutritionLabels(profile) {
  const missing = []
  if (!Number.isInteger(profile?.birth_year)) missing.push('năm sinh')
  if (!SEX_VALUES.includes(profile?.sex)) missing.push('giới tính')
  return missing
}

/**
 * Chuyển mã enum `sex` sang nhãn hiển thị tiếng Việt.
 *
 * @param {'MALE' | 'FEMALE' | null | undefined} sex
 * @returns {string}
 */
export function getSexLabel(sex) {
  const found = SEX_OPTIONS.find(opt => opt.value === sex)
  return found ? found.label : ''
}

/**
 * Lấy metadata đầy đủ của mức độ vận động (`activity_level`).
 *
 * @param {'LIGHT' | 'MODERATE' | 'HEAVY' | null | undefined} level
 * @returns {{ value: string, label: string, fullLabel: string, desc: string }}
 */
export function getActivityLevelOption(level) {
  return (
    ACTIVITY_LEVEL_OPTIONS.find(opt => opt.value === level) ||
    ACTIVITY_LEVEL_OPTIONS[0]
  )
}

/**
 * Trả về nhãn tiếng Việt cho mức độ vận động.
 *
 * @param {'LIGHT' | 'MODERATE' | 'HEAVY' | null | undefined} level
 * @returns {string}
 */
export function getActivityLevelLabel(level) {
  return getActivityLevelOption(level).fullLabel
}

// ============================================================
// Lưu trữ phụ trợ cục bộ (UI meta + pre-merge overlay)
// ============================================================

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Bỏ qua lỗi giới hạn bộ nhớ trình duyệt
  }
}

function getUiMetaMap() {
  return readJsonStorage(UI_META_STORAGE_KEY, {})
}

/** Lưu metadata giao diện cục bộ (vai trò, sở thích) theo `profile_id`. */
export function saveProfileUiMeta(profileId, meta) {
  if (!profileId) return
  const map = getUiMetaMap()
  map[String(profileId)] = {
    ...(map[String(profileId)] || {}),
    ...meta,
  }
  writeJsonStorage(UI_META_STORAGE_KEY, map)
}

function removeProfileUiMeta(profileId) {
  if (!profileId) return
  const map = getUiMetaMap()
  delete map[String(profileId)]
  writeJsonStorage(UI_META_STORAGE_KEY, map)
}

/**
 * Lưu tạm 3 trường dinh dưỡng ở localStorage cho hồ sơ vừa tạo/cập nhật trong trường hợp
 * Backend đang chạy phiên bản CSDL chưa có cột `birth_year`/`sex`.
 */
function saveNutritionOverlay(profileId, nutrition) {
  if (!profileId) return
  const map = readJsonStorage(NUTRITION_OVERLAY_STORAGE_KEY, {})
  map[String(profileId)] = {
    ...(Number.isInteger(nutrition.birth_year) ? { birth_year: nutrition.birth_year } : {}),
    ...(SEX_VALUES.includes(nutrition.sex) ? { sex: nutrition.sex } : {}),
    activity_level: ACTIVITY_LEVEL_VALUES.includes(nutrition.activity_level)
      ? nutrition.activity_level
      : DEFAULT_ACTIVITY_LEVEL,
  }
  writeJsonStorage(NUTRITION_OVERLAY_STORAGE_KEY, map)
}

function getNutritionOverlay(profileId) {
  if (!profileId) return null
  const map = readJsonStorage(NUTRITION_OVERLAY_STORAGE_KEY, {})
  return map[String(profileId)] || null
}

function removeNutritionOverlay(profileId) {
  if (!profileId) return
  const map = readJsonStorage(NUTRITION_OVERLAY_STORAGE_KEY, {})
  delete map[String(profileId)]
  writeJsonStorage(NUTRITION_OVERLAY_STORAGE_KEY, map)
}

/**
 * Kiểm tra xem một hồ sơ ăn uống có phải là hồ sơ của chính bản thân người dùng hiện tại hay không.
 *
 * @param {object | null | undefined} profile - Hồ sơ thành viên.
 * @param {string} [userFullName=''] - Họ tên tài khoản đang đăng nhập để đối chiếu dự phòng.
 * @returns {boolean}
 */
export function isSelfProfile(profile, userFullName = '') {
  if (!profile) return false
  if (profile.role === 'ban-than') return true
  const pName = String(profile.profile_name ?? profile.name ?? '').trim().toLowerCase()
  if (!pName) return false
  if (pName === 'bản thân' || pName === 'tôi' || pName === 'mình') return true
  const uName = String(userFullName || '').trim().toLowerCase()
  return Boolean(uName && pName === uName)
}

/** Suy luận mã vai trò hiển thị (`ban-than`, `bo`, `me`, ...) từ tên, giới tính và độ tuổi. */
function inferRoleFromProfile(raw, age) {
  const name = String(raw?.profile_name || raw?.name || '').toLowerCase()
  if (name.includes('bản thân') || name === 'tôi' || name === 'mình' || name.includes('cá nhân')) return 'ban-than'
  if (name.includes('bố') || name.includes('ba ') || name === 'ba' || name.includes('cha')) return 'bo'
  if (name.includes('mẹ') || name.includes('má')) return 'me'
  if (name.includes('ông')) return 'ong'
  if (name.includes('bà')) return 'ba'
  if (name.includes('con trai') || name.includes('bé trai')) return 'con-trai'
  if (name.includes('con gái') || name.includes('bé gái')) return 'con-gai'

  const isElderly = Boolean(raw?.is_elderly) || (typeof age === 'number' && age >= 60)
  const isChild = Boolean(raw?.is_child) || (typeof age === 'number' && age < 12)

  if (isElderly) return raw?.sex === 'FEMALE' ? 'ba' : 'ong'
  if (isChild) return raw?.sex === 'FEMALE' ? 'con-gai' : 'con-trai'
  if (raw?.sex === 'MALE') return 'bo'
  if (raw?.sex === 'FEMALE') return 'me'
  return 'khac'
}

/**
 * Chuẩn hóa đối tượng hồ sơ ăn uống từ Backend (`EatingProfileOut`) sang cấu trúc thống nhất
 * (giữ nguyên đầy đủ `restrictions`, `spice_level`, `birth_year`, `age`, `sex`, `activity_level`).
 *
 * @param {object} raw - Bản ghi hồ sơ từ API hoặc cục bộ.
 * @param {{ useOverlay?: boolean, source?: 'api' | 'mock' }} [options]
 * @returns {object}
 */
export function normalizeEatingProfile(raw, { useOverlay = true, source = 'api' } = {}) {
  const id = raw?.profile_id ?? raw?.id
  const uiMeta = id != null ? getUiMetaMap()[String(id)] || {} : {}

  const apiHasBirthYear = Number.isInteger(raw?.birth_year)
  const apiHasSex = SEX_VALUES.includes(raw?.sex)
  const apiHasActivity = ACTIVITY_LEVEL_VALUES.includes(raw?.activity_level)
  const overlay = useOverlay && !apiHasBirthYear && !apiHasSex ? getNutritionOverlay(id) : null

  const birthYear = apiHasBirthYear
    ? raw.birth_year
    : Number.isInteger(overlay?.birth_year)
      ? overlay.birth_year
      : null

  const sex = apiHasSex
    ? raw.sex
    : SEX_VALUES.includes(overlay?.sex)
      ? overlay.sex
      : null

  const activityLevel = apiHasActivity
    ? raw.activity_level
    : ACTIVITY_LEVEL_VALUES.includes(overlay?.activity_level)
      ? overlay.activity_level
      : DEFAULT_ACTIVITY_LEVEL

  // Ưu tiên trường `age` trả trực tiếp từ API; nếu chưa có thì tính từ `birth_year`
  const apiAge =
    typeof raw?.age === 'number' && Number.isFinite(raw.age)
      ? raw.age
      : computeAgeFromBirthYear(birthYear)

  const isChild =
    typeof raw?.is_child === 'boolean'
      ? raw.is_child
      : typeof raw?.isChild === 'boolean'
        ? raw.isChild
        : typeof apiAge === 'number'
          ? apiAge < 12
          : false

  const isElderly =
    typeof raw?.is_elderly === 'boolean'
      ? raw.is_elderly
      : typeof raw?.isElderly === 'boolean'
        ? raw.isElderly
        : !isChild && typeof apiAge === 'number'
          ? apiAge >= 60
          : false

  const restrictions = Array.isArray(raw?.restrictions) ? raw.restrictions : []
  const role = raw?.role || uiMeta.role || inferRoleFromProfile({ ...raw, sex, is_child: isChild, is_elderly: isElderly }, apiAge)

  return {
    id,
    profile_id: id,
    profileId: id,
    user_id: raw?.user_id ?? null,
    profile_name: String(raw?.profile_name ?? raw?.name ?? 'Thành viên').trim() || 'Thành viên',
    name: String(raw?.profile_name ?? raw?.name ?? 'Thành viên').trim() || 'Thành viên',
    role,
    birth_year: birthYear,
    age: apiAge,
    sex,
    activity_level: activityLevel,
    is_child: isChild,
    is_elderly: isElderly,
    isChild,
    isElderly,
    spice_level: Number.isFinite(Number(raw?.spice_level ?? raw?.spiceLevel))
      ? Number(raw?.spice_level ?? raw?.spiceLevel)
      : 2,
    restrictions,
    likes: Array.isArray(raw?.likes) ? raw.likes : Array.isArray(uiMeta.likes) ? uiMeta.likes : [],
    allergies: Array.isArray(raw?.allergies) ? raw.allergies : Array.isArray(uiMeta.allergies) ? uiMeta.allergies : [],
    source,
  }
}

/**
 * Dựng payload gửi lên `POST /api/v1/eating-profiles` theo contract mới (Issue #56 + restrictions).
 *
 * @param {object} data - Dữ liệu hồ sơ từ form hoặc AppContext.
 * @returns {object}
 */
export function buildEatingProfileCreatePayload(data) {
  const birthYearNum =
    data?.birth_year !== '' && data?.birth_year !== null && data?.birth_year !== undefined
      ? Number(data.birth_year)
      : null
  const validBirthYear =
    Number.isInteger(birthYearNum) && birthYearNum >= MIN_BIRTH_YEAR && birthYearNum <= getCurrentYear()
      ? birthYearNum
      : null
  const age = validBirthYear !== null ? computeAgeFromBirthYear(validBirthYear) : null
  const isChild =
    typeof data?.is_child === 'boolean'
      ? data.is_child
      : typeof data?.isChild === 'boolean'
        ? data.isChild
        : age !== null
          ? age < 12
          : false
  const isElderly =
    typeof data?.is_elderly === 'boolean'
      ? data.is_elderly
      : typeof data?.isElderly === 'boolean'
        ? data.isElderly
        : !isChild && age !== null
          ? age >= 60
          : false

  const payload = {
    profile_name: String(data?.profile_name ?? data?.name ?? '').trim(),
    is_child: isChild,
    is_elderly: Boolean(isElderly && !isChild),
    spice_level: Number.isFinite(Number(data?.spice_level ?? data?.spiceLevel))
      ? Number(data?.spice_level ?? data?.spiceLevel)
      : 2,
    activity_level: ACTIVITY_LEVEL_VALUES.includes(data?.activity_level)
      ? data.activity_level
      : DEFAULT_ACTIVITY_LEVEL,
  }

  if (validBirthYear !== null) payload.birth_year = validBirthYear
  if (SEX_VALUES.includes(data?.sex)) payload.sex = data.sex
  if (Array.isArray(data?.restrictions)) payload.restrictions = data.restrictions

  return payload
}

/**
 * Dựng payload gửi lên `PUT` / `PATCH /api/v1/eating-profiles/{profile_id}`.
 *
 * @param {object} data - Dữ liệu cần cập nhật.
 * @returns {object}
 */
export function buildEatingProfileUpdatePayload(data) {
  const payload = {}

  const rawName = data?.profile_name ?? data?.name
  if (rawName !== undefined && String(rawName).trim()) {
    payload.profile_name = String(rawName).trim()
  }

  if (data?.birth_year !== undefined && data?.birth_year !== '' && data?.birth_year !== null) {
    const parsedYear = Number(data.birth_year)
    if (Number.isInteger(parsedYear) && parsedYear >= MIN_BIRTH_YEAR && parsedYear <= getCurrentYear()) {
      payload.birth_year = parsedYear
      const age = computeAgeFromBirthYear(parsedYear)
      if (age !== null) {
        payload.is_child = age < 12
        payload.is_elderly = age >= 60
      }
    }
  }

  if (data?.sex !== undefined && SEX_VALUES.includes(data.sex)) {
    payload.sex = data.sex
  }

  if (data?.activity_level !== undefined && ACTIVITY_LEVEL_VALUES.includes(data.activity_level)) {
    payload.activity_level = data.activity_level
  }

  if (payload.is_child === undefined && typeof (data?.is_child ?? data?.isChild) === 'boolean') {
    payload.is_child = Boolean(data.is_child ?? data.isChild)
  }
  if (payload.is_elderly === undefined && typeof (data?.is_elderly ?? data?.isElderly) === 'boolean') {
    payload.is_elderly = Boolean((data.is_elderly ?? data.isElderly) && !payload.is_child)
  }

  if (data?.spice_level !== undefined || data?.spiceLevel !== undefined) {
    const spice = Number(data.spice_level ?? data.spiceLevel)
    if (Number.isFinite(spice)) payload.spice_level = spice
  }

  if (Array.isArray(data?.restrictions)) {
    payload.restrictions = data.restrictions
  }

  return payload
}

/** Tải danh sách hồ sơ ăn uống mock cục bộ (dùng khi chưa đăng nhập hoặc API chưa sẵn sàng). */
export function loadMockEatingProfiles(seedMembers = []) {
  const saved = readJsonStorage(MOCK_PROFILES_STORAGE_KEY, null)
  if (Array.isArray(saved) && saved.length > 0) {
    return saved.map(item => normalizeEatingProfile(item, { useOverlay: false, source: 'mock' }))
  }
  return seedMembers.map(item => normalizeEatingProfile(item, { useOverlay: false, source: 'mock' }))
}

/** Lưu danh sách hồ sơ mock cục bộ vào localStorage. */
export function saveMockEatingProfiles(profiles) {
  writeJsonStorage(MOCK_PROFILES_STORAGE_KEY, profiles)
}

function assertValidProfileId(profileId) {
  const id = Number(profileId)
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Mã hồ sơ ăn uống (profile_id) không hợp lệ.')
  }
  return id
}

/**
 * Client gọi API `/api/v1/eating-profiles` hỗ trợ đầy đủ `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
 */
export const eatingProfilesApi = {
  /** Lấy danh sách hồ sơ ăn uống của người dùng hiện tại (`GET /api/v1/eating-profiles`). */
  async list() {
    const data = await http('/eating-profiles')
    const list = Array.isArray(data) ? data : []
    return list.map(item => normalizeEatingProfile(item, { useOverlay: true, source: 'api' }))
  },

  /** Xem chi tiết một hồ sơ ăn uống (`GET /api/v1/eating-profiles/{profile_id}`). */
  async get(profileId) {
    const id = assertValidProfileId(profileId)
    const data = await http(`/eating-profiles/${id}`)
    return normalizeEatingProfile(data, { useOverlay: true, source: 'api' })
  },

  /** Tạo mới hồ sơ ăn uống với đầy đủ `birth_year`, `sex`, `activity_level` và `restrictions`. */
  async create(data) {
    const payload = buildEatingProfileCreatePayload(data)
    const created = await http('/eating-profiles', {
      method: 'POST',
      body: payload,
    })

    const createdId = created?.profile_id ?? created?.id
    if (createdId != null) {
      saveProfileUiMeta(createdId, {
        ...(data.role ? { role: data.role } : {}),
        ...(Array.isArray(data.likes) ? { likes: data.likes } : {}),
        ...(Array.isArray(data.allergies) ? { allergies: data.allergies } : {}),
      })
      if (
        (payload.birth_year || payload.sex) &&
        (!Number.isInteger(created?.birth_year) || !SEX_VALUES.includes(created?.sex))
      ) {
        saveNutritionOverlay(createdId, payload)
      }
    }

    return normalizeEatingProfile(created, { useOverlay: true, source: 'api' })
  },

  /** Cập nhật hồ sơ ăn uống qua `PUT /api/v1/eating-profiles/{profile_id}`. */
  async update(profileId, data) {
    const id = assertValidProfileId(profileId)
    const payload = buildEatingProfileUpdatePayload(data)
    const updated = await http(`/eating-profiles/${id}`, {
      method: 'PUT',
      body: payload,
    })

    saveProfileUiMeta(id, {
      ...(data.role ? { role: data.role } : {}),
      ...(Array.isArray(data.likes) ? { likes: data.likes } : {}),
      ...(Array.isArray(data.allergies) ? { allergies: data.allergies } : {}),
    })
    if (
      (payload.birth_year || payload.sex || payload.activity_level) &&
      (!Number.isInteger(updated?.birth_year) || !SEX_VALUES.includes(updated?.sex))
    ) {
      saveNutritionOverlay(id, {
        ...(getNutritionOverlay(id) || {}),
        ...payload,
      })
    }

    return normalizeEatingProfile(updated, { useOverlay: true, source: 'api' })
  },

  /**
   * Cập nhật một phần hồ sơ qua `PATCH /api/v1/eating-profiles/{profile_id}`.
   * Tự động fallback sang `PUT` nếu Backend hiện chỉ mở phương thức `PUT` (HTTP 405).
   */
  async patch(profileId, data) {
    const id = assertValidProfileId(profileId)
    const payload = buildEatingProfileUpdatePayload(data)
    let updated
    try {
      updated = await http(`/eating-profiles/${id}`, {
        method: 'PATCH',
        body: payload,
      })
    } catch (err) {
      if (err?.status === 405) {
        return this.update(id, data)
      }
      throw err
    }

    saveProfileUiMeta(id, {
      ...(data.role ? { role: data.role } : {}),
      ...(Array.isArray(data.likes) ? { likes: data.likes } : {}),
      ...(Array.isArray(data.allergies) ? { allergies: data.allergies } : {}),
    })
    if (
      (payload.birth_year || payload.sex || payload.activity_level) &&
      (!Number.isInteger(updated?.birth_year) || !SEX_VALUES.includes(updated?.sex))
    ) {
      saveNutritionOverlay(id, {
        ...(getNutritionOverlay(id) || {}),
        ...payload,
      })
    }

    return normalizeEatingProfile(updated, { useOverlay: true, source: 'api' })
  },

  /** Xóa hồ sơ ăn uống (`DELETE /api/v1/eating-profiles/{profile_id}`). */
  async remove(profileId) {
    const id = assertValidProfileId(profileId)
    await http(`/eating-profiles/${id}`, { method: 'DELETE' })
    removeProfileUiMeta(id)
    removeNutritionOverlay(id)
    return null
  },
}
