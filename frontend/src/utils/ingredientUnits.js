/**
 * @file utils/ingredientUnits.js
 * @description Bộ ánh xạ và lọc đơn vị tính chuẩn theo dữ liệu thật trong PostgreSQL (`recipe_ingredient`).
 * Chỉ sử dụng đúng 17 đơn vị đang tồn tại trong cơ sở dữ liệu dự án (không dùng đơn vị ngoài DB như
 * `kg`, `lít`, `muỗng`, `phần`), đồng thời lọc đúng các đơn vị hợp lệ cho từng nguyên liệu cụ thể
 * dựa trên bảng công thức đã tải và 14 nhóm thực phẩm (`food_group`) thật của PostgreSQL.
 */

/** Đúng 17 đơn vị tính thật đang tồn tại trong bảng `recipe_ingredient` của PostgreSQL. */
export const DB_REAL_UNITS = [
  'g',
  'ml',
  'quả',
  'củ',
  'cái',
  'tép',
  'con',
  'cây',
  'nhánh',
  'miếng',
  'gói',
  'bó',
  'lát',
  'hộp',
  'bìa',
  'lon',
  'bắp',
]

const DB_UNIT_SET = new Set(DB_REAL_UNITS)

/** Kiểm tra xem đơn vị có nằm trong danh sách 17 đơn vị thật của PostgreSQL hay không. */
export function isRealDbUnit(unit) {
  return DB_UNIT_SET.has(String(unit || '').trim().toLowerCase())
}

/**
 * Tạo biểu thức chính quy khớp nguyên từ/cụm từ tiếng Việt để phân loại đơn vị theo tên nguyên liệu chính xác.
 *
 * @param {string[]} terms - Danh sách từ/cụm từ khóa.
 * @returns {RegExp}
 */
function buildWordMatcher(terms) {
  const escaped = terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return new RegExp(`(^|[^\\p{L}\\p{N}])(?:${escaped})(?=$|[^\\p{L}\\p{N}])`, 'iu')
}

// Nhóm từ khóa nhận diện dạng vật lý thật của nguyên liệu để lọc đơn vị chính xác nhất
const RE_CANNED = buildWordMatcher(['hộp', 'đóng hộp'])
const RE_CAN_DRINK = buildWordMatcher(['bia', 'nước ngọt', 'nước tăng lực', 'coca', 'lon'])
const RE_POWDER_DRY = buildWordMatcher(['bột', 'muối', 'đường', 'hạt nêm', 'mì chính', 'tiêu', 'ngũ vị hương', 'cà ri', 'khô'])
const RE_LIQUID_SAUCE = buildWordMatcher([
  'nước mắm', 'nước tương', 'xì dầu', 'giấm', 'dấm', 'dầu', 'mật ong', 'rượu', 'tương ớt',
  'tương cà', 'tương bần', 'tương đậu', 'mắm tôm', 'mắm ruốc', 'mắm nêm', 'mắm tép', 'nước cốt',
  'nước ép', 'sữa bò tươi', 'sữa dê tươi', 'sữa tươi', 'sữa đặc', 'sữa đậu nành', 'nước dừa', 'nước',
])
const RE_TOFU = buildWordMatcher(['đậu phụ', 'đậu hũ', 'tàu hũ'])
const RE_EGG = buildWordMatcher(['trứng', 'lòng đỏ', 'lòng trắng'])
const RE_GARLIC = buildWordMatcher(['tỏi'])
const RE_CORN = buildWordMatcher(['ngô bắp', 'bắp ngô', 'ngô ngọt', 'ngô non', 'ngô bao tử', 'bắp cải'])
const RE_LEMONGRASS = buildWordMatcher(['sả'])
const RE_LEAFY_BUNCH = buildWordMatcher([
  'rau', 'cải', 'mồng tơi', 'xà lách', 'hành lá', 'hành hoa', 'ngò', 'mùi', 'húng',
  'tía tô', 'kinh giới', 'thì là', 'cần tây', 'cần ta', 'hẹ', 'lá lốt', 'diếp cá', 'tần ô',
  'đọt', 'ngọn', 'bạc hà', 'răm',
])
const RE_BULB_ROOT = buildWordMatcher([
  'củ', 'khoai', 'cà rốt', 'hành tây', 'hành tím', 'hành khô', 'gừng', 'nghệ', 'riềng',
  'sắn', 'su hào', 'cải củ', 'dọc mùng',
])
const RE_FRUIT_VEG = buildWordMatcher([
  'quả', 'cà chua', 'cà tím', 'cà pháo', 'dưa chuột', 'dưa leo', 'bí', 'bầu', 'mướp',
  'khổ qua', 'mướp đắng', 'ớt', 'chanh', 'quất', 'tắc', 'sấu', 'khế', 'dứa', 'thơm',
  'đậu bắp', 'su su', 'đu đủ', 'xoài', 'chuối', 'táo', 'cam', 'quýt', 'bưởi', 'nhãn',
  'vải', 'mận', 'lê', 'dưa hấu', 'thanh long', 'ổi', 'bơ', 'me', 'cà',
])
const RE_POULTRY_SEAFOOD_WHOLE = buildWordMatcher([
  'gà', 'vịt', 'ngan', 'ngỗng', 'bồ câu', 'chim', 'cá', 'tôm', 'mực', 'cua', 'ghẹ',
  'ốc', 'nghêu', 'ngao', 'sò', 'hàu', 'lươn', 'ếch', 'bạch tuộc', 'tép', 'hến',
])
const RE_MEAT_PIECE = buildWordMatcher([
  'cánh', 'đùi', 'chân', 'đuôi', 'đầu', 'tim', 'lưỡi', 'bầu dục', 'xương', 'sườn', 'bắp',
])
const RE_NOODLE_PACK = buildWordMatcher([
  'bún', 'phở', 'miến', 'mỳ', 'mì', 'nui', 'bánh đa', 'bánh tráng', 'hủ tiếu',
])
const RE_BREAD_CAKE = buildWordMatcher(['bánh mỳ', 'bánh mì', 'bánh quẩy', 'bánh'])
const RE_RICE = buildWordMatcher(['gạo', 'nếp'])

