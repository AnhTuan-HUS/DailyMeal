/**
 * @file utils/recipeNutrition.js
 * @description Bộ tính toán dinh dưỡng thực tế hoàn toàn ở phía Frontend bằng dữ liệu chuẩn từ PostgreSQL:
 *   - Tận dụng `GET /api/v1/recipes/{id}` (lấy định lượng nguyên liệu thật) và `GET /api/v1/ingredients/{id}`
 *     (lấy hàm lượng `energy_kcal`, `protein_g`, `carb_g`, `fat_g`, `fiber_g` trên 100g & tỷ lệ thải bỏ).
 *   - Có bộ nhớ đệm cấp module (Map) cho cả công thức lẫn nguyên liệu để tránh gọi trùng lặp API.
 *   - Cung cấp tiện ích tính tỷ lệ 4 nhóm chất (Carb, Protein, Fat, Fiber), mục tiêu kcal/ngày theo Vietnam RDA 2016
 *     và đánh giá độ cân bằng của mâm cơm.
 */
import { ingredientsApi, recipesApi } from '@/services'

/** Danh mục 4 nhóm chất dinh dưỡng chính cho thanh tổng quan & biểu đồ vòng tròn. */
export const MACRO_SERIES = [
  { key: 'carb',    label: 'Carbohydrate (Carbs)', color: '#1e6b43', kcalPerGram: 4 },
  { key: 'protein', label: 'Protein',              color: '#56a985', kcalPerGram: 4 },
  { key: 'fat',     label: 'Chất béo (Fat)',       color: '#efa739', kcalPerGram: 9 },
  { key: 'fiber',   label: 'Chất xơ (Fiber)',      color: '#e47b33', kcalPerGram: 2 },
]

/** Bảng ánh xạ tên chất dinh dưỡng trong bảng `nutrient` của PostgreSQL sang khóa chuẩn hóa UI. */
const DB_NUTRIENT_MAP = {
  energy_kcal: 'kcal',
  protein_g: 'protein',
  carb_g: 'carb',
  fat_g: 'fat',
  fiber_g: 'fiber',
}

/** Bảng quy đổi phổ biến sang gram cho đơn vị nấu ăn Việt Nam (đồng bộ với `ingredient_unit_conversion`). */
const UNIT_TO_GRAMS = {
  g: 1,
  gr: 1,
  gram: 1,
  gam: 1,
  kg: 1000,
  ml: 1,
  l: 1000,
  lit: 1000,
  'lít': 1000,
  'muỗng cà phê': 5,
  'thìa cà phê': 5,
  mcf: 5,
  'muỗng canh': 15,
  'thìa canh': 15,
  'muỗng': 12,
  'thìa': 12,
  'chén': 150,
  'bát': 180,
  'tô': 250,
  'quả': 60,
  'trái': 60,
  'củ': 80,
  'cái': 70,
  'bó': 200,
  'mớ': 180,
  'tép': 6,
  'nhánh': 8,
  'cây': 25,
  'lá': 5,
  'miếng': 60,
  'lát': 25,
  'khúc': 80,
  'con': 90,
  'bìa': 120,
  'hộp': 150,
  'gói': 80,
  'lon': 160,
  'phần': 100,
  'ít': 10,
}

/** Bộ nhớ đệm cấp phiên cho chi tiết nguyên liệu (`ingredient_id -> IngredientOut`). */
const ingredientDetailCache = new Map()
const ingredientInFlight = new Map()

/** Bộ nhớ đệm cấp phiên cho vector dinh dưỡng đã tính của từng công thức (`recipe_id -> nutrition`). */
const recipeNutritionCache = new Map()

/**
 * Quy đổi định lượng nguyên liệu sang khối lượng gram ước tính.
 *
 * @param {number} quantity - Số lượng nguyên liệu trong công thức.
 * @param {string} unit - Đơn vị đo (VD: `'g'`, `'quả'`, `'muỗng canh'`).
 * @param {string} [ingredientName] - Tên nguyên liệu giúp tinh chỉnh quy đổi cho vài mục đặc thù.
 * @returns {number} Khối lượng tính bằng gram.
 */
