/**
 * @file SavedPage.jsx
 * @description Trang Món ăn đã lưu (My Recipe Collection) — Editorial tối giản,
 * lưới thẻ 4:3 đồng nhất, tìm kiếm theo từng từ trong tên món ăn và lọc theo đúng 6 loại món
 * thực tế trong bảng `dish_type` của PostgreSQL.
 */
import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Clock,
  HeartHandshake,
  Search,
  X,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getFoodFallbackPhoto, sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { getDishAllergyMatches } from '@/utils/allergies'

/** Danh mục lọc đồng bộ 100% với 6 loại món ăn thực tế trong bảng `dish_type` (PostgreSQL). */
const FILTER_TABS = [
  { id: 'all', label: 'Tất cả', dishTypeId: null, dishTypeName: null },
  { id: 'main', label: 'Món mặn', dishTypeId: 1, dishTypeName: 'main' },
  { id: 'soup', label: 'Món canh', dishTypeId: 2, dishTypeName: 'soup' },
  { id: 'side', label: 'Món xào', dishTypeId: 3, dishTypeName: 'side' },
  { id: 'staple', label: 'Món tinh bột', dishTypeId: 4, dishTypeName: 'staple' },
  { id: 'appetizer_condiment', label: 'Khai vị', dishTypeId: 5, dishTypeName: 'appetizer_condiment' },
  { id: 'dessert', label: 'Tráng miệng', dishTypeId: 6, dishTypeName: 'dessert' },
]

/** Chuẩn hóa chuỗi tiếng Việt về chữ thường không dấu để đối chiếu linh hoạt khi gõ không dấu. */
function normalizeViText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
}

/** Tách chuỗi thành danh sách các từ độc lập (giữ nguyên chữ cái có dấu tiếng Việt). */
function tokenizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** Kiểm tra món ăn có thuộc loại món `dish_type` thật trong PostgreSQL đang chọn hay không. */
function matchesDishTypeTab(dish, activeTabId) {
  if (activeTabId === 'all') return true
  const tab = FILTER_TABS.find(t => t.id === activeTabId)
  if (!tab) return true
  const dishTypeId = Number(dish?.dish_type_id)
  if (Number.isInteger(dishTypeId) && dishTypeId > 0) {
    return dishTypeId === tab.dishTypeId
  }
  if (dish?.dishTypeName) {
    return String(dish.dishTypeName).toLowerCase() === tab.dishTypeName
  }
  return false
}

/**
 * Lọc danh sách món ăn theo TỪNG TỪ trong tên món ăn:
 * - Gõ có dấu (VD: "bò", "cá", "gà") -> giữ nguyên dấu, khớp nguyên từ trước; chỉ khớp tiền tố từ cuối khi đang gõ dở.
 * - Gõ không dấu (VD: "canh ga") -> khớp nguyên từ không dấu.
 */
function filterDishesByNameWords(dishes, query) {
  const raw = String(query || '').trim()
  if (!raw) return dishes

  const rawLower = raw.toLowerCase()
  const normQuery = normalizeViText(raw)
  const hasAccents = rawLower !== normQuery
  const queryTokens = tokenizeWords(hasAccents ? rawLower : normQuery)
  if (queryTokens.length === 0) return dishes

  const exactWordMatches = []
  const prefixFallbackMatches = []

  for (const dish of dishes) {
    const cleanName = stripDishEmoji(dish?.name || '')
    const targetWords = tokenizeWords(hasAccents ? cleanName.toLowerCase() : normalizeViText(cleanName))
    if (targetWords.length === 0) continue

    // Tầng 1: mọi từ trong ô tìm kiếm đều khớp chính xác nguyên từ trong tên món
    if (queryTokens.every(qt => targetWords.includes(qt))) {
      exactWordMatches.push(dish)
      continue
    }

    // Tầng 2 (dự phòng khi người dùng đang gõ dở từ cuối): các từ trước khớp nguyên từ, từ cuối khớp tiền tố
    const leadTokens = queryTokens.slice(0, -1)
    const lastToken = queryTokens[queryTokens.length - 1]
    if (
      leadTokens.every(qt => targetWords.includes(qt)) &&
      targetWords.some(w => w.startsWith(lastToken))
    ) {
      prefixFallbackMatches.push(dish)
    }
  }

  return exactWordMatches.length > 0 ? exactWordMatches : prefixFallbackMatches
}

export default function SavedPage({ onShowRecipe, onNavigate }) {
  const {
    savedDishes: allSavedDishes,
    toggleSave,
    members,
  } = useApp()
  const toast = useToast()

  const [searchQuery, setSearchQuery] = useState('')
  const [activeType, setActiveType] = useState('all')

  const filteredDishes = useMemo(() => {
    const byType = allSavedDishes.filter(dish => matchesDishTypeTab(dish, activeType))
    return filterDishesByNameWords(byType, searchQuery)
  }, [allSavedDishes, activeType, searchQuery])

  const hasActiveFilter = Boolean(searchQuery.trim() || activeType !== 'all')

  function handleResetFilters() {
    setSearchQuery('')
    setActiveType('all')
  }

  /** Mở món đã lưu sang trang Vào bếp với khẩu phần luôn mặc định 1 người ăn (không phụ thuộc Thực đơn). */
  function handleOpenDishInCook(dishId) {
    if (onShowRecipe && dishId) {
      onShowRecipe(dishId, { source: 'explore' })
    }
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

      {/* B. Search & Real DB Category Filter */}
      {allSavedDishes.length > 0 && (
        <div className="mrc-controls">
          <div className="mrc-search">
            <Search size={16} className="mrc-search-ico" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên món ăn..."
              aria-label="Tìm kiếm món ăn đã lưu theo tên"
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
            </div>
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
                    onClick={() => handleOpenDishInCook(dish.id)}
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
                    onClick={() => handleOpenDishInCook(dish.id)}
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
                      onClick={() => handleOpenDishInCook(dish.id)}
                    >
                      <span>Vào bếp nấu</span>
                      <ArrowRight size={14} strokeWidth={2} />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
