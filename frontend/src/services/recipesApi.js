/**
 * @file services/recipesApi.js
 * @description Service quản lý Công thức món ăn (`/api/v1/recipes`) & Loại món ăn (`/api/v1/dish-types`),
 * kèm danh mục phương pháp chế biến và bộ chuẩn hóa `normalizeRecipe` dùng chung toàn ứng dụng.
 */
import { http } from './http'
import dishFallback from '@/assets/dish-fallback.svg'
import heroMealPhoto from '@/assets/landing-hero-meal.jpg'
import slidePhoto2 from '@/assets/landing-hero-slide-2.jpg'
import slidePhoto3 from '@/assets/landing-hero-slide-3.jpg'
import slidePhoto4 from '@/assets/landing-hero-slide-4.jpg'
import slidePhoto5 from '@/assets/landing-hero-slide-5.jpg'
import ctaBowlPhoto from '@/assets/landing-cta-bowl.jpg'

const FOOD_FALLBACK_PHOTOS = [
  heroMealPhoto,
  slidePhoto2,
  slidePhoto3,
  slidePhoto4,
  slidePhoto5,
  ctaBowlPhoto,
]

export function getFoodFallbackPhoto(id) {
  const idx = Math.abs(Number(id) || 0) % FOOD_FALLBACK_PHOTOS.length
  return FOOD_FALLBACK_PHOTOS[idx] || dishFallback
}

const UNCLEAN_VIDEO_THUMB_RE = /(ytimg\.com|youtube\.com|youtu\.be|ggpht\.com|tiktokcdn|fbcdn|\/maxresdefault\.|\/hqdefault\.|\/mqdefault\.|\/sddefault\.)/i

export function sanitizeFoodImageUrl(url, id) {
  const raw = String(url || '').trim()
  if (!raw || UNCLEAN_VIDEO_THUMB_RE.test(raw)) {
    return getFoodFallbackPhoto(id)
  }
  return raw
}

export function stripDishEmoji(text) {
  return String(text || '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function inferCategoryLabel(dishName, dbMethodName, dishTypeLabel) {
  const lower = String(dishName || '').toLowerCase()
  if (/(chiên|rán|giòn|tẩm bột)/.test(lower)) return 'Món chiên / Rán'
  if (/(nướng|quay|áp chảo)/.test(lower)) return 'Món nướng / Áp chảo'
  if (/(\bxào\b|rang)/.test(lower)) return 'Món xào / Rang'
  if (/(\bkho\b|\brim\b|om\b)/.test(lower)) return 'Kho / Rim'
  if (/(canh|súp|cháo|lẩu)/.test(lower)) return 'Món canh / Súp'
  if (/(gỏi|nộm|trộn|salad)/.test(lower)) return 'Nộm / Gỏi'
  if (/(luộc|hấp)/.test(lower)) return 'Luộc / Hấp'
  if (/(bún|phở|miến|mì|hủ tiếu|xôi|bánh)/.test(lower)) return 'Món nước & Bún phở'
  return dbMethodName || dishTypeLabel || 'Món gia đình'
}

function capitalizeFirst(str) {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1)
}

/** Từ điển ánh xạ mã loại món ăn trong CSDL (`dish_type_name`) sang nhãn hiển thị tiếng Việt. */
export const DISH_TYPE_VI_LABELS = {
  main: 'Món mặn chính',
  soup: 'Món canh',
  side: 'Món ăn kèm / Xào',
  staple: 'Món tinh bột',
  appetizer_condiment: 'Khai vị & Nước chấm',
  dessert: 'Tráng miệng',
}

/** Ánh xạ `dish_type_name` từ Backend sang nhóm phân loại rút gọn trên UI (`man`, `canh`, `rau`). */
export const DISH_TYPE_TO_UI_GROUP = {
  main: 'man',
  staple: 'man',
  soup: 'canh',
  side: 'rau',
  appetizer_condiment: 'rau',
  dessert: 'rau',
}

