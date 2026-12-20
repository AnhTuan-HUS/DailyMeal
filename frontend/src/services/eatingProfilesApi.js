/**
 * @file services/eatingProfilesApi.js
 * @description Service quản lý Hồ sơ ăn uống (`/api/v1/eating-profiles`) kèm bộ kiểm tra và chuẩn hóa
 * 3 trường dinh dưỡng bắt buộc theo đặc tả Issue #56:
 *   - `birth_year` (integer, 1900..năm hiện tại)
 *   - `sex` ('MALE' | 'FEMALE')
 *   - `activity_level` ('LIGHT' | 'MODERATE' | 'HEAVY', mặc định 'LIGHT')
 *
 * Hỗ trợ đầy đủ `GET`, `POST`, `PUT`, `PATCH`, `DELETE` với Backend FastAPI và tự động dùng lớp
 * dữ liệu giả lập (mock/overlay theo đúng contract) trong lúc chờ Backend hoàn tất merge.
 */
import { http } from './http'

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
 * Đầu vào: Không có.
 * Đầu ra: number — Năm hiện tại (VD: 2026).
 */
export function getCurrentYear() {
  return new Date().getFullYear()
}

/**
 * Tính số tuổi từ năm sinh hợp lệ (dùng để hiển thị xem trước trên form hoặc chế độ mock).
 *
 * Đầu vào:
 *   birthYear (number | string | null | undefined): Năm sinh cần quy đổi.
 * Đầu ra:
 *   number | null — Số tuổi hợp lệ (`currentYear - birthYear`), hoặc `null` nếu năm sinh không hợp lệ.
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
 * Đầu vào:
 *   fields (object): `{ birth_year, sex, activity_level }`
 * Đầu ra:
 *   object — `{ valid: boolean, errors: { birth_year: string, sex: string, activity_level: string } }`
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
 * Đầu vào:
 *   profile (object | null | undefined): Đối tượng hồ sơ thành viên.
 * Đầu ra:
 *   boolean — `true` nếu thiếu `birth_year` hoặc thiếu `sex`.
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
 * Liệt kê danh sách các trường dinh dưỡng còn thiếu của một hồ sơ để hiển thị thông báo rõ ràng.
 *
 * Đầu vào:
 *   profile (object): Hồ sơ thành viên.
 * Đầu ra:
 *   string[] — Danh sách tên trường tiếng Việt đang thiếu (VD: `['năm sinh', 'giới tính']`).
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
 * Đầu vào: sex ('MALE' | 'FEMALE' | null | undefined)
 * Đầu ra: string
 */
export function getSexLabel(sex) {
  const found = SEX_OPTIONS.find(opt => opt.value === sex)
  return found ? found.label : ''
}

/**
 * Lấy metadata đầy đủ của mức độ vận động (`activity_level`).
 *
 * Đầu vào: level ('LIGHT' | 'MODERATE' | 'HEAVY' | null | undefined)
 * Đầu ra: object — Phần tử trong `ACTIVITY_LEVEL_OPTIONS` (mặc định `LIGHT`).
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
 * Đầu vào: level ('LIGHT' | 'MODERATE' | 'HEAVY' | null | undefined)
 * Đầu ra: string
 */
export function getActivityLevelLabel(level) {
  return getActivityLevelOption(level).fullLabel
}

// ============================================================
// Lưu trữ phụ trợ cục bộ (UI meta + mock/pre-merge overlay)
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

/** Đọc metadata giao diện cục bộ (vai trò, món thích ăn, dị ứng dạng text) theo `profile_id`. */
function getUiMetaMap() {
  return readJsonStorage(UI_META_STORAGE_KEY, {})
}

/** Lưu metadata giao diện cục bộ theo `profile_id`. */
export function saveProfileUiMeta(profileId, meta) {
  if (!profileId) return
  const map = getUiMetaMap()
  map[String(profileId)] = {
    ...(map[String(profileId)] || {}),
    ...meta,
  }
  writeJsonStorage(UI_META_STORAGE_KEY, map)
}

/** Xóa metadata giao diện cục bộ khi hồ sơ bị xóa. */
function removeProfileUiMeta(profileId) {
  if (!profileId) return
  const map = getUiMetaMap()
  delete map[String(profileId)]
  writeJsonStorage(UI_META_STORAGE_KEY, map)
}

