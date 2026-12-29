/**
 * @file utils/groceryStalls.js
 * @description Bộ phân loại và gom nhóm nguyên liệu đi chợ thành 6 nhóm chuẩn:
 * Rau củ · Thịt và hải sản · Trứng và sữa · Gia vị · Đồ khô · Khác.
 */

export const GROCERY_GROUPS = [
  { key: 'veggie',    label: 'Rau củ' },
  { key: 'meat',      label: 'Thịt và hải sản' },
  { key: 'egg_dairy', label: 'Trứng và sữa' },
  { key: 'spice',     label: 'Gia vị' },
  { key: 'dry',       label: 'Đồ khô' },
  { key: 'other',     label: 'Khác' },
]

const GROUP_KEY_SET = new Set(GROCERY_GROUPS.map(g => g.key))

const KEYWORDS = {
  egg_dairy: [
    'trứng', 'trứng gà', 'trứng vịt', 'trứng cút', 'hột vịt',
    'sữa', 'sữa tươi', 'sữa đặc', 'sữa chua', 'phô mai', 'bơ lạt', 'bơ thực vật', 'kem tươi', 'váng sữa',
    'đậu phụ', 'đậu hũ', 'tàu hũ', 'đậu nành', 'sữa đậu',
  ],
  meat: [
    'thịt', 'gà', 'heo', 'lợn', 'bò', 'cá', 'tôm', 'mực', 'cua', 'ghẹ', 'sườn', 'ba chỉ',
    'nạc', 'phi lê', 'lườn', 'chân giò', 'giò', 'lòng', 'tim', 'gan', 'bạch tuộc',
    'trai', 'nghêu', 'sò', 'hàu', 'lươn', 'ếch', 'vịt', 'ngan', 'chả', 'nem', 'xúc xích', 'hải sản',
  ],
  veggie: [
    'rau', 'cải', 'bắp cải', 'cà chua', 'cà rốt', 'cà tím', 'cà pháo', 'bí', 'bầu', 'mướp',
    'khoai', 'củ', 'hành lá', 'hành tím', 'hành tây', 'tỏi', 'gừng', 'sả', 'ớt', 'dưa',
    'đậu bắp', 'đậu cô ve', 'măng', 'nấm', 'giá', 'mồng tơi', 'rau muống', 'cần tây',
    'xà lách', 'bông cải', 'ngô', 'bắp', 'ngò', 'rau thơm', 'húng', 'kinh giới', 'tía tô', 'chanh',
  ],
  spice: [
    'muối', 'đường', 'mắm', 'nước mắm', 'tương', 'xì dầu', 'nước tương',
    'hạt nêm', 'bột ngọt', 'mì chính', 'tiêu', 'gia vị', 'giấm', 'dầu ăn', 'dầu hào',
    'sa tế', 'mắm ruốc', 'tương ớt', 'tương cà', 'ngũ vị', 'bột nghệ', 'bột cà ri', 'mật ong',
  ],
  dry: [
    'gạo', 'nếp', 'mì', 'bún', 'phở', 'miến', 'nui', 'bánh đa', 'bánh tráng', 'bột', 'tinh bột',
    'đậu đen', 'đậu xanh', 'đậu đỏ', 'đậu phộng', 'lạc', 'hạt sen', 'vừng', 'mè',
    'mộc nhĩ', 'nấm hương', 'rong biển', 'đồ khô', 'hộp', 'lon',
  ],
}

/**
 * Tạo biểu thức chính quy khớp nguyên từ/cụm từ theo ranh giới chữ cái Unicode (hỗ trợ tiếng Việt).
 * Ngăn lỗi khớp chuỗi con ngoài ý muốn (ví dụ: `"đường cát trắng"` không bị khớp từ `"cá"` trong `"cát"`).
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
 * @param {string} groupKey - Khóa nhóm nguyên liệu (`spice`, `egg_dairy`, `veggie`, `dry`, `meat`).
 * @returns {boolean}
 */
function matchesGroupKeywords(normalizedName, groupKey) {
  const patterns = KEYWORD_REGEX_BY_GROUP[groupKey] || []
  return patterns.some(regex => regex.test(normalizedName))
}

export function mapGroupOrStallToKey(rawGroupOrStall) {
  const raw = String(rawGroupOrStall || '').trim()
  if (!raw) return null
  if (GROUP_KEY_SET.has(raw)) return raw

  const lower = raw.toLowerCase()
  const exactLabel = GROCERY_GROUPS.find(g => g.label.toLowerCase() === lower)
  if (exactLabel) return exactLabel.key

  if (lower === 'quầy gia vị & đồ khô') return null // Để từ khóa tách chính xác Gia vị vs Đồ khô
  if (lower.includes('gia vị')) return 'spice'
  if (lower.includes('thịt') || buildWholePhraseRegex('cá').test(lower) || lower.includes('hải sản')) return 'meat'
  if (lower.includes('rau') || lower.includes('củ') || lower.includes('quả')) return 'veggie'
  if (lower.includes('trứng') || lower.includes('sữa') || lower.includes('đậu')) return 'egg_dairy'
  if (lower.includes('khô') || lower.includes('ngũ cốc')) return 'dry'
  return null
}

/**
 * Xác định nhóm nguyên liệu dựa trên nhóm chỉ định / `market_stall` từ Backend hoặc từ khóa tên món.
 * Ưu tiên kiểm tra nhóm Gia vị (`spice`) trước Thịt/Hải sản (`meat`) và Đồ khô (`dry`) để tránh
 * phân nhầm các gia vị quen thuộc như `"Đường cát trắng"`, `"Nước mắm cá"`, `"Bột ngọt"`, `"Mì chính"`.
 *
 * @param {string} name - Tên nguyên liệu.
 * @param {string} [groupOrStall] - Tên quầy chợ hoặc mã nhóm từ Backend.
 * @returns {'veggie'|'meat'|'egg_dairy'|'spice'|'dry'|'other'}
 */
export function classifyIngredient(name, groupOrStall) {
  const explicitKey = mapGroupOrStallToKey(groupOrStall)
  if (explicitKey) return explicitKey

  const lower = String(name || '').toLowerCase().trim()
  if (!lower) return 'other'

  const checkOrder = ['spice', 'egg_dairy', 'veggie', 'dry', 'meat']
  for (const key of checkOrder) {
    if (matchesGroupKeywords(lower, key)) return key
  }
  return 'other'
}

/**
 * Gom danh sách nguyên liệu vào 6 nhóm chuẩn để hiển thị dạng danh sách biên tập.
 */
export function groupByStall(ingredients) {
  const groups = { veggie: [], meat: [], egg_dairy: [], spice: [], dry: [], other: [] }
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