/** Đơn vị mặc định theo 14 `food_group` thật trong bảng `ingredient` của PostgreSQL. */
const UNITS_BY_FOOD_GROUP = {
  'Thịt và sản phẩm chế biến': ['g', 'miếng', 'cái'],
  'Thủy sản và sản phẩm chế biến': ['g', 'con', 'miếng', 'lát'],
  'Trứng và sản phẩm chế biến': ['quả', 'cái', 'g'],
  'Sữa và sản phẩm chế biến': ['ml', 'hộp', 'g'],
  'Dầu, mỡ, bơ': ['ml', 'g'],
  'Gia vị, nước chấm': ['g', 'ml'],
  'Nước giải khát, bia, rượu': ['ml', 'lon', 'hộp'],
  'Đồ ngọt (đường, bánh, mứt, kẹo)': ['g', 'gói', 'hộp'],
  'Khoai củ và sản phẩm chế biến': ['củ', 'g'],
  'Quả chín': ['quả', 'g', 'miếng'],
  'Ngũ cốc và sản phẩm chế biến': ['g', 'gói'],
  'Hạt, quả giàu đạm, béo và sản phẩm chế biến': ['g', 'gói'],
  'Rau, quả, củ dùng làm rau': ['g', 'bó', 'củ', 'quả'],
  'Đồ hộp và thức ăn sẵn': ['hộp', 'g'],
}

/**
 * Chuẩn hóa danh sách đơn vị: giữ thứ tự ưu tiên, loại bỏ trùng lặp và chỉ nhận đơn vị có thật trong DB.
 *
 * @param {string[]} units
 * @returns {string[]}
 */
function uniqueRealUnits(units) {
  const seen = new Set()
  const out = []
  units.forEach(u => {
    const clean = String(u || '').trim().toLowerCase()
    if (clean && DB_UNIT_SET.has(clean) && !seen.has(clean)) {
      seen.add(clean)
      out.push(clean)
    }
  })
  return out.length > 0 ? out : ['g']
}

