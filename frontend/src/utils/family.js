import { memberRoles } from '../data/dishes'

// ---------- Thành viên ----------

export function roleOf(roleId) {
  return memberRoles.find(r => r.id === roleId) || memberRoles[memberRoles.length - 1]
}

export function ageGroup(age) {
  if (typeof age !== 'number' || !Number.isFinite(age)) return 'Chưa rõ độ tuổi'
  if (age < 3) return 'Em bé'
  if (age < 12) return 'Trẻ em'
  if (age < 18) return 'Thiếu niên'
  if (age >= 60) return 'Người cao tuổi'
  return 'Người lớn'
}

/** Kiểm tra thành viên có thuộc nhóm trẻ nhỏ (<12 tuổi hoặc gắn cờ `isChild`/`is_child`) hay không. */
export function isChildMember(member) {
  if (!member) return false
  if (typeof member.age === 'number' && Number.isFinite(member.age)) return member.age < 12
  return Boolean(member.isChild ?? member.is_child)
}

/** Kiểm tra thành viên có thuộc nhóm người cao tuổi (>=60 tuổi hoặc gắn cờ `isElderly`/`is_elderly`) hay không. */
export function isElderlyMember(member) {
  if (!member) return false
  if (typeof member.age === 'number' && Number.isFinite(member.age)) return member.age >= 60
  return Boolean((member.isElderly ?? member.is_elderly) && !isChildMember(member))
}

export const SPICE_LEVELS = [
  { level: 0, label: 'Không cay', short: '0' },
  { level: 1, label: 'Cay nhẹ', short: '1' },
  { level: 2, label: 'Cay vừa', short: '2' },
  { level: 3, label: 'Khá cay', short: '3' },
  { level: 5, label: 'Rất cay', short: '5' },
]

export function spiceLabel(level) {
  const n = Number(level)
  if (n <= 0) return 'Không cay'
  if (n === 1) return 'Cay nhẹ'
  if (n === 2) return 'Cay vừa'
  if (n === 3 || n === 4) return 'Khá cay'
  return 'Rất cay'
}

export function prefLabel(member) {
  const likes = Array.isArray(member?.likes) ? member.likes : []
  return likes.length ? 'Thích: ' + likes.join(', ') : 'Chưa ghi sở thích'
}

// ---------- Dị ứng / nguyên liệu loại trừ ----------

// Một số cụm dị ứng phổ biến được mở rộng thành các từ khóa cụ thể
const ALIASES = {
  'hải sản': ['tôm', 'cua', 'ghẹ', 'mực', 'ngao', 'sò', 'ốc', 'cá'],
  'hải sản có vỏ': ['tôm', 'cua', 'ghẹ', 'ngao', 'sò', 'ốc'],
  'đậu phộng': ['đậu phộng', 'lạc'],
  'sữa': ['sữa', 'phô mai', 'bơ sữa'],
  'gluten': ['bột mì', 'mì', 'bánh mì'],
  'nội tạng': ['gan', 'lòng', 'tim', 'bầu dục', 'dạ dày'],
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function keywordsFor(term) {
  const key = term.trim().toLowerCase()
  return ALIASES[key] ? [key, ...ALIASES[key]] : [key]
}

/**
 * Trả về danh sách nguyên liệu trong món trùng với các cụm dị ứng / loại trừ.
 * terms: mảng chuỗi, ví dụ ['Dứa', 'Hải sản có vỏ']
 * Kết quả: [{ term: 'Dứa' }, ...] (mỗi cụm tối đa 1 lần)
 */
export function findConflicts(dish, terms) {
  if (!dish || !Array.isArray(terms) || terms.length === 0) return []
  const ingredientsText = Array.isArray(dish.ingredients)
    ? dish.ingredients
        .map(ing => (typeof ing === 'string' ? ing : ing?.ingredient_name || ing?.name || ''))
        .filter(Boolean)
    : []
  const haystack = [dish.name || '', ...ingredientsText].join(', ').toLowerCase()
  const hits = []
  terms.forEach(term => {
    if (!term || !term.trim()) return
    const matched = keywordsFor(term).some(kw => {
      if (!kw) return false
      const re = new RegExp(`(?<![\\p{L}])${escapeRegExp(kw)}(?![\\p{L}])`, 'iu')
      return re.test(haystack)
    })
    if (matched) hits.push({ term })
  })
  return hits
}

// Gộp mọi dị ứng + không ăn được của cả nhà + nguyên liệu loại trừ (không trùng nhau)
export function collectAvoidTerms(members, excluded) {
  const set = new Map()
  ;(Array.isArray(members) ? members : []).forEach(m => {
    ;(Array.isArray(m?.allergies) ? m.allergies : []).forEach(a => {
      const clean = String(a || '').trim()
      if (clean) set.set(clean.toLowerCase(), clean)
    })
    ;(Array.isArray(m?.cannotEat) ? m.cannotEat : []).forEach(c => {
      const clean = String(c || '').trim()
      if (clean) set.set(clean.toLowerCase(), clean)
    })
  })
  ;(Array.isArray(excluded) ? excluded : []).forEach(e => {
    const clean = String(e || '').trim()
    if (clean) set.set(clean.toLowerCase(), clean)
  })
  return [...set.values()]
}

// ---------- Ngày tháng ----------

export function dayLabel(daysAgo) {
  if (daysAgo === 0) return 'Hôm nay'
  if (daysAgo === 1) return 'Hôm qua'
  return `${daysAgo} ngày trước`
}

export function dateShort(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 86400000)
  return d.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })
}