function estimateUnitGrams(quantity, unit, ingredientName = '') {
  const qty = Number(quantity)
  if (!Number.isFinite(qty) || qty <= 0) return 0

  const u = String(unit || 'g').trim().toLowerCase()
  const name = String(ingredientName || '').toLowerCase()

  if (u === 'quả' || u === 'trái') {
    if (name.includes('trứng cút')) return qty * 12
    if (name.includes('trứng')) return qty * 55
    if (name.includes('cà tím') || name.includes('bí')) return qty * 180
    if (name.includes('cà chua')) return qty * 90
    if (name.includes('chanh') || name.includes('ớt')) return qty * 15
  }
  if (u === 'củ') {
    if (name.includes('tỏi') || name.includes('hành')) return qty * 25
    if (name.includes('khoai') || name.includes('cà rốt') || name.includes('củ cải')) return qty * 130
  }
  if (u === 'cái' && name.includes('atiso')) return qty * 160
  if (u === 'con') {
    if (name.includes('tôm')) return qty * 25
    if (name.includes('cá')) return qty * 300
    if (name.includes('gà') || name.includes('vịt')) return qty * 1200
  }

  const perUnit = UNIT_TO_GRAMS[u]
  return perUnit ? qty * perUnit : qty * 50
}

/**
 * Tải chi tiết 1 nguyên liệu từ Backend `/api/v1/ingredients/{id}` có cache chống gọi trùng.
 *
 * @param {number} ingredientId - Mã nguyên liệu trong PostgreSQL.
 * @returns {Promise<object | null>}
 */
async function fetchIngredientCached(ingredientId) {
  const id = Number(ingredientId)
  if (!Number.isInteger(id) || id <= 0) return null
  if (ingredientDetailCache.has(id)) return ingredientDetailCache.get(id)
  if (ingredientInFlight.has(id)) return ingredientInFlight.get(id)

  const req = ingredientsApi
    .get(id)
    .then(data => {
      ingredientDetailCache.set(id, data || null)
      return data || null
    })
    .catch(() => null)
    .finally(() => {
      ingredientInFlight.delete(id)
    })

  ingredientInFlight.set(id, req)
  return req
}

/**
 * Tạo vector dinh dưỡng dự phòng hợp lý từ kcal ước lượng khi công thức chưa kịp nạp chi tiết nguyên liệu.
 *
 * @param {object} dish - Đối tượng công thức món ăn.
 * @returns {{ kcal: number, protein: number, carb: number, fat: number, fiber: number, isReal: boolean }}
 */
export function buildFallbackDishNutrition(dish) {
  const kcalMatch = String(dish?.cal || '').match(/(\d+)/)
  const kcal = Math.max(80, Number(dish?.kcal) || (kcalMatch ? Number(kcalMatch[1]) : 280))
  const type = dish?.type || 'man'

  // Tỷ lệ mặc định theo đặc trưng nhóm món Việt (chỉ dùng tức thời trước khi có số liệu thật từ DB)
  const split =
    type === 'rau'
      ? { carb: 0.44, protein: 0.16, fat: 0.22, fiber: 0.18 }
      : type === 'canh'
        ? { carb: 0.36, protein: 0.32, fat: 0.2, fiber: 0.12 }
        : { carb: 0.34, protein: 0.34, fat: 0.26, fiber: 0.06 }

  return {
    kcal: Math.round(kcal),
    carb: Math.round((kcal * split.carb) / 4),
    protein: Math.round((kcal * split.protein) / 4),
    fat: Math.round((kcal * split.fat) / 9),
    fiber: Math.max(1, Math.round((kcal * split.fiber) / 2)),
    isReal: false,
  }
}

/**
 * Tính toán vector dinh dưỡng thực tế cho 1 món ăn từ danh sách nguyên liệu + bảng dinh dưỡng DB.
 *
 * @param {object} recipe - Công thức đã có `rawIngredients`.
 * @param {Map<number, object>} ingredientMap - Bản đồ `ingredient_id -> IngredientOut`.
 * @returns {{ kcal: number, protein: number, carb: number, fat: number, fiber: number, isReal: boolean }}
 */
function calculateRealDishNutrition(recipe, ingredientMap) {
  const rawIngs = Array.isArray(recipe?.rawIngredients) ? recipe.rawIngredients : []
  if (rawIngs.length === 0) return buildFallbackDishNutrition(recipe)

  const baseServings = Number(recipe?.servings) > 0 ? Number(recipe.servings) : 1
  const scale = 1 / baseServings
  const totals = { kcal: 0, protein: 0, carb: 0, fat: 0, fiber: 0 }
  let matchedNutrientCount = 0

  rawIngs.forEach(ri => {
    const ingId = Number(ri?.ingredient_id)
    const detail = ingredientMap.get(ingId)
    if (!detail || !Array.isArray(detail.nutrients) || detail.nutrients.length === 0) return

    const rawGrams = estimateUnitGrams(
      Number(ri?.quantity) * scale,
      ri?.unit,
      ri?.ingredient_name || detail.ingredient_name
    )
    const wasteRate = Math.max(0, Math.min(100, Number(detail.waste_rate_percent) || 0))
    const edibleGrams = rawGrams * (1 - wasteRate / 100)
    const qtyFactor = edibleGrams / 100

    detail.nutrients.forEach(n => {
      const key = DB_NUTRIENT_MAP[n?.nutrient_name]
      if (!key) return
      const amount = Number(n?.nutrient_amount) || 0
      if (amount > 0) {
        totals[key] += amount * qtyFactor
        matchedNutrientCount += 1
      }
    })
  })

  if (matchedNutrientCount === 0 || totals.kcal <= 0) {
    return buildFallbackDishNutrition(recipe)
  }

  return {
    kcal: Math.round(totals.kcal),
    protein: Math.round(totals.protein),
    carb: Math.round(totals.carb),
    fat: Math.round(totals.fat),
    fiber: Math.round(totals.fiber),
    isReal: true,
  }
}

