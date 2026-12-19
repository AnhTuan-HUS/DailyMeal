import { memberRoles } from '../data/dishes'

// ---------- Thành viên ----------

export function roleOf(roleId) {
  return memberRoles.find(r => r.id === roleId) || memberRoles[memberRoles.length - 1]
}

export function ageGroup(age) {
  if (age < 3) return 'Em bé'
  if (age < 12) return 'Trẻ em'
  if (age < 18) return 'Thiếu niên'
  if (age >= 60) return 'Người cao tuổi'
  return 'Người lớn'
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