// ---------- Avatar minh họa thành viên ----------

export const FAMILY_AVATAR_PRESETS = [
  { id: 'me', label: 'Mẹ', bg: '#e9f0e7' },
  { id: 'bo', label: 'Bố', bg: '#f6ebe2' },
  { id: 'ong', label: 'Ông', bg: '#eceee6' },
  { id: 'ba', label: 'Bà', bg: '#f5ece4' },
  { id: 'be-trai', label: 'Bé trai', bg: '#e7efe8' },
  { id: 'be-gai', label: 'Bé gái', bg: '#faece4' },
  { id: 'thanh-nien', label: 'Thanh niên', bg: '#eef2ea' },
]

const VALID_PRESET_IDS = new Set(FAMILY_AVATAR_PRESETS.map(p => p.id))

/**
 * Tự động suy luận mẫu avatar phù hợp từ tên gọi, vai trò và độ tuổi thành viên.
 */
export function inferAvatarPresetId(member) {
  if (member?.avatarPreset && VALID_PRESET_IDS.has(member.avatarPreset)) {
    return member.avatarPreset
  }

  const name = String(member?.name || '').toLowerCase().trim()
  const role = String(member?.role || '').toLowerCase()
  const hasNumericAge = typeof member?.age === 'number' && Number.isFinite(member.age)
  const age = hasNumericAge ? member.age : NaN
  const isChild = Boolean(member?.isChild ?? member?.is_child) || (hasNumericAge && age < 12)
  const isElderly = Boolean(member?.isElderly ?? member?.is_elderly) || (hasNumericAge && age >= 60)

  if (/\b(ông|cụ ông)\b/i.test(name) || role === 'ong') return 'ong'
  if (/\b(bà|cụ bà)\b/i.test(name) || role === 'ba') return 'ba'
  if (/\b(mẹ|má|u)\b/i.test(name) || role === 'me') return 'me'
  if (/\b(bố|tía|cha|papa)\b/i.test(name) || role === 'bo') return 'bo'

  const looksFemale =
    member?.sex === 'FEMALE' ||
    (member?.sex !== 'MALE' &&
      /(gái|chị|cô|dì|mợ|em gái|bé na|bông|nhím|thỏ|cún|my|linh|lan|hoa|mai|hương|trang|anh thư|ngọc|thảo)/i.test(
        name
      ))

  if (isChild || /\b(bé|cu|bo|tý|sóc|bin|nhím)\b/i.test(name)) {
    if (role === 'con-gai' || looksFemale) return 'be-gai'
    return 'be-trai'
  }

  if (isElderly) {
    return looksFemale ? 'ba' : 'ong'
  }

  if (role === 'ban-than') {
    return looksFemale ? 'me' : 'thanh-nien'
  }

  if (hasNumericAge && age >= 12 && age < 26) {
    return 'thanh-nien'
  }

  if (role === 'con-trai') return 'thanh-nien'
  if (role === 'con-gai') return 'me'

  return looksFemale ? 'me' : 'bo'
}
