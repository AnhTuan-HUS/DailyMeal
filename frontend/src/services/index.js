/**
 * @file services/index.js
 * @description Tập hợp các Service gọi API nghiệp vụ kết nối trực tiếp với FastAPI Backend (`/api/v1/*`).
 * Đóng vai trò lớp trung gian chuẩn hóa dữ liệu giữa Giao diện React (Pages/Components) và HTTP Client (`http.js`).
 */
import { http } from './http'
import dishFallback from '@/assets/dish-fallback.svg'

export {
  rolesApi,
  permissionsApi,
  userRolesApi,
  validateRoleName,
  validatePermissionName,
  isProtectedRole,
  SYSTEM_PROTECTED_ROLES,
} from './rbacApi'

/**
 * Nhóm API kiểm tra trạng thái hoạt động của máy chủ Backend (`GET /health`).
 */
export const healthApi = {
  async ping() {
    const res = await fetch('/health', {
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
    })
    if (!res.ok) throw new Error(`Health check HTTP ${res.status}`)
    return res.json()
  },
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
  // Nếu đã là đối tượng chuẩn hóa sẵn trên client thì trả về luôn
  if (apiRecipe.id && Array.isArray(apiRecipe.steps) && typeof apiRecipe.name === 'string' && !apiRecipe.recipe_id) {
    return apiRecipe
  }

  const id = apiRecipe.recipe_id ?? apiRecipe.id
  const name = (apiRecipe.recipe_name ?? apiRecipe.name ?? 'Món ăn gia đình').trim()
  const dishTypeName = apiRecipe.dish_type?.dish_type_name || 'main'
  const dishTypeLabel = DISH_TYPE_VI_LABELS[dishTypeName] || dishTypeName
  const methodName = apiRecipe.cooking_method?.method_name || ''
  const time = Number(apiRecipe.cooking_time ?? apiRecipe.time ?? 20) || 20
  const servings = Number(apiRecipe.servings ?? 2) || 2

  const rawIngredients = Array.isArray(apiRecipe.ingredients) ? apiRecipe.ingredients : []
  const ingredientLines = rawIngredients
    .map(formatRecipeIngredientLine)
    .filter(Boolean)

  // Tách danh sách bước chế biến từ `steps` (bảng recipe_step) hoặc từ chuỗi `instructions`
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

  // Mô tả ngắn gọn: nếu DB lưu trùng tên món thì tự sinh câu mô tả tự nhiên từ thành phần nguyên liệu
  const rawDesc = (apiRecipe.description || '').trim()
  let desc = rawDesc
  if (!desc || desc.toLowerCase() === name.toLowerCase()) {
    const sampleIngs = rawIngredients
      .slice(0, 3)
      .map(i => i?.ingredient_name)
      .filter(Boolean)
    desc =
      sampleIngs.length > 0
        ? `${dishTypeLabel}${methodName ? ` (${methodName})` : ''} kết hợp ${sampleIngs.join(', ')}.`
        : `${dishTypeLabel} thơm ngon, dễ chuẩn bị trong ${time} phút cho bữa cơm nhà.`
  }

  // Ước tính năng lượng tham khảo cho mỗi khẩu phần dựa trên thành phần và phương pháp nấu
  const methodFactor = apiRecipe.cooking_method_id === 5 ? 95 : apiRecipe.cooking_method_id === 1 ? 70 : 40
  const estKcal = Math.max(110, Math.min(680, Math.round(120 + rawIngredients.length * 22 + methodFactor)))

  return {
    id,
    recipe_id: id,
    name,
    category: methodName || dishTypeLabel,
    dishTypeLabel,
    dishTypeName,
    dish_type_id: apiRecipe.dish_type_id ?? apiRecipe.dish_type?.dish_type_id ?? 1,
    cooking_method_id: apiRecipe.cooking_method_id ?? apiRecipe.cooking_method?.cooking_method_id ?? 1,
    cookingMethodName: methodName,
    type: DISH_TYPE_TO_UI_GROUP[dishTypeName] || 'man',
    time,
    servings,
    cal: apiRecipe.cal || `${estKcal} kcal`,
    img: apiRecipe.image_url || apiRecipe.img || dishFallback,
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

/**
 * Nhóm API Danh mục Loại món ăn — Kết nối với `backend/app/api/v1/endpoints/dish_types.py`.
 */
export const dishTypesApi = {
  async list() {
    const items = await http('/dish-types')
    return (items || []).map(item => ({
      ...item,
      label: DISH_TYPE_VI_LABELS[item.dish_type_name] || item.dish_type_name,
    }))
  },
}

/**
 * Nhóm API Danh mục Nguyên liệu & Dinh dưỡng — Kết nối đầy đủ 5 API của `endpoints/ingredients.py`.
 */
export const ingredientsApi = {
  async list(params = {}) {
    const envelope = await http('/ingredients', { params, rawEnvelope: true })
    return {
      items: envelope?.data || [],
      meta: envelope?.meta || { page: 1, limit: 20, total_items: 0, total_pages: 1 },
    }
  },

  get(ingredientId) {
    return http(`/ingredients/${ingredientId}`)
  },

  create(payload) {
    return http('/ingredients', { method: 'POST', body: payload })
  },

  update(ingredientId, payload) {
    return http(`/ingredients/${ingredientId}`, { method: 'PUT', body: payload })
  },

  remove(ingredientId) {
    return http(`/ingredients/${ingredientId}`, { method: 'DELETE' })
  },
}

/**
 * Nhóm API Tài khoản cá nhân — Kết nối tới `/api/v1/users/*`.
 */
export const usersApi = {
  getMe: () => http('/users/me'),
  updateMe: payload => http('/users/me', { method: 'PATCH', body: payload }),
  changePassword: payload => http('/users/me/password', { method: 'PATCH', body: payload }),
  uploadAvatar: file => {
    const fd = new FormData()
    fd.append('file', file)
    return http('/users/me/avatar', { method: 'POST', body: fd })
  },
}

/**
 * Nhóm API Công thức món ăn — Kết nối đầy đủ 5 API của `backend/app/api/v1/endpoints/recipes.py`.
 */
export const recipesApi = {
  /**
   * Tra cứu, tìm kiếm, lọc và phân trang công thức món ăn (`GET /api/v1/recipes`).
   */
  async list(params = {}) {
    const envelope = await http('/recipes', { params, rawEnvelope: true })
    const rawItems = Array.isArray(envelope?.data) ? envelope.data : []
    return {
      items: rawItems.map(normalizeRecipe),
      rawItems,
      meta: envelope?.meta || {
        page: Number(params.page) || 1,
        limit: Number(params.limit) || 20,
        total_items: rawItems.length,
        total_pages: 1,
      },
    }
  },

  /**
   * Xem chi tiết công thức, nguyên liệu định lượng và các bước chế biến (`GET /api/v1/recipes/{id}`).
   */
  async get(recipeId) {
    const data = await http(`/recipes/${recipeId}`)
    return normalizeRecipe(data)
  },

  /**
   * Thêm công thức món ăn mới kèm nguyên liệu và bước làm (`POST /api/v1/recipes`).
   */
  async create(payload) {
    const data = await http('/recipes', { method: 'POST', body: payload })
    return normalizeRecipe(data)
  },

  /**
   * Cập nhật công thức món ăn và đồng bộ nguyên liệu / bước làm (`PUT /api/v1/recipes/{id}`).
   */
  async update(recipeId, payload) {
    const data = await http(`/recipes/${recipeId}`, { method: 'PUT', body: payload })
    return normalizeRecipe(data)
  },

  /**
   * Xóa công thức món ăn khỏi hệ thống (`DELETE /api/v1/recipes/{id}`).
   */
  remove(recipeId) {
    return http(`/recipes/${recipeId}`, { method: 'DELETE' })
  },
}
