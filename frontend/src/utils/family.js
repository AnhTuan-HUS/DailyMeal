/**
 * @file utils/family.js
 * @description Các hàm tiện ích xử lý thông tin thành viên gia đình, phân nhóm tuổi,
 * hiển thị nhãn dinh dưỡng và phát hiện xung đột dị ứng / nguyên liệu loại trừ.
 */
import { memberRoles } from '../data/dishes'

// ---------- Thành viên ----------

/**
 * Tra cứu thông tin vai trò hiển thị (nhãn, emoji) theo `roleId`.
 *
 * Đầu vào: roleId (string)
 * Đầu ra: { id: string, label: string, emoji: string }
 */
export function roleOf(roleId) {
  return memberRoles.find(r => r.id === roleId) || memberRoles[memberRoles.length - 1]
}

/**
 * Xác định nhóm tuổi hiển thị tiếng Việt từ tuổi hoặc cờ tương thích ngược (`is_child`, `is_elderly`).
 *
 * Đầu vào:
 *   age (number | null | undefined): Số tuổi của thành viên.
 *   profile (object, optional): Hồ sơ thành viên để dự phòng khi `age` chưa có.
 * Đầu ra:
 *   string — Nhãn nhóm tuổi tiếng Việt.
 */
export function ageGroup(age, profile) {
  if (typeof age !== 'number' || !Number.isFinite(age)) {
    if (profile?.is_child) return 'Trẻ em'
    if (profile?.is_elderly) return 'Người cao tuổi'
    return 'Chưa rõ nhóm tuổi'
  }
  if (age < 3) return 'Em bé'
  if (age < 12) return 'Trẻ em'
  if (age < 18) return 'Thiếu niên'
  if (age >= 60) return 'Người cao tuổi'
  return 'Người lớn'
}

/**
 * Kiểm tra thành viên có thuộc nhóm trẻ em (< 12 tuổi hoặc `is_child === true`) hay không.
 *
 * Đầu vào: member (object)
 * Đầu ra: boolean
 */
export function isChildMember(member) {
  if (typeof member?.age === 'number' && Number.isFinite(member.age)) {
    return member.age < 12
  }
  return Boolean(member?.is_child)
}

/**
 * Kiểm tra thành viên có thuộc nhóm người cao tuổi (>= 60 tuổi hoặc `is_elderly === true`) hay không.
 *
 * Đầu vào: member (object)
 * Đầu ra: boolean
 */
export function isElderlyMember(member) {
  if (typeof member?.age === 'number' && Number.isFinite(member.age)) {
    return member.age >= 60
  }
  return Boolean(member?.is_elderly)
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
  const haystack = [dish.name, ...dish.ingredients].join(', ').toLowerCase()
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

// Gộp mọi dị ứng của cả nhà + nguyên liệu loại trừ (không trùng nhau)
export function collectAvoidTerms(members, excluded) {
  const set = new Map()
  ;(members || []).forEach(m => {
    if (Array.isArray(m?.allergies)) {
      m.allergies.forEach(a => set.set(a.toLowerCase(), a))
    }
  })
  ;(excluded || []).forEach(e => set.set(e.toLowerCase(), e))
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
