/**
 * @file SavedPage.jsx
 * @description Trang Món ăn đã lưu (My Recipe Collection) — Editorial tối giản,
 * lưới thẻ 4:3 đồng nhất, thao tác nhanh (Vào bếp, Thực đơn, Đi chợ, Bỏ lưu + Hoàn tác)
 * và lọc theo nhóm món / nấu nhanh / dị ứng gia đình.
 */
import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CalendarPlus,
  Clock,
  HeartHandshake,
  Search,
  ShoppingBasket,
  X,
  Zap,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getFoodFallbackPhoto, sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { getDishAllergyMatches } from '@/utils/allergies'
import { getWeekDates } from '@/utils/date'
import { getPrimarySlotDishId } from '@/utils/mealPlan'

const FILTER_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'man', label: 'Món mặn' },
  { id: 'xao', label: 'Món xào' },
  { id: 'canh', label: 'Canh' },
  { id: 'rau', label: 'Rau' },
]

const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']
const MEAL_SLOTS = [
  { key: 'breakfast', label: 'Bữa sáng' },
  { key: 'lunch', label: 'Bữa trưa' },
  { key: 'dinner', label: 'Bữa tối' },
]

function getTodayIdx() {
  const dow = new Date().getDay()
  return dow === 0 ? 6 : dow - 1
}

function matchesCategoryTab(dish, activeType) {
  if (activeType === 'all') return true
  if (activeType === 'xao') {
    return (
      dish.cooking_method_id === 4 ||
      /(\bxào\b|\brang\b|áp chảo)/i.test(dish.name || '') ||
      String(dish.category || '').toLowerCase().includes('xào')
    )
  }
  return dish.type === activeType
}