/**
 * Lọc cố định danh sách đơn vị thật hợp lệ cho 1 nguyên liệu cụ thể trong cơ sở dữ liệu DailyMeal.
 *
 * Luồng xác định:
 *   1. Nếu chưa chọn nguyên liệu nào -> trả về trọn bộ 17 đơn vị thật của PostgreSQL.
 *   2. Nếu đã có nguyên liệu (`ingredient_name`, `food_group`, `ingredient_id`):
 *      - Xác định tập đơn vị chuẩn theo `food_group` & đặc tính tên nguyên liệu thật.
 *      - Nếu có dữ liệu đơn vị thật thu thập từ `recipe_ingredient` (đã lọc bỏ nhiễu đơn vị lạc nhóm),
 *        ưu tiên đẩy đơn vị xuất hiện nhiều nhất trong công thức lên đầu làm mặc định.
 *
 * @param {{ ingredient_id?: number, ingredient_name?: string, food_group?: string }|null} ingredient
 * @param {Map<number, string[]>} [recipeUnitsByIngId] - Map `ingredient_id -> danh sách unit theo tần suất từ công thức`.
 * @returns {string[]} Danh sách đơn vị thật đã lọc gọn (phần tử đầu tiên là đơn vị mặc định tốt nhất).
 */
export function getAllowedUnitsForIngredient(ingredient, recipeUnitsByIngId = null) {
  if (!ingredient || !String(ingredient.ingredient_name || '').trim()) {
    return DB_REAL_UNITS
  }

  const name = String(ingredient.ingredient_name || '').trim()
  const lower = name.toLowerCase()
  const fg = String(ingredient.food_group || '').trim()

  let allowed = null

  // 1. Các trường hợp đặc thù rất rõ ràng theo tên nguyên liệu trong DB
  if (RE_CANNED.test(lower)) {
    allowed = ['hộp', 'g']
  } else if (RE_TOFU.test(lower)) {
    allowed = ['bìa', 'miếng', 'g']
  } else if (RE_EGG.test(lower)) {
    allowed = RE_POWDER_DRY.test(lower) ? ['g', 'gói'] : ['quả', 'cái', 'g']
  } else if (RE_GARLIC.test(lower)) {
    allowed = ['tép', 'củ', 'g']
  } else if (RE_LEMONGRASS.test(lower)) {
    allowed = ['cây', 'nhánh', 'g']
  } else if (lower.includes('ngô') && !lower.includes('bắp cải') && !lower.includes('bột')) {
    allowed = ['bắp', 'g']
  } else if (lower.includes('bắp cải') || lower.includes('súp lơ')) {
    allowed = ['cái', 'g']
  } else if (lower.includes('phô mai') || lower.includes('phô mát')) {
    allowed = ['miếng', 'hộp', 'g']
  } else if (lower.includes('sữa chua')) {
    allowed = ['hộp', 'ml', 'g']
  } else if (lower.includes('sữa bột')) {
    allowed = ['g', 'hộp']
  } else if (fg === 'Dầu, mỡ, bơ') {
    allowed = lower.includes('bơ') || lower.includes('mỡ') ? ['g', 'ml'] : ['ml', 'g']
  } else if (fg === 'Nước giải khát, bia, rượu') {
    allowed = RE_CAN_DRINK.test(lower) ? ['lon', 'ml'] : ['ml', 'hộp', 'lon']
  } else if (fg === 'Sữa và sản phẩm chế biến') {
    allowed = ['ml', 'hộp', 'g']
  } else if (fg === 'Gia vị, nước chấm') {
    if (RE_LIQUID_SAUCE.test(lower)) {
      allowed = ['ml', 'g']
    } else if (RE_POWDER_DRY.test(lower)) {
      allowed = ['g', 'gói']
    } else if (RE_FRUIT_VEG.test(lower)) {
      allowed = ['quả', 'g']
    } else if (RE_BULB_ROOT.test(lower)) {
      allowed = ['củ', 'nhánh', 'lát', 'g']
    } else {
      allowed = ['g', 'ml', 'gói']
    }
  } else if (fg === 'Thịt và sản phẩm chế biến') {
    if (RE_MEAT_PIECE.test(lower)) {
      allowed = ['g', 'cái', 'miếng']
    } else if (RE_POULTRY_SEAFOOD_WHOLE.test(lower) && !lower.includes('thịt') && !lower.includes('nạc') && !lower.includes('phi lê') && !lower.includes('lườn') && !lower.includes('ức')) {
      allowed = ['g', 'con', 'miếng']
    } else if (lower.includes('giò') || lower.includes('chả') || lower.includes('xúc xích') || lower.includes('lạp xưởng')) {
      allowed = ['g', 'cây', 'cái', 'miếng']
    } else {
      allowed = ['g', 'miếng']
    }
  } else if (fg === 'Thủy sản và sản phẩm chế biến') {
    if (lower.includes('khô') || lower.includes('ruốc') || lower.includes('chả') || lower.includes('phi lê')) {
      allowed = ['g', 'miếng', 'gói']
    } else {
      allowed = ['g', 'con', 'lát', 'miếng']
    }
  } else if (fg === 'Khoai củ và sản phẩm chế biến') {
    allowed = RE_POWDER_DRY.test(lower) || RE_NOODLE_PACK.test(lower) ? ['g', 'gói'] : ['củ', 'g']
  } else if (fg === 'Ngũ cốc và sản phẩm chế biến') {
    if (RE_RICE.test(lower)) {
      allowed = ['g', 'lon', 'gói']
    } else if (lower.includes('bánh mỳ') || lower.includes('bánh mì')) {
      allowed = ['cái', 'lát', 'g']
    } else if (RE_NOODLE_PACK.test(lower)) {
      allowed = ['g', 'gói', 'bó']
    } else if (RE_BREAD_CAKE.test(lower)) {
      allowed = ['cái', 'gói', 'g']
    } else if (RE_CORN.test(lower)) {
      allowed = ['bắp', 'g']
    } else {
      allowed = ['g', 'gói']
    }
  } else if (fg === 'Quả chín') {
    if (lower.includes('nước')) {
      allowed = ['ml', 'quả']
    } else if (lower.includes('bưởi') || lower.includes('cam') || lower.includes('quýt')) {
      allowed = ['quả', 'tép', 'g']
    } else {
      allowed = ['quả', 'g', 'miếng']
    }
  } else if (fg === 'Rau, quả, củ dùng làm rau') {
    if (RE_LEAFY_BUNCH.test(lower)) {
      allowed = ['g', 'bó', 'nhánh', 'cây']
    } else if (RE_BULB_ROOT.test(lower)) {
      allowed = ['củ', 'g', 'lát']
    } else if (RE_FRUIT_VEG.test(lower)) {
      allowed = ['quả', 'g']
    } else if (lower.includes('nấm')) {
      allowed = ['g', 'cây', 'gói']
    } else {
      allowed = ['g', 'bó', 'cái']
    }
  } else if (fg === 'Hạt, quả giàu đạm, béo và sản phẩm chế biến') {
    allowed = RE_LIQUID_SAUCE.test(lower) ? ['ml', 'hộp', 'g'] : ['g', 'gói']
  } else if (fg === 'Đồ ngọt (đường, bánh, mứt, kẹo)') {
    allowed = RE_LIQUID_SAUCE.test(lower) ? ['ml', 'g'] : ['g', 'gói', 'hộp']
  } else {
    allowed = UNITS_BY_FOOD_GROUP[fg] || ['g', 'ml']
  }

  const baseClean = uniqueRealUnits(allowed)

  // 2. Nếu nguyên liệu này có dữ liệu đơn vị thật từ công thức đã tải -> ưu tiên sắp đơn vị phổ biến nhất lên đầu
  const ingId = Number(ingredient.ingredient_id)
  if (recipeUnitsByIngId && Number.isInteger(ingId) && recipeUnitsByIngId.has(ingId)) {
    const observed = recipeUnitsByIngId.get(ingId) || []
    const validObserved = observed.filter(u => baseClean.includes(u))
    if (validObserved.length > 0) {
      return uniqueRealUnits([...validObserved, ...baseClean])
    }
  }

  return baseClean
}