/**
 * Nạp dinh dưỡng thực tế từ PostgreSQL cho toàn bộ các món ăn trong thực đơn hôm nay.
 *
 * @param {Array<object>} dishes - Danh sách đối tượng công thức món ăn.
 * @param {(dish: object) => void} [onCacheRecipe] - Callback lưu lại công thức đầy đủ vào `dishCache`.
 * @returns {Promise<Record<number, { kcal: number, protein: number, carb: number, fat: number, fiber: number, isReal: boolean }>>}
 */
export async function fetchTodayNutritionMap(dishes, onCacheRecipe) {
  const uniqueDishes = []
  const seen = new Set()
  ;(Array.isArray(dishes) ? dishes : []).forEach(d => {
    if (d?.id && !seen.has(d.id)) {
      seen.add(d.id)
      uniqueDishes.push(d)
    }
  })

  const result = {}
  const pendingRecipes = []

  uniqueDishes.forEach(d => {
    if (recipeNutritionCache.has(d.id)) {
      result[d.id] = recipeNutritionCache.get(d.id)
    } else {
      pendingRecipes.push(d)
    }
  })

  if (pendingRecipes.length === 0) return result

  // 1. Nạp chi tiết công thức cho những món chưa có `rawIngredients`
  const hydratedRecipes = await Promise.all(
    pendingRecipes.map(async d => {
      if (Array.isArray(d.rawIngredients) && d.rawIngredients.length > 0) {
        return d
      }
      try {
        const full = await recipesApi.get(d.id)
        if (full) {
          onCacheRecipe?.(full)
          return full
        }
      } catch {
        // Dùng dữ liệu hiện có nếu mạng gián đoạn
      }
      return d
    })
  )

  // 2. Gom danh sách `ingredient_id` duy nhất và nạp bảng dinh dưỡng từ `/api/v1/ingredients/{id}`
  const ingredientIds = new Set()
  hydratedRecipes.forEach(r => {
    if (Array.isArray(r?.rawIngredients)) {
      r.rawIngredients.forEach(ri => {
        const id = Number(ri?.ingredient_id)
        if (Number.isInteger(id) && id > 0) ingredientIds.add(id)
      })
    }
  })

  const ingredientEntries = await Promise.all(
    Array.from(ingredientIds).map(async id => [id, await fetchIngredientCached(id)])
  )
  const ingredientMap = new Map(ingredientEntries.filter(([, val]) => Boolean(val)))

  // 3. Tính vector dinh dưỡng thật và lưu vào cache
  hydratedRecipes.forEach(r => {
    const computed = calculateRealDishNutrition(r, ingredientMap)
    recipeNutritionCache.set(r.id, computed)
    result[r.id] = computed
  })

  return result
}

/**
 * Cộng dồn vector dinh dưỡng của nhiều món ăn trong 1 bữa hoặc cả ngày.
 *
 * @param {Array<{ kcal: number, protein: number, carb: number, fat: number, fiber: number }>} list
 * @returns {{ kcal: number, protein: number, carb: number, fat: number, fiber: number }}
 */
export function sumNutrition(list) {
  return (Array.isArray(list) ? list : []).reduce(
    (acc, item) => ({
      kcal: acc.kcal + (Number(item?.kcal) || 0),
      protein: acc.protein + (Number(item?.protein) || 0),
      carb: acc.carb + (Number(item?.carb) || 0),
      fat: acc.fat + (Number(item?.fat) || 0),
      fiber: acc.fiber + (Number(item?.fiber) || 0),
    }),
    { kcal: 0, protein: 0, carb: 0, fat: 0, fiber: 0 }
  )
}

