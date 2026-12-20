/**
 * @file pages/SavedPage.jsx
 * @description Trang Món đã lưu ("MY RECIPE COLLECTION – Bộ sưu tập món ăn của tôi"):
 * Thiết kế tối giản gồm 3 khu vực cốt lõi: Page Header gọn · Search & Filter mảnh · Lưới bộ sưu tập 3 cột.
 */
import { useMemo, useState } from 'react'
import { ArrowRight, Bookmark, Clock, Search, X } from 'lucide-react'
import { dishTypes } from '@/data/dishes'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { stripDishEmoji } from '@/services/recipesApi'
import { getDishAllergyMatches } from '@/utils/allergies'
import dishFallback from '@/assets/dish-fallback.svg'

export default function SavedPage({ onShowRecipe, onNavigate }) {
  const { savedDishes: allSavedDishes, toggleSave, members } = useApp()
  const { toast } = useToast()

  const [searchQuery, setSearchQuery] = useState('')
  const [activeType, setActiveType] = useState('all')
  const [sortBy, setSortBy] = useState('recent')

  const filteredDishes = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()

    return allSavedDishes
      .filter(dish => {
        if (q) {
          const cleanName = stripDishEmoji(dish.name).toLowerCase()
          const matchName = cleanName.includes(q)
          const matchCat = String(dish.category || '').toLowerCase().includes(q)
          const matchIng = Array.isArray(dish.ingredients)
            ? dish.ingredients.some(ing => {
                const text = typeof ing === 'string' ? ing : ing?.ingredient_name || ing?.name || ''
                return text.toLowerCase().includes(q)
              })
            : false
          if (!matchName && !matchCat && !matchIng) return false
        }

        if (activeType !== 'all' && dish.type !== activeType) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        if (sortBy === 'recent') return (b.savedAt || 0) - (a.savedAt || 0)
        if (sortBy === 'time-asc') return (a.time || 999) - (b.time || 999)
        if (sortBy === 'name-asc') return stripDishEmoji(a.name).localeCompare(stripDishEmoji(b.name), 'vi')
        return 0
      })
  }, [allSavedDishes, searchQuery, activeType, sortBy])

  function handleUnsave(dish, e) {
    e.stopPropagation()
    const cleanName = stripDishEmoji(dish.name)
    toggleSave(dish.id)
    toast(`Đã bỏ "${cleanName}" khỏi bộ sưu tập đã lưu`)
  }

  function resetFilters() {
    setSearchQuery('')
    setActiveType('all')
    setSortBy('recent')
  }

  return (
    <section id="page-saved" className="mrc-page">
      {/* A. PAGE HEADER GỌN GÀNG */}
      <header className="mrc-header">
        <span className="mrc-eyebrow">BỘ SƯU TẬP CÁ NHÂN</span>
        <div className="mrc-header-row">
          <div>
            <h1 className="mrc-title">Món ăn đã lưu</h1>
            <p className="mrc-lead">
              Những món ngon bạn muốn giữ lại để thưởng thức cùng gia đình.
            </p>
          </div>
          {allSavedDishes.length > 0 && (
            <span className="mrc-total-count">
              <strong>{allSavedDishes.length}</strong> món đã lưu
            </span>
          )}
        </div>
      </header>

      {/* B. SEARCH & FILTER TỐI GIẢN */}
      {allSavedDishes.length > 0 && (
        <div className="mrc-controls" role="region" aria-label="Tìm kiếm và lọc món đã lưu">
          <div className="mrc-search">
            <Search size={16} strokeWidth={2} className="mrc-search-ico" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên món ăn hoặc nguyên liệu..."
              aria-label="Tìm kiếm trong món ăn đã lưu"
            />
            {searchQuery && (
              <button
                type="button"
                className="mrc-search-clear"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setSearchQuery('')}
              >
                <X size={14} strokeWidth={2.2} />
              </button>
            )}
          </div>

          <div className="mrc-filter-group">
            <div className="mrc-tabs" role="tablist" aria-label="Lọc theo danh mục món">
              <button
                type="button"
                role="tab"
                aria-selected={activeType === 'all'}
                className={`mrc-tab${activeType === 'all' ? ' is-active' : ''}`}
                onClick={() => setActiveType('all')}
              >
                Tất cả
              </button>
              {dishTypes.map(t => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeType === t.id}
                  className={`mrc-tab${activeType === t.id ? ' is-active' : ''}`}
                  onClick={() => setActiveType(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <select
              className="mrc-sort"
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              aria-label="Sắp xếp món ăn đã lưu"
            >
              <option value="recent">Mới lưu gần đây</option>
              <option value="time-asc">Nấu nhanh nhất</option>
              <option value="name-asc">Tên món: A → Z</option>
            </select>
          </div>
        </div>
      )}

      {/* C. SAVED RECIPE COLLECTION / EMPTY STATE */}
      {allSavedDishes.length === 0 ? (
        <div className="mrc-empty">
          <div className="mrc-empty-ico" aria-hidden="true">
            <Bookmark size={26} strokeWidth={1.6} />
          </div>
          <h2 className="mrc-empty-title">Bộ sưu tập của bạn đang chờ những món ngon đầu tiên.</h2>
          <p className="mrc-empty-desc">
            Hãy khám phá các công thức và lưu lại những món bạn muốn thử.
          </p>
          {typeof onNavigate === 'function' && (
            <button
              type="button"
              className="mrc-empty-cta"
              onClick={() => onNavigate('recipes')}
            >
              <span>Khám phá món ăn</span>
              <ArrowRight size={15} strokeWidth={2} />
            </button>
          )}
        </div>
      ) : filteredDishes.length === 0 ? (
        <div className="mrc-empty mrc-empty--search">
          <h2 className="mrc-empty-title">Không tìm thấy món ăn phù hợp</h2>
          <p className="mrc-empty-desc">
            Không có món nào trong bộ sưu tập khớp với từ khóa hoặc bộ lọc đang chọn.
          </p>
          <button type="button" className="mrc-btn-reset" onClick={resetFilters}>
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        <div className="mrc-grid">
          {filteredDishes.map(dish => {
            const cleanName = stripDishEmoji(dish.name)
            const allergyMatches = getDishAllergyMatches(dish, members)

            return (
              <article key={dish.id} className="mrc-item">
                <div className="mrc-media-wrap">
                  <button
                    type="button"
                    className="mrc-media-btn"
                    onClick={() => onShowRecipe && onShowRecipe(dish.id)}
                    aria-label={`Xem công thức ${cleanName}`}
                  >
                    <img
                      src={dish.img || dishFallback}
                      alt={cleanName}
                      loading="lazy"
                      onError={e => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src = dishFallback
                      }}
                    />
                  </button>

                  <button
                    type="button"
                    className="mrc-save-btn"
                    onClick={e => handleUnsave(dish, e)}
                    aria-label={`Bỏ lưu ${cleanName}`}
                    title="Bỏ lưu món này"
                  >
                    <Bookmark size={16} strokeWidth={2} fill="currentColor" />
                  </button>
                </div>

                <div className="mrc-body">
                  <button
                    type="button"
                    className="mrc-name-btn"
                    onClick={() => onShowRecipe && onShowRecipe(dish.id)}
                  >
                    <h2 className="mrc-name">{cleanName}</h2>
                  </button>

                  <div className="mrc-meta">
                    {dish.time ? (
                      <span className="mrc-meta-time">
                        <Clock size={13} strokeWidth={1.9} aria-hidden="true" />
                        <span>{dish.time} phút</span>
                      </span>
                    ) : null}
                    {dish.category ? (
                      <>
                        {dish.time ? <span aria-hidden="true">•</span> : null}
                        <span>{dish.category}</span>
                      </>
                    ) : null}
                    <span aria-hidden="true">•</span>
                    <span className="mrc-saved-label">Đã lưu</span>
                  </div>

                  {allergyMatches.length > 0 && (
                    <p className="mrc-allergy-note">
                      Lưu ý dị ứng: {allergyMatches.map(m => `${m.memberName} (${m.allergy})`).slice(0, 2).join(', ')}
                    </p>
                  )}

                  <button
                    type="button"
                    className="mrc-cook-link"
                    onClick={() => onShowRecipe && onShowRecipe(dish.id)}
                  >
                    <span>Vào bếp nấu</span>
                    <ArrowRight size={14} strokeWidth={2} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
