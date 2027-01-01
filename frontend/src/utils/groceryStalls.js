/**
 * @file utils/groceryStalls.js
 * @description Bộ phân loại và gom nhóm nguyên liệu đi chợ khớp chính xác 100% với 4 giá trị
 * cột `market_stall` trong bảng `ingredient` của PostgreSQL:
 *   1. Quầy rau củ (`veggie`)
 *   2. Quầy thịt cá (`meat`)
 *   3. Quầy gia vị & đồ khô (`spice`)
 *   4. Quầy đậu phụ & chế biến (`tofu`)
 */

/** 4 quầy chợ thật đang được lưu trong bảng `ingredient.market_stall` của PostgreSQL. */
export const GROCERY_GROUPS = [
  { key: 'veggie', label: 'Quầy rau củ' },
  { key: 'meat',   label: 'Quầy thịt cá' },
  { key: 'spice',  label: 'Quầy gia vị & đồ khô' },
  { key: 'tofu',   label: 'Quầy đậu phụ & chế biến' },
]

const GROUP_KEY_SET = new Set(GROCERY_GROUPS.map(g => g.key))

/** Từ khóa dự phòng để phân loại nguyên liệu nhập tay (không có `market_stall` từ Backend). */
const KEYWORDS = {
  tofu: [
    'đậu phụ', 'đậu hũ', 'tàu hũ', 'đậu nành', 'sữa', 'sữa tươi', 'sữa bò', 'sữa dê',
    'sữa đặc', 'sữa chua', 'sữa bột', 'phô mai', 'phô mát', 'mứt', 'nước đường',
    'cá thu hộp', 'cá trích hộp', 'dưa chuột hộp', 'dứa hộp', 'thịt bò hộp', 'thịt gà hộp',
    'thịt lợn hộp', 'thịt vịt hầm', 'lạc chao dầu', 'đồ hộp', 'chế biến',
  ],
  spice: [
    'muối', 'đường', 'mắm', 'nước mắm', 'tương', 'xì dầu', 'nước tương',
    'hạt nêm', 'bột ngọt', 'mì chính', 'tiêu', 'gia vị', 'giấm', 'dầu ăn', 'dầu hào',
    'sa tế', 'mắm ruốc', 'tương ớt', 'tương cà', 'ngũ vị', 'bột nghệ', 'bột cà ri', 'mật ong',
    'gạo', 'nếp', 'mì', 'bún', 'phở', 'miến', 'nui', 'bánh đa', 'bánh tráng', 'bột', 'tinh bột',
    'đậu đen', 'đậu xanh', 'đậu đỏ', 'đậu phộng', 'lạc', 'hạt sen', 'vừng', 'mè',
    'mộc nhĩ', 'nấm hương', 'rong biển', 'đồ khô', 'khô',
  ],
  meat: [
    'thịt', 'gà', 'heo', 'lợn', 'bò', 'cá', 'tôm', 'mực', 'cua', 'ghẹ', 'sườn', 'ba chỉ',
    'nạc', 'phi lê', 'lườn', 'chân giò', 'giò', 'lòng', 'tim', 'gan', 'bạch tuộc',
    'trai', 'nghêu', 'sò', 'hàu', 'lươn', 'ếch', 'vịt', 'ngan', 'chả', 'nem', 'xúc xích',
    'hải sản', 'trứng', 'trứng gà', 'trứng vịt', 'trứng cút', 'hột vịt',
  ],
  veggie: [
    'rau', 'cải', 'bắp cải', 'cà chua', 'cà rốt', 'cà tím', 'cà pháo', 'bí', 'bầu', 'mướp',
    'khoai', 'củ', 'hành lá', 'hành tím', 'hành tây', 'tỏi', 'gừng', 'sả', 'ớt', 'dưa',
    'đậu bắp', 'đậu cô ve', 'măng', 'nấm', 'giá', 'mồng tơi', 'rau muống', 'cần tây',
    'xà lách', 'bông cải', 'ngô', 'bắp', 'ngò', 'rau thơm', 'húng', 'kinh giới', 'tía tô',
    'chanh', 'hoa quả', 'trái cây', 'chuối', 'táo', 'cam', 'dứa', 'đu đủ', 'xoài',
  ],
}

/**
 * Tạo biểu thức chính quy khớp nguyên từ/cụm từ theo ranh giới chữ cái Unicode (hỗ trợ tiếng Việt).
 * Ngăn lỗi khớp chuỗi con ngoài ý muốn (ví dụ: `"đường cát trắng"` không khớp nhầm từ `"cá"` trong `"cát"`).
 *
 * @param {string} keyword - Từ khóa cần biên dịch thành RegExp.
 * @returns {RegExp}
 */