/**
 * Tính tỷ lệ phần trăm của 4 nhóm chất (Carb, Protein, Fat, Fiber) sao cho tổng luôn bằng 100%
 * theo đóng góp năng lượng Atwater (`4 / 4 / 9 / 2`) để vẽ thanh tiến độ & vòng tròn chuẩn xác.
 *
 * @param {{ kcal: number, protein: number, carb: number, fat: number, fiber: number }} nut
 * @returns {Array<{ key: string, label: string, color: string, grams: number, pct: number }>}
 */
export function computeMacroDistribution(nut) {
  const weights = MACRO_SERIES.map(s => {
    const grams = Math.max(0, Number(nut?.[s.key]) || 0)
    return { ...s, grams, weight: grams * s.kcalPerGram }
  })
  const totalWeight = weights.reduce((sum, w) => sum + w.weight, 0)

  if (totalWeight <= 0) {
    return weights.map(w => ({
      key: w.key,
      label: w.label,
      color: w.color,
      grams: 0,
      pct: 0,
    }))
  }

  // Làm tròn phần trăm bằng phương pháp phần dư lớn nhất để tổng 4 mục luôn đúng 100%
  const exact = weights.map(w => (w.weight / totalWeight) * 100)
  const floored = exact.map(v => Math.floor(v))
  let remainder = 100 - floored.reduce((a, b) => a + b, 0)
  const order = exact
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac)

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floored[order[i].idx] += 1
    remainder -= 1
  }

  return weights.map((w, idx) => ({
    key: w.key,
    label: w.label,
    color: w.color,
    grams: Math.round(w.grams),
    pct: floored[idx],
  }))
}

/**
 * Ước tính mục tiêu năng lượng 1 ngày (chuẩn 1 người theo Vietnam RDA 2016) dựa trên hồ sơ gia đình.
 *
 * @param {Array<object>} members - Danh sách thành viên gia đình.
 * @returns {number} Mục tiêu năng lượng `kcal/ngày`.
 */
export function estimateDailyTargetKcal(members) {
  if (!Array.isArray(members) || members.length === 0) return 2200
  const currentYear = new Date().getFullYear()
  let total = 0
  let count = 0

  members.forEach(m => {
    const age = m?.birth_year ? Math.max(1, currentYear - Number(m.birth_year)) : m?.isChild ? 8 : m?.isElderly ? 65 : 30
    const isFemale = m?.sex === 'FEMALE'
    const act = m?.activity_level || 'MODERATE'
    let base = isFemale ? 1950 : 2300
    if (age <= 5) base = 1250
    else if (age <= 11) base = 1750
    else if (age <= 19) base = isFemale ? 2100 : 2700
    else if (age >= 60) base = isFemale ? 1750 : 2050

    if (act === 'LIGHT') base = Math.round(base * 0.9)
    else if (act === 'HEAVY') base = Math.round(base * 1.12)

    total += base
    count += 1
  })

  if (count === 0) return 2200
  // Làm tròn tới bội số 50 kcal để hiển thị đẹp mắt trên thanh tổng quan cả ngày
  return Math.round(total / count / 50) * 50
}

/**
 * Đánh giá nhanh độ cân bằng dinh dưỡng của 1 mâm cơm dựa trên 4 nhóm chất.
 *
 * @param {{ kcal: number, protein: number, carb: number, fat: number, fiber: number }} nut
 * @param {number} dishCount - Số món trong bữa đang xem.
 * @returns {{ tone: 'good' | 'warn' | 'empty', text: string }}
 */
export function evaluateMealBalance(nut, dishCount) {
  if (!dishCount || (Number(nut?.kcal) || 0) <= 0) {
    return {
      tone: 'empty',
      text: 'Chưa có món ăn trong bữa này',
    }
  }
  const dist = computeMacroDistribution(nut)
  const byKey = Object.fromEntries(dist.map(d => [d.key, d]))
  const fiberG = byKey.fiber?.grams || 0
  const fatPct = byKey.fat?.pct || 0
  const proteinPct = byKey.protein?.pct || 0

  if (dishCount >= 2 && fiberG >= 4 && fatPct <= 42 && proteinPct >= 14) {
    return {
      tone: 'good',
      text: 'Thực đơn đạt chuẩn cân bằng dinh dưỡng',
    }
  }
  if (fiberG < 4) {
    return {
      tone: 'warn',
      text: 'Gợi ý: Nên bổ sung thêm món rau hoặc canh để tăng chất xơ',
    }
  }
  if (fatPct > 42) {
    return {
      tone: 'warn',
      text: 'Hàm lượng chất béo hơi cao, có thể cân bằng thêm món luộc/canh',
    }
  }
  return {
    tone: 'good',
    text: 'Cơ cấu dinh dưỡng hài hòa cho bữa ăn gia đình',
  }
}
