/**
 * @file utils/allergies.js
 * @description Tiện ích kiểm tra xung đột nguyên liệu dị ứng giữa công thức món ăn và hồ sơ gia đình.
 */

const ALLERGY_KEYWORDS = {
  'hải sản có vỏ': ['tôm', 'cua', 'ghẹ', 'mực', 'nghêu', 'sò', 'hàu', 'ốc', 'bạch tuộc', 'hải sản'],
  'hải sản': ['tôm', 'cua', 'ghẹ', 'mực', 'nghêu', 'sò', 'hàu', 'ốc', 'bạch tuộc', 'cá', 'hải sản'],
  'đậu phộng': ['đậu phộng', 'lạc'],
  'lạc': ['đậu phộng', 'lạc'],
  'trứng': ['trứng'],
  'sữa': ['sữa', 'phô mai', 'bơ', 'kem tươi'],
  'cá': ['cá '],
}

function expandAllergyTerms(rawAllergy) {
  const clean = String(rawAllergy || '').trim().toLowerCase()
  if (!clean) return []
  const extras = ALLERGY_KEYWORDS[clean] || []
  return Array.from(new Set([clean, ...extras]))
}

/**
 * Trả về danh sách các cảnh báo dị ứng nếu món ăn chứa nguyên liệu hoặc tên trùng với dị ứng của thành viên.
 */
export function getDishAllergyMatches(dish, members) {
  if (!dish || !Array.isArray(members) || members.length === 0) return []

  const ingredientsText = Array.isArray(dish.ingredients)
    ? dish.ingredients
        .map(ing => (typeof ing === 'string' ? ing : ing?.ingredient_name || ing?.name || ''))
        .join(' ')
    : ''
  const searchable = `${dish.name || ''} ${dish.desc || ''} ${ingredientsText}`.toLowerCase()

  const matches = []
  members.forEach(member => {
    if (!Array.isArray(member?.allergies)) return
    member.allergies.forEach(rawAllergy => {
      const label = String(rawAllergy || '').trim()
      if (!label) return
      const terms = expandAllergyTerms(label)
      const hitTerm = terms.find(term => searchable.includes(term))
      if (hitTerm) {
        matches.push({
          memberName: member.name || 'Thành viên',
          allergy: label,
          matchedTerm: hitTerm,
        })
      }
    })
  })
  return matches
}

/**
 * Trả về danh sách duy nhất các thành phần dị ứng cần tránh của cả gia đình.
 */
export function getUniqueAllergies(members) {
  if (!Array.isArray(members)) return []
  const seen = new Set()
  const list = []
  members.forEach(member => {
    if (!Array.isArray(member?.allergies)) return
    member.allergies.forEach(raw => {
      const text = String(raw || '').trim()
      const key = text.toLowerCase()
      if (text && !seen.has(key)) {
        seen.add(key)
        list.push(text)
      }
    })
  })
  return list
}
