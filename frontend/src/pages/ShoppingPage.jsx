/**
 * @file pages/ShoppingPage.jsx
 * @description Trang Đi chợ thông minh (Smart Grocery List Page) gom nhóm nguyên liệu theo 5 quầy chợ.
 * Kết nối trực tiếp với Backend API (`GET /api/v1/ingredients`) để gợi ý tìm kiếm Autocomplete từ 481 nguyên liệu
 * thực tế trong PostgreSQL, tự động phân quầy (`market_stall`) và hỗ trợ gạch bớt thực phẩm sẵn có trong tủ lạnh.
 */
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { useState, useRef, useEffect } from 'react'
import { groupByStall } from '@/utils/groceryStalls'
import { ingredientsApi } from '@/services'

const STALL_ACCENT = {
  meat:   { bg: '#fdf3ef', dot: '#c45b3d', name: 'Thịt & Cá' },
  veggie: { bg: '#f0f6ee', dot: '#66835c', name: 'Rau củ' },
  egg:    { bg: '#fdf8ec', dot: '#b5852a', name: 'Trứng & Đậu' },
  dry:    { bg: '#f4f1f8', dot: '#7c6a9e', name: 'Đồ khô & Gia vị' },
  other:  { bg: '#f7f6f4', dot: '#8a817c', name: 'Khác' },
}

/**
 * Hiển thị trang Đi chợ gồm thanh tiến độ mua sắm, ô tìm kiếm nguyên liệu có Autocomplete API,
 * danh sách 5 quầy chợ và thẻ "Cứu tủ lạnh".
 *
 * Đầu vào: Không có (lấy state giỏ đi chợ từ `useApp()`).
 * Đầu ra: JSX.Element
 */