/** Danh mục chuẩn 8 phương pháp chế biến trong bảng `cooking_method` của PostgreSQL. */
export const COOKING_METHODS = [
  { cooking_method_id: 1, method_code: 'braised', method_name: 'Kho / Rim' },
  { cooking_method_id: 2, method_code: 'boiled_soup', method_name: 'Nấu canh / Hầm' },
  { cooking_method_id: 3, method_code: 'boiled_steamed', method_name: 'Luộc / Hấp' },
  { cooking_method_id: 4, method_code: 'stir_fried', method_name: 'Xào' },
  { cooking_method_id: 5, method_code: 'pan_fried', method_name: 'Rán / Chiên' },
  { cooking_method_id: 6, method_code: 'stewed', method_name: 'Hầm nhừ / Tiềm' },
  { cooking_method_id: 7, method_code: 'grilled', method_name: 'Nướng' },
  { cooking_method_id: 8, method_code: 'tossed_salad', method_name: 'Nộm / Trộn / Gỏi' },
]

function assertValidRecipeId(recipeId) {
  const id = Number(recipeId)
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Mã công thức (recipe_id) không hợp lệ.')
  }
  return id
}

/**
 * Định dạng số lượng nguyên liệu gọn đẹp (bỏ `.0` dư thừa) kèm đơn vị và tên nguyên liệu.
 */
function formatRecipeIngredientLine(item) {
  if (!item) return ''
  if (typeof item === 'string') return item
  const qtyNum = Number(item.quantity)
  const qtyText = Number.isFinite(qtyNum)
    ? Number.isInteger(qtyNum)
      ? String(qtyNum)
      : String(Number(qtyNum.toFixed(2)))
    : ''
  const unitText = (item.unit || '').trim()
  const nameText = (item.ingredient_name || '').trim()
  return [qtyText, unitText, nameText].filter(Boolean).join(' ')
}

/**
 * Chuẩn hóa đối tượng `RecipeOut` từ FastAPI sang cấu trúc Dish đồng nhất cho toàn bộ các trang UI.
 */
export function normalizeRecipe(apiRecipe) {
  if (!apiRecipe) return null
  if (apiRecipe.id && Array.isArray(apiRecipe.steps) && typeof apiRecipe.name === 'string' && !apiRecipe.recipe_id) {
    return apiRecipe
  }

  const id = apiRecipe.recipe_id ?? apiRecipe.id
  const name = stripDishEmoji(apiRecipe.recipe_name ?? apiRecipe.name ?? 'Món ăn gia đình') || 'Món ăn gia đình'
  const dishTypeName = apiRecipe.dish_type?.dish_type_name || 'main'
  const dishTypeLabel = DISH_TYPE_VI_LABELS[dishTypeName] || dishTypeName
  const methodName = apiRecipe.cooking_method?.method_name || ''
  const resolvedCategory = inferCategoryLabel(name, methodName, dishTypeLabel)
  const time = Number(apiRecipe.cooking_time ?? apiRecipe.time ?? 20) || 20
  const servings = Number(apiRecipe.servings ?? 2) || 2

  const rawIngredients = Array.isArray(apiRecipe.ingredients) ? apiRecipe.ingredients : []
  const ingredientLines = rawIngredients
    .map(formatRecipeIngredientLine)
    .filter(Boolean)

  let stepTexts = []
  if (Array.isArray(apiRecipe.steps) && apiRecipe.steps.length > 0) {
    stepTexts = apiRecipe.steps
      .map(s => (typeof s === 'string' ? s : s?.instruction_text || ''))
      .map(line => line.replace(/^Bước\s*\d+\s*[:.-]?\s*/i, '').trim())
      .filter(Boolean)
  }
  if (stepTexts.length === 0 && typeof apiRecipe.instructions === 'string') {
    stepTexts = apiRecipe.instructions
      .split(/\r?\n+/)
      .map(line => line.replace(/^Bước\s*\d+\s*[:.-]?\s*/i, '').trim())
      .filter(Boolean)
  }
  if (stepTexts.length === 0) {
    stepTexts = ['Sơ chế sạch nguyên liệu, chế biến chín tới và nêm nếm vừa khẩu vị gia đình.']
  }

  const rawDesc = stripDishEmoji(apiRecipe.description || '')
  let desc = rawDesc
  if (!desc || desc.toLowerCase() === name.toLowerCase()) {
    const sampleIngs = rawIngredients
      .slice(0, 3)
      .map(i => i?.ingredient_name?.trim())
      .filter(Boolean)
    desc =
      sampleIngs.length > 0
        ? `${capitalizeFirst(sampleIngs.join(', '))}.`
        : `${resolvedCategory} dễ làm tại nhà, hoàn thành trong khoảng ${time} phút.`
  }

  const methodFactor = apiRecipe.cooking_method_id === 5 ? 95 : apiRecipe.cooking_method_id === 1 ? 70 : 40
  const estKcal = Math.max(110, Math.min(680, Math.round(120 + rawIngredients.length * 22 + methodFactor)))

  return {
    id,
    recipe_id: id,
    name,
    category: resolvedCategory,
    dishTypeLabel,
    dishTypeName,
    dish_type_id: apiRecipe.dish_type_id ?? apiRecipe.dish_type?.dish_type_id ?? 1,
    cooking_method_id: apiRecipe.cooking_method_id ?? apiRecipe.dish_type?.cooking_method_id ?? apiRecipe.cooking_method?.cooking_method_id ?? 1,
    cookingMethodName: resolvedCategory,
    type: DISH_TYPE_TO_UI_GROUP[dishTypeName] || 'man',
    time,
    servings,
    cal: apiRecipe.cal || `${estKcal} kcal`,
    img: sanitizeFoodImageUrl(apiRecipe.image_url || apiRecipe.img, id),
    image_url: apiRecipe.image_url || '',
    sourceUrl: apiRecipe.source_url || '',
    desc,
    instructions: apiRecipe.instructions || stepTexts.join('\n'),
    ingredients: ingredientLines.length > 0 ? ingredientLines : ['Gia vị cơ bản bếp Việt'],
    rawIngredients,
    steps: stepTexts,
    rawSteps: Array.isArray(apiRecipe.steps) ? apiRecipe.steps : [],
  }
}