function buildWholePhraseRegex(keyword) {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, 'u')
}

// Biên dịch sẵn toàn bộ RegExp theo nhóm để tái sử dụng nhanh khi phân loại danh sách lớn
const KEYWORD_REGEX_BY_GROUP = Object.fromEntries(
  Object.entries(KEYWORDS).map(([groupKey, list]) => [
    groupKey,
    list.map(kw => buildWholePhraseRegex(kw)),
  ])
)

/**
 * Kiểm tra xem tên nguyên liệu đã chuẩn hóa chữ thường có khớp nguyên cụm từ khóa của một nhóm hay không.
 *
 * @param {string} normalizedName - Tên nguyên liệu viết thường.
 * @param {string} groupKey - Khóa nhóm quầy chợ (`veggie`, `meat`, `spice`, `tofu`).
 * @returns {boolean}
 */
function matchesGroupKeywords(normalizedName, groupKey) {
  const patterns = KEYWORD_REGEX_BY_GROUP[groupKey] || []
  return patterns.some(regex => regex.test(normalizedName))
}

/**
 * Ánh xạ chuỗi `market_stall` từ PostgreSQL hoặc mã nhóm về đúng 1 trong 4 khóa chuẩn.
 *
 * @param {string} rawGroupOrStall - Tên quầy chợ từ DB hoặc mã nhóm.
 * @returns {'veggie'|'meat'|'spice'|'tofu'|null}
 */
export function mapGroupOrStallToKey(rawGroupOrStall) {
  const raw = String(rawGroupOrStall || '').trim()
  if (!raw) return null
  if (GROUP_KEY_SET.has(raw)) return raw

  const lower = raw.toLowerCase()
  const exactLabel = GROCERY_GROUPS.find(g => g.label.toLowerCase() === lower)
  if (exactLabel) return exactLabel.key

  // Tương thích ngược với dữ liệu cũ nếu còn lưu trong localStorage
  if (lower === 'egg_dairy') return 'tofu'
  if (lower === 'dry' || lower === 'other') return 'spice'

  if (lower.includes('đậu phụ') || lower.includes('chế biến') || lower.includes('sữa')) return 'tofu'
  if (lower.includes('gia vị') || lower.includes('đồ khô') || lower.includes('ngũ cốc')) return 'spice'
  if (lower.includes('thịt') || buildWholePhraseRegex('cá').test(lower) || lower.includes('hải sản')) return 'meat'
  if (lower.includes('rau') || lower.includes('củ') || lower.includes('quả')) return 'veggie'
  return null
}

/**
 * Xác định quầy chợ cho một nguyên liệu dựa trên `market_stall` thật từ PostgreSQL trước,
 * sau đó mới dùng bộ từ khóa dự phòng nếu là nguyên liệu nhập tay.
 *
 * @param {string} name - Tên nguyên liệu.
 * @param {string} [groupOrStall] - Giá trị `market_stall` từ Backend hoặc mã nhóm đã chọn.
 * @returns {'veggie'|'meat'|'spice'|'tofu'}
 */
export function classifyIngredient(name, groupOrStall) {
  const explicitKey = mapGroupOrStallToKey(groupOrStall)
  if (explicitKey) return explicitKey

  const lower = String(name || '').toLowerCase().trim()
  if (!lower) return 'spice'

  const checkOrder = ['tofu', 'spice', 'veggie', 'meat']
  for (const key of checkOrder) {
    if (matchesGroupKeywords(lower, key)) return key
  }
  return 'spice'
}

/**
 * Gom danh sách nguyên liệu vào đúng 4 quầy chợ thật từ cơ sở dữ liệu.
 *
 * @param {Array} ingredients - Danh sách tuple `[name, qty, marketStall, ingredientId?]`.
 * @returns {Array<{ key: string, label: string, items: Array }>}
 */
export function groupByStall(ingredients) {
  const groups = { veggie: [], meat: [], spice: [], tofu: [] }
  ingredients.forEach((item, idx) => {
    const key = classifyIngredient(item[0], item[2])
    groups[key].push({
      name: item[0],
      qty: item[1],
      groupKey: key,
      idx,
    })
  })
  return GROCERY_GROUPS.map(g => ({ ...g, items: groups[g.key] }))
}