/**
 * Lưu tạm 3 trường dinh dưỡng ở localStorage cho hồ sơ vừa tạo/cập nhật trong giai đoạn
 * chờ Backend merge migration 003 (khi API trả về response chưa có cột `birth_year`/`sex`).
 */
function saveNutritionOverlay(profileId, nutrition) {
  if (!profileId) return
  const map = readJsonStorage(NUTRITION_OVERLAY_STORAGE_KEY, {})
  map[String(profileId)] = {
    birth_year: nutrition.birth_year,
    sex: nutrition.sex,
    activity_level: nutrition.activity_level || DEFAULT_ACTIVITY_LEVEL,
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
 * Đầu vào:
 *   profile (object | null | undefined): Hồ sơ thành viên.
 *   userFullName (string, optional): Họ tên tài khoản đang đăng nhập để đối chiếu dự phòng.
 * Đầu ra:
 *   boolean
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

/**
 * Suy luận mã vai trò hiển thị (`ban-than`, `bo`, `me`, `con-trai`, ...) từ tên hồ sơ, giới tính và độ tuổi
 * khi tải dữ liệu trực tiếp từ Backend vốn chưa lưu cột `role`.
 */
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
 * Chuẩn hóa đối tượng hồ sơ ăn uống từ Backend (`EatingProfileOut`) hoặc từ dữ liệu mock
 * sang cấu trúc thống nhất cho toàn bộ giao diện Frontend.
 *
 * Đầu vào:
 *   raw (object): Bản ghi hồ sơ từ API hoặc mock.
 *   options (object, optional): `{ useOverlay?: boolean, source?: 'api' | 'mock' }`
 * Đầu ra:
 *   object — Hồ sơ đã chuẩn hóa đầy đủ (`id`, `profile_id`, `name`, `birth_year`, `age`, `sex`, `activity_level`, ...).
 */
export function normalizeEatingProfile(raw, { useOverlay = true, source = 'api' } = {}) {
  const id = raw?.profile_id ?? raw?.id
  const uiMeta = id != null ? getUiMetaMap()[String(id)] || {} : {}

  // Nếu API đã trả birth_year hoặc sex (Backend đã merge), ưu tiên 100% dữ liệu từ API.
  // Chỉ dùng lớp overlay cục bộ khi response API hiện chưa có cột mới trong giai đoạn chờ merge.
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

  // Ưu tiên trường `age` trả trực tiếp từ API; nếu ở chế độ mock/overlay thì tính từ `birth_year`
  const apiAge =
    typeof raw?.age === 'number' && Number.isFinite(raw.age)
      ? raw.age
      : computeAgeFromBirthYear(birthYear)

  const isChild =
    typeof raw?.is_child === 'boolean'
      ? raw.is_child
      : apiAge !== null
        ? apiAge < 12
        : false

  const isElderly =
    typeof raw?.is_elderly === 'boolean'
      ? raw.is_elderly
      : apiAge !== null
        ? apiAge >= 60
        : false

  const restrictions = Array.isArray(raw?.restrictions) ? raw.restrictions : []
  const restrictionAllergies = restrictions
    .filter(r => r?.restriction_type === 'ALLERGY' || r?.restriction_type === 'CANNOT_EAT')
    .map(r => r?.ingredient_name)
    .filter(Boolean)

  const allergies = Array.isArray(uiMeta.allergies)
    ? uiMeta.allergies
    : Array.isArray(raw?.allergies)
      ? raw.allergies
      : restrictionAllergies

  const likes = Array.isArray(uiMeta.likes)
    ? uiMeta.likes
    : Array.isArray(raw?.likes)
      ? raw.likes
      : []

  const profileName = String(raw?.profile_name ?? raw?.name ?? '').trim()
  const role = uiMeta.role || raw?.role || inferRoleFromProfile({ ...raw, sex, is_child: isChild, is_elderly: isElderly }, apiAge)

  const normalized = {
    id,
    profile_id: id,
    user_id: raw?.user_id ?? null,
    profile_name: profileName,
    name: profileName,
    role,
    birth_year: birthYear,
    age: apiAge,
    sex,
    activity_level: activityLevel,
    is_child: isChild,
    is_elderly: isElderly,
    spice_level: Number.isInteger(raw?.spice_level) ? raw.spice_level : 2,
    likes,
    allergies,
    restrictions,
    created_at: raw?.created_at ?? null,
    source,
  }

  normalized.needsNutritionUpdate = isProfileMissingNutrition(normalized)
  return normalized
}

// ============================================================
// Xây dựng Payload chuẩn Backend FastAPI (POST / PUT / PATCH)
// ============================================================

function assertValidProfileId(profileId) {
  const id = Number(profileId)
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Mã hồ sơ ăn uống (profile_id) không hợp lệ.')
  }
  return id
}

/**
 * Xây dựng request body chuẩn cho `POST /api/v1/eating-profiles` (`EatingProfileCreate`).
 * Tự đồng bộ `is_child` (`age < 12`) và `is_elderly` (`age >= 60`) để tương thích ngược.
 *
 * Đầu vào: data (object) — Dữ liệu từ biểu mẫu tạo thành viên.
 * Đầu ra: object — Payload JSON hợp lệ gửi tới Backend.
 */
export function buildEatingProfileCreatePayload(data) {
  const birthYear = Number(data.birth_year)
  const age = computeAgeFromBirthYear(birthYear)
  const payload = {
    profile_name: String(data.profile_name ?? data.name ?? '').trim(),
    birth_year: birthYear,
    sex: data.sex,
    activity_level: data.activity_level || DEFAULT_ACTIVITY_LEVEL,
    is_child: age !== null ? age < 12 : Boolean(data.is_child),
    is_elderly: age !== null ? age >= 60 : Boolean(data.is_elderly),
    spice_level: Number.isInteger(data.spice_level) ? data.spice_level : 2,
  }

  if (Array.isArray(data.restrictions)) {
    payload.restrictions = data.restrictions
      .filter(r => Number.isInteger(r?.ingredient_id) && r.ingredient_id > 0)
      .map(r => ({
        ingredient_id: r.ingredient_id,
        restriction_type: r.restriction_type || 'ALLERGY',
      }))
  }

  return payload
}

/**
 * Xây dựng request body chuẩn cho `PUT`/`PATCH /api/v1/eating-profiles/{profile_id}` (`EatingProfileUpdate`).
 * Không gửi trường `undefined` hoặc `null` để tuân thủ quy tắc `exclude_unset=True` & chặn `null` của Backend.
 *
 * Đầu vào: data (object) — Các trường cần cập nhật.
 * Đầu ra: object — Payload JSON đã làm sạch.
 */
export function buildEatingProfileUpdatePayload(data) {
  const payload = {}

  const rawName = data.profile_name ?? data.name
  if (typeof rawName === 'string' && rawName.trim()) {
    payload.profile_name = rawName.trim()
  }

  if (data.birth_year !== undefined && data.birth_year !== null && data.birth_year !== '') {
    const birthYear = Number(data.birth_year)
    if (Number.isInteger(birthYear)) {
      payload.birth_year = birthYear
      const age = computeAgeFromBirthYear(birthYear)
      if (age !== null) {
        payload.is_child = age < 12
        payload.is_elderly = age >= 60
      }
    }
  }

  if (SEX_VALUES.includes(data.sex)) {
    payload.sex = data.sex
  }

  if (ACTIVITY_LEVEL_VALUES.includes(data.activity_level)) {
    payload.activity_level = data.activity_level
  }

  if (Number.isInteger(data.spice_level)) {
    payload.spice_level = data.spice_level
  }

  if (Array.isArray(data.restrictions)) {
    payload.restrictions = data.restrictions
      .filter(r => Number.isInteger(r?.ingredient_id) && r.ingredient_id > 0)
      .map(r => ({
        ingredient_id: r.ingredient_id,
        restriction_type: r.restriction_type || 'ALLERGY',
      }))
  }

  return payload
}

// ============================================================
// Tầng Mock Fallback cục bộ (dùng khi chờ Backend merge / offline)
// ============================================================

/**
 * Đọc danh sách hồ sơ giả lập từ `localStorage` hoặc khởi tạo theo bộ hạt giống mặc định.
 *
 * Đầu vào: seedMembers (Array<object>) — Bộ thành viên mẫu mặc định.
 * Đầu ra: Array<object> — Danh sách hồ sơ đã chuẩn hóa theo contract.
 */
export function loadMockEatingProfiles(seedMembers = []) {
  const saved = readJsonStorage(MOCK_PROFILES_STORAGE_KEY, null)
  const sourceList = Array.isArray(saved) ? saved : seedMembers
  return sourceList.map(item => normalizeEatingProfile(item, { useOverlay: false, source: 'mock' }))
}

/**
 * Lưu danh sách hồ sơ giả lập xuống `localStorage`.
 *
 * Đầu vào: profiles (Array<object>)
 * Đầu ra: void
 */
export function saveMockEatingProfiles(profiles) {
  writeJsonStorage(MOCK_PROFILES_STORAGE_KEY, profiles)
}

// ============================================================
// HTTP Client cho 5+1 endpoint `/api/v1/eating-profiles`
// ============================================================

export const eatingProfilesApi = {
  /**
   * Lấy danh sách toàn bộ hồ sơ ăn uống của người dùng hiện tại (`GET /api/v1/eating-profiles`).
   *
   * Đầu vào: Không có.
   * Đầu ra: Promise<Array<object>> — Danh sách hồ sơ đã chuẩn hóa (giữ `age` từ API).
   */
  async list() {
    const data = await http('/eating-profiles')
    const list = Array.isArray(data) ? data : []
    return list.map(item => normalizeEatingProfile(item, { useOverlay: true, source: 'api' }))
  },

  /**
   * Xem chi tiết một hồ sơ ăn uống (`GET /api/v1/eating-profiles/{profile_id}`).
   *
   * Đầu vào: profileId (number)
   * Đầu ra: Promise<object>
   */
  async get(profileId) {
    const id = assertValidProfileId(profileId)
    const data = await http(`/eating-profiles/${id}`)
    return normalizeEatingProfile(data, { useOverlay: true, source: 'api' })
  },

  /**
   * Tạo mới hồ sơ ăn uống với đầy đủ `birth_year`, `sex`, `activity_level` (`POST /api/v1/eating-profiles`).
   *
   * Đầu vào: data (object) — Thông tin hồ sơ từ biểu mẫu.
   * Đầu ra: Promise<object> — Hồ sơ mới đã chuẩn hóa.
   */
  async create(data) {
    const payload = buildEatingProfileCreatePayload(data)
    const created = await http('/eating-profiles', {
      method: 'POST',
      body: payload,
    })

    const createdId = created?.profile_id ?? created?.id
    if (createdId != null) {
      saveProfileUiMeta(createdId, {
        role: data.role,
        likes: Array.isArray(data.likes) ? data.likes : [],
        allergies: Array.isArray(data.allergies) ? data.allergies : [],
      })
      // Nếu Backend chưa trả về cột mới (chưa merge), lưu tạm overlay để UI phản ánh ngay
      if (!Number.isInteger(created?.birth_year) || !SEX_VALUES.includes(created?.sex)) {
        saveNutritionOverlay(createdId, payload)
      }
    }

    return normalizeEatingProfile(created, { useOverlay: true, source: 'api' })
  },

  /**
   * Cập nhật hồ sơ ăn uống qua `PUT /api/v1/eating-profiles/{profile_id}`.
   *
   * Đầu vào:
   *   profileId (number): ID hồ sơ cần cập nhật.
   *   data (object): Dữ liệu chỉnh sửa.
   * Đầu ra: Promise<object>
   */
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
   *
   * Đầu vào:
   *   profileId (number): ID hồ sơ cần vá dữ liệu.
   *   data (object): Các trường cần cập nhật.
   * Đầu ra: Promise<object>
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

  /**
   * Xóa hồ sơ ăn uống (`DELETE /api/v1/eating-profiles/{profile_id}`).
   *
   * Đầu vào: profileId (number)
   * Đầu ra: Promise<null>
   */
  async remove(profileId) {
    const id = assertValidProfileId(profileId)
    await http(`/eating-profiles/${id}`, { method: 'DELETE' })
    removeProfileUiMeta(id)
    removeNutritionOverlay(id)
    return null
  },
}