export default function ShoppingPage() {
  const toast  = useToast()
  const {
    ingredients,
    checked,
    checkIngredient,
    addIngredient,
    removeIngredient,
    clearChecked,
    fridgeItems,
    addFridgeItem,
    removeFridgeItem,
  } = useApp()
  const inputRef = useRef()
  const suggestBoxRef = useRef(null)

  const stalls = groupByStall(ingredients)
  const total  = ingredients.length
  const bought = checked.size
  const pct    = total > 0 ? Math.round((bought / total) * 100) : 0
  const [fridgeInput, setFridgeInput] = useState('')

  // State cho ô tìm kiếm nguyên liệu kết nối trực tiếp API GET /api/v1/ingredients
  const [searchText, setSearchText] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [showSuggestions, setShowSuggestions] = useState(false)

  useEffect(() => {
    const keyword = searchText.trim()
    if (!keyword) return
    let active = true
    const timer = setTimeout(() => {
      ingredientsApi
        .list({ q: keyword, limit: 6 })
        .then(({ items }) => {
          if (active) setSuggestions(items || [])
        })
        .catch(() => {
          if (active) setSuggestions([])
        })
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [searchText])

  // Đóng dropdown gợi ý khi bấm ra ngoài
  useEffect(() => {
    function onDocClick(e) {
      if (suggestBoxRef.current && !suggestBoxRef.current.contains(e.target)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  /**
   * Thêm nguyên liệu đang gõ vào giỏ đi chợ (nếu trùng khớp với kết quả gợi ý từ Backend thì gắn luôn `market_stall`).
   *
   * Đầu vào: Không có.
   * Đầu ra: void
   */
  function handleAdd() {
    const val = searchText.trim()
    if (!val) { toast('Nhập tên nguyên liệu trước nhé'); return }
    // Nếu khớp với nguyên liệu trong CSDL Backend -> lấy luôn market_stall chuẩn
    const matched = suggestions.find(s => s.ingredient_name.toLowerCase() === val.toLowerCase())
    addIngredient(matched ? matched.ingredient_name : val, '1 phần', matched?.market_stall)
    setSearchText('')
    setSuggestions([])
    setShowSuggestions(false)
    inputRef.current?.focus()
  }

  /**
   * Xử lý khi người dùng chọn trực tiếp một nguyên liệu từ dropdown gợi ý của Backend API.
   *
   * Đầu vào: item ({ ingredient_id: number, ingredient_name: string, market_stall: string }) — Nguyên liệu từ PostgreSQL.
   * Đầu ra: void
   */
  function handlePickSuggestion(item) {
    addIngredient(item.ingredient_name, '100g', item.market_stall)
    toast(`Đã thêm "${item.ingredient_name}" (${item.market_stall})`)
    setSearchText('')
    setSuggestions([])
    setShowSuggestions(false)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') handleAdd()
    if (e.key === 'Escape') setShowSuggestions(false)
  }

  function handleFridgeCheck(e) {
    if (e) e.preventDefault()
    const raw = fridgeInput.trim()
    const val = raw.toLowerCase()
    if (!val) {
      toast('Nhập tên món nhà bạn đã có sẵn nhé')
      return
    }
    addFridgeItem(raw)
    const foundIdx = ingredients.findIndex(item => item[0].toLowerCase().includes(val))
    if (foundIdx !== -1) {
      checkIngredient(foundIdx, true)
      toast(`Đã gạch bớt "${ingredients[foundIdx][0]}" và lưu vào tủ lạnh để tránh mua thừa!`)
    } else {
      toast(`Đã ghi nhận "${raw}" có sẵn trong tủ lạnh`)
    }
    setFridgeInput('')
  }

  return (
    <section id="page-shopping" className="shop-page">

      {/* Thanh thông tin tổng quan trên cùng */}
      <div className="shop-banner">
        <div className="shop-banner-budget">
          <span className="budget-tag">Dự kiến</span>
          <strong className="budget-amount">135.000đ</strong>
        </div>

        <div className="shop-banner-right">
          {total > 0 && (
            <div className="shop-banner-progress">
              <div className="shop-banner-bar">
                <div className="shop-banner-fill" style={{ width: `${pct}%` }} />
              </div>
              <span className="shop-progress-count">{bought}/{total}</span>
            </div>
          )}

          {bought > 0 && (
            <button className="btn-done" onClick={() => toast('Hoàn tất danh sách đi chợ!')}>
              Hoàn tất
            </button>
          )}
        </div>
      </div>

      {/* Ô thêm nguyên liệu — Có Autocomplete gọi API /api/v1/ingredients */}
      <div className="shop-add-row" ref={suggestBoxRef} style={{ position: 'relative' }}>
        <input
          ref={inputRef}
          className="shop-input"
          value={searchText}
          onChange={e => {
            const val = e.target.value
            setSearchText(val)
            if (!val.trim()) setSuggestions([])
            setShowSuggestions(true)
          }}
          onFocus={() => setShowSuggestions(true)}
          placeholder="Thêm nguyên liệu, ví dụ: thịt ba chỉ, cà chua, hành lá..."
          onKeyDown={handleKeyDown}
          autoComplete="off"
        />
        <button className="btn-add" onClick={handleAdd}>+ Thêm</button>
        {bought > 0 && (
          <button className="btn-clear" onClick={clearChecked}>Xóa đã mua</button>
        )}

        {showSuggestions && suggestions.length > 0 && (
          <ul className="shop-suggest-dropdown" role="listbox">
            {suggestions.map(item => (
              <li
                key={item.ingredient_id}
                role="option"
                className="shop-suggest-item"
                onClick={() => handlePickSuggestion(item)}
              >
                <div className="shop-suggest-main">
                  <strong>{item.ingredient_name}</strong>
                  <span className="shop-suggest-group">{item.food_group}</span>
                </div>
                <span className="shop-suggest-stall">{item.market_stall}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Gợi ý mua kèm nhanh */}
      <div className="shop-quick-tags">
        <span className="quick-tags-label">Gợi ý nhanh:</span>
        {['Hành lá', 'Tỏi', 'Ớt tươi', 'Gừng', 'Chanh', 'Trứng gà'].map(name => (
          <button
            key={name}
            type="button"
            className="quick-tag-chip"
            onClick={() => {
              addIngredient(name)
              toast(`Đã thêm ${name} vào danh sách`)
            }}
          >
            + {name}
          </button>
        ))}
      </div>

      {/* Danh sách theo quầy */}
      {stalls.length === 0 ? (
        <div className="shop-empty">
          <span className="shop-empty-icon">🛒</span>
          <p>Giỏ đang trống.</p>
          <p className="shop-empty-sub">Gõ tên nguyên liệu phía trên rồi nhấn Enter để thêm.</p>
        </div>
      ) : (
        <div className="shop-stalls">
          {stalls.map(stall => {
            const accent = STALL_ACCENT[stall.key]
            return (
              <div key={stall.key} className="stall" style={{ '--stall-bg': accent.bg, '--stall-dot': accent.dot }}>
                <div className="stall-head">
                  <span className="stall-dot" />
                  <span className="stall-name">{stall.label}</span>
                  <span className="stall-count">{stall.items.length} món</span>
                </div>
                <ul className="stall-list">
                  {stall.items.length === 0 ? (
                    <li className="stall-empty-hint">Chưa có món nào</li>
                  ) : (
                    stall.items.map(({ name, qty, idx }) => {
                      const done = checked.has(idx)
                      return (
                        <li key={idx} className={`stall-item${done ? ' is-done' : ''}`}>
                          <button
                            className="check-btn"
                            onClick={() => checkIngredient(idx, !done)}
                            aria-label={done ? 'Bỏ tích' : 'Đánh dấu đã mua'}
                          >
                            {done ? '✓' : ''}
                          </button>
                          <span className="item-name">{name}</span>
                          <span className="item-qty">{qty}</span>
                          <button
                            className="item-del"
                            onClick={() => removeIngredient(idx)}
                            aria-label="Xóa"
                          >×</button>
                        </li>
                      )
                    })
                  )}
                </ul>
              </div>
            )
          })}
        </div>
      )}

      {/* Khối Cứu tủ lạnh — Tận dụng thực phẩm sẵn có */}
      <div className="shop-fridge-card">
        <div className="fridge-card-header">
          <span className="fridge-badge">CỨU TỦ LẠNH</span>
          <h3>Tận dụng thực phẩm sẵn có</h3>
          <p>Nhập những nguyên liệu nhà bạn đã có để tự động gạch bớt khỏi danh sách đi chợ, tránh mua thừa.</p>
        </div>

        <form className="fridge-form" onSubmit={handleFridgeCheck}>
          <input
            className="fridge-input"
            value={fridgeInput}
            onChange={e => setFridgeInput(e.target.value)}
            placeholder="Tủ lạnh nhà bạn đang có sẵn gì? (Ví dụ: tỏi, hành lá, trứng...)"
          />
          <button type="submit" className="btn-fridge">
            Đã có sẵn
          </button>
        </form>

        {fridgeItems.length > 0 && (
          <div className="shop-fridge-tags" aria-label="Nguyên liệu đang có sẵn trong tủ lạnh">
            <span className="shop-fridge-tags-label">Đang có trong tủ lạnh:</span>
            {fridgeItems.map(item => (
              <span key={item} className="shop-fridge-chip">
                {item}
                <button
                  type="button"
                  aria-label={`Bỏ ${item} khỏi tủ lạnh`}
                  onClick={() => removeFridgeItem(item)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