const INT32_MAX = 2147483647

/** Kiểm tra và ép kiểu ID loại món ăn hợp lệ theo giới hạn INT32 của Backend. */
function assertValidDishTypeId(dishTypeId) {
  const id = Number(dishTypeId)
  if (!Number.isInteger(id) || id <= 0 || id > INT32_MAX) {
    throw new Error('Mã loại món ăn (dish_type_id) không hợp lệ.')
  }
  return id
}

/**
 * Chuẩn hóa và kiểm tra hợp lệ tên loại món ăn theo schema `DishTypeCreate` / `DishTypeUpdate`
 * (`min_length=1`, `max_length=100`, tự cắt khoảng trắng thừa).
 *
 * @param {string} rawName - Tên loại món ăn người dùng nhập.
 * @returns {{ value: string, error: string }}
 */
export function validateDishTypeName(rawName) {
  const value = String(rawName ?? '').trim()
  if (!value) {
    return { value: '', error: 'Tên loại món ăn không được để trống.' }
  }
  if (value.length > 100) {
    return { value, error: 'Tên loại món ăn không được vượt quá 100 ký tự.' }
  }
  return { value, error: '' }
}

/** Chuẩn hóa bản ghi `DishTypeOut` trả về từ FastAPI kèm nhãn hiển thị tiếng Việt. */
export function normalizeDishType(item) {
  if (!item) return null
  const name = String(item.dish_type_name ?? '').trim()
  return {
    dish_type_id: Number(item.dish_type_id ?? item.id),
    dish_type_name: name,
    label: DISH_TYPE_VI_LABELS[name] || name,
    uiGroup: DISH_TYPE_TO_UI_GROUP[name] || 'man',
  }
}

/**
 * Nhóm API Danh mục Loại món ăn — Kết nối đầy đủ 5/5 endpoint của `backend/app/api/v1/endpoints/dish_types.py`:
 *   - `GET /api/v1/dish-types?q=...`
 *   - `GET /api/v1/dish-types/{dish_type_id}`
 *   - `POST /api/v1/dish-types`
 *   - `PUT /api/v1/dish-types/{dish_type_id}`
 *   - `DELETE /api/v1/dish-types/{dish_type_id}`
 */