export default function SavedPage({ onShowRecipe, onNavigate }) {
  const {
    savedDishes: allSavedDishes,
    toggleSave,
    members,
    catalogDishes,
    weekPlan,
    setWeekMeal,
    addBulkIngredients,
  } = useApp()
  const toast = useToast()

  const [searchQuery, setSearchQuery] = useState('')
  const [activeType, setActiveType] = useState('all')
  const [quickOnly, setQuickOnly] = useState(false)
  const [sortBy, setSortBy] = useState('recent')

  // Quick Meal Planner Picker state
  const [planModalDish, setPlanModalDish] = useState(null)
  const [selectedDayIdx, setSelectedDayIdx] = useState(getTodayIdx)
  const [selectedMealKey, setSelectedMealKey] = useState('dinner')

  const weekDates = useMemo(() => getWeekDates(0), [])
  const todayIdx = useMemo(() => getTodayIdx(), [])

  const dishById = useMemo(() => {
    const map = new Map()
    ;(catalogDishes || []).forEach(d => map.set(d.id, d))
    return map
  }, [catalogDishes])

  const filteredDishes = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()

    const list = allSavedDishes.filter(dish => {
      if (!matchesCategoryTab(dish, activeType)) return false
      if (quickOnly && !(Number(dish.time) > 0 && Number(dish.time) < 30)) return false

      if (!q) return true
      const cleanName = stripDishEmoji(dish.name).toLowerCase()
      const matchName = cleanName.includes(q)
      const matchCat = String(dish.category || '').toLowerCase().includes(q)
      const matchIng = Array.isArray(dish.ingredients)
        ? dish.ingredients.some(ing => {
            const text = typeof ing === 'string' ? ing : ing?.ingredient_name || ing?.name || ''
            return text.toLowerCase().includes(q)
          })
        : false
      return matchName || matchCat || matchIng
    })

    if (sortBy === 'time') {
      return [...list].sort((a, b) => (a.time || 999) - (b.time || 999))
    }
    if (sortBy === 'name') {
      return [...list].sort((a, b) =>
        stripDishEmoji(a.name).localeCompare(stripDishEmoji(b.name), 'vi')
      )
    }
    return list
  }, [allSavedDishes, activeType, quickOnly, searchQuery, sortBy])

  const hasActiveFilter = Boolean(searchQuery.trim() || activeType !== 'all' || quickOnly)

  function handleResetFilters() {
    setSearchQuery('')
    setActiveType('all')
    setQuickOnly(false)
  }

  function handleUnsave(dish) {
    const cleanName = stripDishEmoji(dish.name)
    toggleSave(dish.id)
    toast(`Đã bỏ lưu "${cleanName}"`, {
      actionLabel: 'Hoàn tác',
      duration: 4000,
      onAction: () => toggleSave(dish.id, dish),
    })
  }

  function handleOpenPlanModal(dish) {
    const defaultDay = todayIdx
    const daySlots = weekPlan?.[defaultDay] || {}
    const firstEmpty = MEAL_SLOTS.find(slot => !daySlots[slot.key])
    setSelectedDayIdx(defaultDay)
    setSelectedMealKey(firstEmpty ? firstEmpty.key : 'dinner')
    setPlanModalDish(dish)
  }

  function handleConfirmAddToPlan() {
    if (!planModalDish) return
    const cleanName = stripDishEmoji(planModalDish.name)
    setWeekMeal(selectedDayIdx, selectedMealKey, planModalDish.id)
    const mealLabel = MEAL_SLOTS.find(m => m.key === selectedMealKey)?.label || 'Bữa tối'
    const dayLabel = WEEKDAYS[selectedDayIdx] || 'Hôm nay'
    toast(`Đã thêm "${cleanName}" vào ${mealLabel} ${dayLabel}`)
    setPlanModalDish(null)
  }

  function handleAddToGrocery(dish) {
    const cleanName = stripDishEmoji(dish.name)
    const rawList =
      Array.isArray(dish.rawIngredients) && dish.rawIngredients.length > 0
        ? dish.rawIngredients
        : dish.ingredients || []

    if (rawList.length === 0) {
      toast(`Chưa có danh sách nguyên liệu cho "${cleanName}"`)
      return
    }

    addBulkIngredients(rawList)
    toast(`Đã thêm nguyên liệu ${cleanName} vào danh sách đi chợ`)
  }

  return (
    <section className="mrc-page">
      {/* A. Page Header */}
      <header className="mrc-header">
        <span className="mrc-eyebrow">Bộ sưu tập cá nhân</span>
        <div className="mrc-header-row">
          <div>
            <h1 className="mrc-title">Món ăn đã lưu</h1>
            <p className="mrc-lead">
              Những món ngon bạn muốn giữ lại để thưởng thức cùng gia đình.
            </p>
          </div>
          {allSavedDishes.length > 0 && (
            <div className="mrc-total-count">
              Đang lưu <strong>{allSavedDishes.length}</strong> món ăn
            </div>
          )}
        </div>
      </header>

      {/* B. Search & Filter */}
      {allSavedDishes.length > 0 && (
        <div className="mrc-controls">
          <div className="mrc-search">
            <Search size={16} className="mrc-search-ico" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên món ăn hoặc nguyên liệu..."
              aria-label="Tìm kiếm món ăn đã lưu"
            />
            {searchQuery && (
              <button
                type="button"
                className="mrc-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="mrc-filter-group">
            <div className="mrc-tabs" role="tablist" aria-label="Lọc theo loại món">
              {FILTER_TABS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeType === tab.id}
                  className={`mrc-tab ${activeType === tab.id ? 'is-active' : ''}`}
                  onClick={() => setActiveType(tab.id)}
                >
                  {tab.label}
                </button>
              ))}

              <button
                type="button"
                aria-pressed={quickOnly}
                className={`mrc-quick-chip ${quickOnly ? 'is-active' : ''}`}
                onClick={() => setQuickOnly(prev => !prev)}
              >
                <Zap size={13} strokeWidth={2.2} />
                <span>Nấu nhanh (&lt; 30p)</span>
              </button>
            </div>

            <select
              className="mrc-sort"
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              aria-label="Sắp xếp danh sách"
            >
              <option value="recent">Mới lưu gần đây</option>
              <option value="time">Nấu nhanh nhất</option>
              <option value="name">Tên A–Z</option>
            </select>
          </div>
        </div>
      )}

      {/* C. Saved Dishes Grid or Empty State */}
      {allSavedDishes.length === 0 ? (
        <div className="mrc-empty">
          <div className="mrc-empty-ico">
            <HeartHandshake size={28} strokeWidth={1.6} />
          </div>
          <h2 className="mrc-empty-title">Chưa có món ăn nào được lưu</h2>
          <p className="mrc-empty-desc">
            Khi khám phá công thức, hãy bấm biểu tượng lưu để giữ lại những món ngon phù hợp với
            khẩu vị gia đình bạn.
          </p>
          <button
            type="button"
            className="mrc-empty-cta"
            onClick={() => onNavigate && onNavigate('recipes')}
          >
            <span>Khám phá món ngon</span>
            <ArrowRight size={15} strokeWidth={2} />
          </button>
        </div>
      ) : filteredDishes.length === 0 ? (
        <div className="mrc-empty">
          <div className="mrc-empty-ico">
            <Search size={24} strokeWidth={1.6} />
          </div>
          <h2 className="mrc-empty-title">Không tìm thấy món phù hợp</h2>
          <p className="mrc-empty-desc">
            Thử đổi từ khóa tìm kiếm, tắt bộ lọc hiện tại hoặc khám phá thêm công thức mới cho bữa
            cơm gia đình.
          </p>
          <div className="mrc-empty-actions">
            <button
              type="button"
              className="mrc-empty-cta"
              onClick={() => onNavigate && onNavigate('recipes')}
            >
              <span>Khám phá món ngon</span>
              <ArrowRight size={15} strokeWidth={2} />
            </button>
            {hasActiveFilter && (
              <button type="button" className="mrc-btn-reset" onClick={handleResetFilters}>
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mrc-grid">
          {filteredDishes.map(dish => {
            const cleanName = stripDishEmoji(dish.name)
            const allergyMatches = getDishAllergyMatches(dish, members)
            const ingCount = Array.isArray(dish.ingredients) ? dish.ingredients.length : 0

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
                      src={sanitizeFoodImageUrl(dish.img || dish.image_url || dish.image, dish.id)}
                      alt={cleanName}
                      loading="lazy"
                      onError={e => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src = getFoodFallbackPhoto(dish.id)
                      }}
                    />
                  </button>
                  <button
                    type="button"
                    className="mrc-save-btn"
                    onClick={() => handleUnsave(dish)}
                    aria-label={`Bỏ lưu ${cleanName}`}
                    title="Bỏ lưu món này"
                  >
                    <Bookmark size={17} fill="currentColor" strokeWidth={1.8} />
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
                    {Number(dish.time) > 0 && (
                      <span className="mrc-meta-time">
                        <Clock size={12} strokeWidth={2} />
                        {dish.time} phút
                      </span>
                    )}
                    {Number(dish.time) > 0 && ingCount > 0 && <span aria-hidden="true">•</span>}
                    {ingCount > 0 && <span>{ingCount} nguyên liệu</span>}
                    {dish.category && (
                      <>
                        {(Number(dish.time) > 0 || ingCount > 0) && <span aria-hidden="true">•</span>}
                        <span>{dish.category}</span>
                      </>
                    )}
                  </div>

                  {allergyMatches.length > 0 && (
                    <span
                      className="mrc-allergy-badge"
                      title={allergyMatches
                        .map(m => `${m.memberName}: dị ứng ${m.allergy}`)
                        .join(', ')}
                    >
                      <AlertTriangle size={12} strokeWidth={2} />
                      <span>
                        Lưu ý:{' '}
                        {allergyMatches
                          .map(m => `${m.memberName} (${m.allergy})`)
                          .slice(0, 2)
                          .join(', ')}
                      </span>
                    </span>
                  )}

                  <div className="mrc-card-footer">
                    <button
                      type="button"
                      className="mrc-cook-link"
                      onClick={() => onShowRecipe && onShowRecipe(dish.id)}
                    >
                      <span>Vào bếp nấu</span>
                      <ArrowRight size={14} strokeWidth={2} />
                    </button>

                    <div className="mrc-action-icons">
                      <button
                        type="button"
                        className="mrc-icon-btn"
                        onClick={() => handleOpenPlanModal(dish)}
                        title="Thêm vào thực đơn"
                        aria-label={`Thêm ${cleanName} vào thực đơn`}
                      >
                        <CalendarPlus size={15} strokeWidth={1.9} />
                      </button>
                      <button
                        type="button"
                        className="mrc-icon-btn is-terracotta"
                        onClick={() => handleAddToGrocery(dish)}
                        title="Thêm vào giỏ đi chợ"
                        aria-label={`Thêm nguyên liệu ${cleanName} vào giỏ đi chợ`}
                      >
                        <ShoppingBasket size={15} strokeWidth={1.9} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Quick Meal Plan Picker Modal */}
      {planModalDish && (
        <div
          className="mrc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mrc-plan-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) setPlanModalDish(null)
          }}
        >
          <div className="mrc-modal">
            <div className="mrc-modal-head">
              <div>
                <span className="mrc-modal-eyebrow">THÊM VÀO THỰC ĐƠN TUẦN</span>
                <h3 id="mrc-plan-modal-title" className="mrc-modal-title">
                  {stripDishEmoji(planModalDish.name)}
                </h3>
              </div>
              <button
                type="button"
                className="mrc-modal-close"
                onClick={() => setPlanModalDish(null)}
                aria-label="Đóng hộp thoại"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mrc-modal-section">
              <span className="mrc-modal-label">Chọn ngày trong tuần</span>
              <div className="mrc-day-pills">
                {SHORT_DAYS.map((shortDay, idx) => (
                  <button
                    key={shortDay}
                    type="button"
                    className={`mrc-day-pill ${selectedDayIdx === idx ? 'is-active' : ''}`}
                    onClick={() => setSelectedDayIdx(idx)}
                  >
                    <strong>{idx === todayIdx ? 'Nay' : shortDay}</strong>
                    <span>{weekDates[idx]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mrc-modal-section">
              <span className="mrc-modal-label">Chọn bữa ăn ({WEEKDAYS[selectedDayIdx]})</span>
              <div className="mrc-meal-pills">
                {MEAL_SLOTS.map(slot => {
                  const currentId = getPrimarySlotDishId(weekPlan?.[selectedDayIdx]?.[slot.key])
                  const existingDish = currentId ? dishById.get(currentId) : null
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      className={`mrc-meal-pill ${selectedMealKey === slot.key ? 'is-active' : ''}`}
                      onClick={() => setSelectedMealKey(slot.key)}
                    >
                      <strong>{slot.label}</strong>
                      <span>
                        {existingDish ? stripDishEmoji(existingDish.name) : 'Đang trống'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mrc-modal-footer">
              <button
                type="button"
                className="mrc-modal-cancel"
                onClick={() => setPlanModalDish(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="mrc-modal-confirm"
                onClick={handleConfirmAddToPlan}
              >
                Xác nhận thêm
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
