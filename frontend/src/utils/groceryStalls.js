/**
 * @file utils/groceryStalls.js
 * @description Bộ phân loại và gom nhóm nguyên liệu đi chợ theo từng quầy hàng tại chợ / siêu thị.
 * Ưu tiên ánh xạ trực tiếp từ trường `market_stall` chuẩn của PostgreSQL Backend (`/api/v1/ingredients`),
 * sau đó dự phòng bằng bộ từ khóa tiếng Việt khi người dùng tự gõ tay nguyên liệu ngoài danh mục.
 */

/** Tập từ khóa nhận diện nhanh nhóm thực phẩm khi không có `market_stall` từ Backend. */
const KEYWORDS = {
  egg: [
    'trứng', 'trứng gà', 'trứng vịt', 'trứng cút', 'hột vịt',
    'đậu', 'đậu phụ', 'đậu hũ', 'đậu nành', 'đậu đen', 'đậu xanh', 'đậu đỏ',
    'đậu lăng', 'sữa đậu', 'tàu hũ', 'miso', 'chao',
  ],
  meat: [
    'thịt', 'gà', 'heo', 'lợn', 'bò', 'cá', 'tôm', 'mực', 'cua', 'sườn', 'ba chỉ',
    'nạc', 'phi lê', 'lườn', 'chân giò', 'giò', 'lòng', 'tim', 'gan', 'bạch tuộc',
    'trai', 'sò', 'hàu', 'lươn', 'ếch', 'vịt', 'ngan', 'chả', 'nem', 'xúc xích',
  ],
  veggie: [
    'rau', 'cải', 'bắp cải', 'cà', 'cà chua', 'cà rốt', 'bí', 'khoai', 'củ',
    'hành', 'tỏi', 'gừng', 'sả', 'ớt', 'dưa', 'đậu bắp', 'măng', 'nấm',
    'giá', 'mồng tơi', 'rau muống', 'cần', 'xà lách', 'bông cải', 'ngô', 'bắp',
    'hành lá', 'ngò', 'rau thơm', 'húng', 'kinh giới', 'tía tô', 'chanh',
  ],
  dry: [
    'gạo', 'mì', 'bún', 'phở', 'miến', 'nui', 'bánh', 'bột', 'tinh bột',
    'dầu', 'mỡ', 'muối', 'đường', 'mắm', 'nước mắm', 'tương', 'xì dầu',
    'hạt nêm', 'bột ngọt', 'tiêu', 'gia vị', 'nước tương', 'giấm',
    'dừa', 'lon', 'hộp', 'đồ khô', 'khô', 'mắm ruốc', 'sa tế',
  ],
}

/** Danh mục 5 quầy chợ cố định hiển thị trên trang Đi chợ (`ShoppingPage.jsx`). */
const STALLS = [
  { key: 'meat',   label: 'Thịt & Cá' },
  { key: 'veggie', label: 'Rau củ' },
  { key: 'egg',    label: 'Trứng & Đậu' },
  { key: 'dry',    label: 'Đồ khô & Gia vị' },
  { key: 'other',  label: 'Khác' },
]

/** Bảng ánh xạ tên quầy hàng trả về từ Backend (`ingredient.market_stall`) sang mã quầy trên UI. */
const BACKEND_STALL_TO_KEY = {
  'Quầy thịt & hải sản': 'meat',
  'Quầy thịt & cá': 'meat',
  'Quầy rau củ': 'veggie',
  'Quầy rau củ quả': 'veggie',
  'Quầy trứng & đậu': 'egg',
  'Quầy gia vị & đồ khô': 'dry',
}

/**
 * Chuyển đổi chuỗi `market_stall` từ Backend API sang khóa quầy chuẩn của giao diện.
 *
 * Đầu vào:
 *   marketStall (string | undefined): Tên quầy hàng trong CSDL PostgreSQL.
 * Đầu ra:
 *   string | null: Mã quầy (`'meat' | 'veggie' | 'egg' | 'dry'`) hoặc `null` nếu không khớp.
 */
export function mapBackendStallToKey(marketStall) {
  if (!marketStall) return null
  if (BACKEND_STALL_TO_KEY[marketStall]) return BACKEND_STALL_TO_KEY[marketStall]
  const lower = marketStall.toLowerCase()
  if (lower.includes('thịt') || lower.includes('cá') || lower.includes('hải sản')) return 'meat'
  if (lower.includes('rau') || lower.includes('củ') || lower.includes('quả')) return 'veggie'
  if (lower.includes('trứng') || lower.includes('đậu')) return 'egg'
  if (lower.includes('gia vị') || lower.includes('khô')) return 'dry'
  return null
}

/**
 * Xác định mã quầy chợ cho một nguyên liệu dựa trên dữ liệu Backend hoặc so khớp từ khóa tên gọi.
 *
 * Đầu vào:
 *   name (string): Tên nguyên liệu (VD: `'Thịt ba chỉ'`, `'Rau muống'`).
 *   backendMarketStall (string, optional): Tên quầy chuẩn từ Backend nếu có.
 * Đầu ra:
 *   string: Một trong 5 mã quầy `'meat' | 'veggie' | 'egg' | 'dry' | 'other'`.
 */
export function classifyIngredient(name, backendMarketStall) {
  // 1. Ưu tiên ánh xạ chính xác từ trường market_stall của CSDL Backend
  const fromBackend = mapBackendStallToKey(backendMarketStall)
  if (fromBackend) return fromBackend

  // 2. Dự phòng phân loại bằng từ khóa theo thứ tự ưu tiên: Trứng & Đậu -> Thịt & Cá -> Rau củ -> Đồ khô
  const lower = name.toLowerCase().trim()
  const checkOrder = ['egg', 'meat', 'veggie', 'dry']
  for (const key of checkOrder) {
    if (KEYWORDS[key].some(kw => lower.includes(kw))) return key
  }

  // 3. Các nguyên liệu ngoại lệ đưa vào quầy 'Khác'
  return 'other'
}

/**
 * Gom danh sách nguyên liệu cần mua vào 5 quầy hàng để hiển thị theo bố cục đi chợ thông minh.
 *
 * Đầu vào:
 *   ingredients (Array<[string, string, string?]>): Danh sách nguyên liệu dạng `[tên, định_lượng, market_stall?]`.
 * Đầu ra:
 *   Array<{ key: string, label: string, items: Array<{ name: string, qty: string, idx: number }> }>
 */
export function groupByStall(ingredients) {
  const groups = { meat: [], veggie: [], egg: [], dry: [], other: [] }

  ingredients.forEach((item, idx) => {
    const key = classifyIngredient(item[0], item[2])
    groups[key].push({ name: item[0], qty: item[1], idx })
  })

  return STALLS.map(s => ({ ...s, items: groups[s.key] }))
}
