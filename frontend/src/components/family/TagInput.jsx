import { useEffect, useState } from 'react'
import { ingredientsApi } from '@/services'

// Ô nhập thẻ (chip) dùng chung: sở thích, dị ứng, kiêng, không thích, nguyên liệu loại trừ
export default function TagInput({
  id,
  value = [],
  onChange,
  placeholder,
  suggestions = [],
  tone = 'neutral',
  ingredientLookup = false,
}) {
  const [draft, setDraft] = useState('')
  const [remoteSuggestions, setRemoteSuggestions] = useState([])

  useEffect(() => {
    if (!ingredientLookup) return undefined
    const q = draft.trim()
    if (q.length < 2) return undefined
    let active = true
    const timer = setTimeout(() => {
      ingredientsApi
        .list({ q, limit: 6 })
        .then(({ items }) => {
          if (!active) return
          const names = items.map(it => it?.ingredient_name).filter(Boolean)
          setRemoteSuggestions(names)
        })
        .catch(() => {
          if (active) setRemoteSuggestions([])
        })
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [draft, ingredientLookup])

  function add(raw) {
    const text = String(raw || '').trim()
    if (!text) return
    if (!value.some(v => v.toLowerCase() === text.toLowerCase())) {
      onChange([...value, text])
    }
    setDraft('')
    setRemoteSuggestions([])
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      e.stopPropagation()
      add(draft)
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  const mergedSuggestions = []
  const seen = new Set(value.map(v => v.toLowerCase()))
  ;[...remoteSuggestions, ...suggestions].forEach(s => {
    const clean = String(s || '').trim()
    const key = clean.toLowerCase()
    if (clean && !seen.has(key)) {
      seen.add(key)
      mergedSuggestions.push(clean)
    }
  })

  return (
    <div className="tag-input">
      <div className="tag-input-box">
        {value.map(v => (
          <span key={v} className={`tag tag-${tone}`}>
            {v}
            <button
              type="button"
              aria-label={`Xóa ${v}`}
              onClick={() => onChange(value.filter(x => x !== v))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          onChange={e => {
            const val = e.target.value
            setDraft(val)
            if (val.trim().length < 2 && remoteSuggestions.length > 0) {
              setRemoteSuggestions([])
            }
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => add(draft)}
          placeholder={value.length ? 'Thêm...' : placeholder}
        />
      </div>
      {mergedSuggestions.length > 0 && (
        <div className="tag-suggest">
          <span>Gợi ý:</span>
          {mergedSuggestions.slice(0, 6).map(s => (
            <button type="button" key={s} onMouseDown={e => e.preventDefault()} onClick={() => add(s)}>
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