export const dishTypesApi = {
  /** Lấy danh mục loại món ăn, hỗ trợ tìm kiếm theo tên qua query `q` (`GET /api/v1/dish-types`). */
  async list(params = {}) {
    const cleanQ = String(params?.q ?? '').trim()
    const items = await http('/dish-types', {
      params: cleanQ ? { q: cleanQ } : undefined,
    })
    return (Array.isArray(items) ? items : []).map(normalizeDishType).filter(Boolean)
  },

  /** Xem chi tiết một loại món ăn theo ID (`GET /api/v1/dish-types/{dish_type_id}`). */
  async get(dishTypeId) {
    const id = assertValidDishTypeId(dishTypeId)
    const data = await http(`/dish-types/${id}`)
    return normalizeDishType(data)
  },

  /** Tạo mới loại món ăn trong danh mục (`POST /api/v1/dish-types`). */
  async create(payload) {
    const { value, error } = validateDishTypeName(payload?.dish_type_name ?? payload)
    if (error) throw new Error(error)
    const data = await http('/dish-types', {
      method: 'POST',
      body: { dish_type_name: value },
    })
    return normalizeDishType(data)
  },

  /** Cập nhật tên loại món ăn theo ID (`PUT /api/v1/dish-types/{dish_type_id}`). */
  async update(dishTypeId, payload) {
    const id = assertValidDishTypeId(dishTypeId)
    const { value, error } = validateDishTypeName(payload?.dish_type_name ?? payload)
    if (error) throw new Error(error)
    const data = await http(`/dish-types/${id}`, {
      method: 'PUT',
      body: { dish_type_name: value },
    })
    return normalizeDishType(data)
  },

  /** Xóa loại món ăn khỏi danh mục nếu không bị công thức nào tham chiếu (`DELETE /api/v1/dish-types/{dish_type_id}`). */
  remove(dishTypeId) {
    const id = assertValidDishTypeId(dishTypeId)
    return http(`/dish-types/${id}`, { method: 'DELETE' })
  },
}

/**
 * Nhóm API Công thức món ăn — Kết nối đầy đủ 5 API của `backend/app/api/v1/endpoints/recipes.py`.
 */
export const recipesApi = {
  /**
   * Tra cứu, tìm kiếm, lọc và phân trang công thức món ăn (`GET /api/v1/recipes`).
   * Tự động quy đổi tham số cũ `max_time` sang `max_cook_time` để khớp hợp đồng Backend.
   *
   * @param {Record<string, any>} [params] - Bộ lọc truy vấn danh sách công thức.
   * @returns {Promise<{ items: Array, rawItems: Array, meta: object }>}
   */
  async list(params = {}) {
    const queryParams = { ...params }
    if (queryParams.max_time !== undefined && queryParams.max_cook_time === undefined) {
      queryParams.max_cook_time = queryParams.max_time
    }
    delete queryParams.max_time

    const envelope = await http('/recipes', { params: queryParams, rawEnvelope: true })
    const rawItems = Array.isArray(envelope?.data) ? envelope.data : []
    return {
      items: rawItems.map(normalizeRecipe),
      rawItems,
      meta: envelope?.meta || {
        page: Number(queryParams.page) || 1,
        limit: Number(queryParams.limit) || 20,
        total_items: rawItems.length,
        total_pages: 1,
      },
    }
  },

  /** Xem chi tiết công thức, nguyên liệu định lượng và các bước chế biến (`GET /api/v1/recipes/{id}`). */
  async get(recipeId) {
    const id = assertValidRecipeId(recipeId)
    const data = await http(`/recipes/${id}`)
    return normalizeRecipe(data)
  },

  /** Thêm công thức món ăn mới kèm nguyên liệu và bước làm (`POST /api/v1/recipes`). */
  async create(payload) {
    const data = await http('/recipes', { method: 'POST', body: payload })
    return normalizeRecipe(data)
  },

  /** Cập nhật công thức món ăn và đồng bộ nguyên liệu / bước làm (`PUT /api/v1/recipes/{id}`). */
  async update(recipeId, payload) {
    const id = assertValidRecipeId(recipeId)
    const data = await http(`/recipes/${id}`, { method: 'PUT', body: payload })
    return normalizeRecipe(data)
  },

  /** Xóa công thức món ăn khỏi hệ thống (`DELETE /api/v1/recipes/{id}`). */
  remove(recipeId) {
    const id = assertValidRecipeId(recipeId)
    return http(`/recipes/${id}`, { method: 'DELETE' })
  },

  /** Dựng lại và ghi đè chỉ mục gợi ý công thức trên Redis (`POST /api/v1/recipes/cache/refresh`). */
  refreshCache() {
    return http('/recipes/cache/refresh', { method: 'POST' })
  },
}
