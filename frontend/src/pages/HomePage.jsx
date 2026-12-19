/**
 * @file pages/HomePage.jsx
 * @description Trang chủ DailyMeal — Bố cục Editorial 3 tầng:
 * - Tầng 1: Hero Banner lớn giữ trọn bản sắc Botanical Leaf & thanh tìm kiếm.
 * - Tầng 2 (65% / 35%): Cột trái mở trên nền kem với Gallery bất đối xứng (1 món chính nổi bật + 2 món ăn kèm),
 *   Cột phải là Widget Thực đơn theo ngày làm nổi bật bữa ăn theo thời gian thực & tổng kết dinh dưỡng.
 * - Tầng 3 (60% / 40%): Danh sách đi chợ 2 cột cô đọng + Gia đình mình dạng danh sách ngang & cảnh báo dị ứng.
 */
import { useState, useMemo } from 'react'
import { AlertTriangle, ChevronRight, Clock, Flame, Heart, Search, Sparkles } from 'lucide-react'
import { dishes as fallbackDishes } from '@/data/dishes'
import { prefLabel } from '../utils/family'
import { getCurrentWeekDates } from '@/utils/date'
import { getInitials } from '@/utils/user'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import BrandLogo from '@/components/common/BrandLogo'

const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const FULL_DAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']

const HOME_FILTER_CHIPS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'quick', label: 'Dưới 30 phút' },
  { id: 'fresh', label: 'Thanh mát' },
  { id: 'stir', label: 'Món xào' },
  { id: 'chicken', label: 'Có sẵn thịt gà' },
]

function dishPrefix(dish) {
  return stripDishEmoji(dish?.name || '')
    .toLowerCase()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ')
}

function difficultyLabel(time) {
  const mins = Number(time) || 25
  if (mins <= 25) return 'Dễ nấu'
  if (mins <= 45) return 'Vừa phải'
  return 'Cầu kỳ'
}

function parseKcalNumber(calStr) {
  const n = parseInt(String(calStr || '').replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) ? n : 0
}

function matchesQuickChip(dish, chipId) {
  if (!dish || chipId === 'all') return true
  const name = stripDishEmoji(dish.name || '').toLowerCase()
  const cat = String(dish.category || '').toLowerCase()
  const desc = String(dish.desc || '').toLowerCase()
  const ings = Array.isArray(dish.ingredients) ? dish.ingredients.join(' ').toLowerCase() : ''

  if (chipId === 'quick') return Number(dish.time) > 0 && Number(dish.time) <= 30
  if (chipId === 'fresh') {
    return (
      dish.type === 'canh' ||
      dish.type === 'rau' ||
      /canh|súp|salad|nộm|gỏi|thanh mát|chua/.test(`${name} ${cat}`)
    )
  }
  if (chipId === 'stir') {
    return /xào|áp chảo|rang/.test(`${name} ${cat}`)
  }
  if (chipId === 'chicken') {
    return /\bgà\b/.test(`${name} ${desc} ${ings}`)
  }
  return true
}

/**
 * Chọn 3 món cho mâm cơm bất đối xứng: ưu tiên 1 món mặn chính + 2 món ăn kèm khác dòng món & danh mục.
 */
function pickBalancedGallery(pool, count = 3) {
  if (!Array.isArray(pool) || pool.length === 0) return []
  const picked = []
  const seenIds = new Set()
  const seenPrefixes = new Set()
  const seenCats = new Set()

  // Chọn món chính nổi bật trước (ưu tiên món mặn nếu có)
  const heroCandidate = pool.find(d => d.type === 'man') || pool[0]
  if (heroCandidate) {
    picked.push(heroCandidate)
    seenIds.add(heroCandidate.id)
    seenPrefixes.add(dishPrefix(heroCandidate))
    seenCats.add(heroCandidate.category || heroCandidate.type)
  }

  for (const d of pool) {
    if (picked.length >= count) break
    const p = dishPrefix(d)
    const c = d.category || d.type
    if (!seenIds.has(d.id) && !seenPrefixes.has(p) && !seenCats.has(c)) {
      picked.push(d)
      seenIds.add(d.id)
      seenPrefixes.add(p)
      seenCats.add(c)
    }
  }
  if (picked.length < count) {
    for (const d of pool) {
      if (picked.length >= count) break
      const p = dishPrefix(d)
      if (!seenIds.has(d.id) && !seenPrefixes.has(p)) {
        picked.push(d)
        seenIds.add(d.id)
        seenPrefixes.add(p)
      }
    }
  }
  if (picked.length < count) {
    for (const d of pool) {
      if (picked.length >= count) break
      if (!seenIds.has(d.id)) {
        picked.push(d)
        seenIds.add(d.id)
      }
    }
  }
  return picked
}

function getTimeContext() {
  const now = new Date()
  const dow = now.getDay()
  const todayIdx = dow === 0 ? 6 : dow - 1
  const h = now.getHours()
  let currentSlot = 'dinner'
  if (h < 10) currentSlot = 'breakfast'
  else if (h < 15) currentSlot = 'lunch'
  return { todayIdx, currentSlot }
}

export default function HomePage({ onNavigate, onShowRecipe }) {
  const toast = useToast()
  const {
    catalogDishes,
    totalRecipesCount,
    dishCache,
    ingredients,
    checked,
    checkIngredient,
    members,
    weekPlan,
    saved,
    toggleSave,
  } = useApp()

  const dates = useMemo(() => getCurrentWeekDates(), [])
  const [{ todayIdx, currentSlot }] = useState(getTimeContext)
  const [activeDay, setActiveDay] = useState(todayIdx)
  const [heroQuery, setHeroQuery] = useState('')
  const [activeChip, setActiveChip] = useState('all')

  const activeCatalog = catalogDishes.length > 0 ? catalogDishes : fallbackDishes
  const findDish = id => dishCache[id] || activeCatalog.find(d => d.id === id) || activeCatalog[0]

  const featuredDishes = useMemo(() => {
    const filtered = activeCatalog.filter(d => matchesQuickChip(d, activeChip))
    return pickBalancedGallery(filtered, 3)
  }, [activeCatalog, activeChip])

  const heroDish = featuredDishes[0] || null
  const sideDishes = featuredDishes.slice(1, 3)

  const safeWeekPlan = useMemo(() => (Array.isArray(weekPlan) ? weekPlan : []), [weekPlan])
  const selectedDayPlan = safeWeekPlan[activeDay] || safeWeekPlan[0] || {
    breakfast: activeCatalog[0]?.id,
    lunch: activeCatalog[1]?.id || activeCatalog[0]?.id,
    dinner: activeCatalog[2]?.id || activeCatalog[0]?.id,
  }

  const dayMeals = useMemo(() => {
    const slotOrder = { breakfast: 0, lunch: 1, dinner: 2 }
    const activeOrder = activeDay === todayIdx ? slotOrder[currentSlot] : -1
    return [
      { key: 'breakfast', short: 'Sáng', label: 'Bữa sáng', dish: findDish(selectedDayPlan?.breakfast) },
      { key: 'lunch', short: 'Trưa', label: 'Bữa trưa', dish: findDish(selectedDayPlan?.lunch) },
      { key: 'dinner', short: 'Tối', label: 'Bữa tối', dish: findDish(selectedDayPlan?.dinner) },
    ].map((meal, idx) => ({
      ...meal,
      isCurrent: activeDay === todayIdx && idx === activeOrder,
      isPast: activeDay === todayIdx && idx < activeOrder,
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDayPlan, activeDay, todayIdx, currentSlot, dishCache, activeCatalog])

  const totalDayKcal = useMemo(
    () => dayMeals.reduce((sum, m) => sum + parseKcalNumber(m.dish?.cal), 0),
    [dayMeals]
  )

  const displayedIngredients = ingredients.slice(0, 5)
  const totalShopCount = ingredients.length
  const hiddenShopCount = Math.max(0, totalShopCount - displayedIngredients.length)
  const doneShopCount = checked.size
  const shopPercent = totalShopCount > 0 ? Math.min(100, Math.round((doneShopCount / totalShopCount) * 100)) : 0

  const allergyList = useMemo(() => {
    const seen = new Set()
    members.forEach(m => {
      if (Array.isArray(m.allergies)) {
        m.allergies.forEach(item => {
          const clean = String(item || '').trim()
          if (clean) seen.add(clean)
        })
      }
    })
    return [...seen]
  }, [members])

  function handleHeroSearch(e) {
    e.preventDefault()
    onNavigate('recipes', heroQuery)
  }

  function handleSaveDish(e, dish) {
    e.stopPropagation()
    const cleanName = stripDishEmoji(dish.name)
    const wasSaved = saved.has(dish.id)
    toggleSave(dish.id, dish)
    toast(wasSaved ? 'Đã bỏ món khỏi danh sách lưu' : `Đã lưu "${cleanName}" vào món yêu thích`)
  }

  function openOnKey(e, dishId) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onShowRecipe(dishId)
    }
  }

  return (
    <section id="page-home">
      {/* ── Tầng 1: Hero Banner lớn, ấn tượng (Giữ nguyên bản sắc DailyMeal) ── */}
      <section className="hero" aria-label="Banner chào mừng">
        <div className="hero-content">
          <div className="eyebrow">♥ TỪ BẾP NHÀ ĐẾN TRÁI TIM</div>
          <h2>
            Hôm nay<br />nhà mình ăn gì?
          </h2>
          <p>
            Khám phá {totalRecipesCount.toLocaleString('vi-VN')}+ công thức ngon, dễ nấu và lên thực đơn phù hợp cho gia đình bạn.
          </p>
          <form className="search" id="heroSearch" onSubmit={handleHeroSearch}>
            <input
              id="heroQuery"
              value={heroQuery}
              onChange={e => setHeroQuery(e.target.value)}
              placeholder="Tìm món ăn, nguyên liệu, công thức..."
              aria-label="Tìm món ăn"
            />
            <button type="submit" className="hero-search-btn">
              <Search size={15} strokeWidth={2.2} aria-hidden="true" />
              Tìm món
            </button>
          </form>
        </div>
      </section>

      {/* ── Tầng 2: Lưới 2 cột 65% (Gallery ẩm thực mở) / 35% (Widget Thực đơn) ── */}
      <div className="content-grid">
        <div className="home-left-col">
          <div className="section-head">
            <div>
              <h3>Gợi ý mâm cơm hôm nay</h3>
              <p>Chọn lọc hài hòa giữa món mặn chính và món ăn kèm đưa cơm</p>
            </div>
            <button type="button" className="text-link" onClick={() => onNavigate('recipes')}>
              Xem tất cả →
            </button>
          </div>

          <div className="home-filter-chips" role="tablist" aria-label="Lọc nhanh gợi ý món ăn">
            {HOME_FILTER_CHIPS.map(chip => (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={activeChip === chip.id}
                className={`home-filter-chip${activeChip === chip.id ? ' active' : ''}`}
                onClick={() => setActiveChip(chip.id)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {heroDish ? (
            <div className="meal-gallery">
              {/* Món chính nổi bật (50% trái — thẻ ảnh tràn viền) */}
              {(() => {
                const heroName = stripDishEmoji(heroDish.name)
                const isHeroSaved = saved.has(heroDish.id)
                const heroImg = sanitizeFoodImageUrl(heroDish.img, heroDish.id)
                return (
                  <article
                    className="meal-hero-card"
                    role="button"
                    tabIndex={0}
                    aria-label={`Xem công thức ${heroName}`}
                    onClick={() => onShowRecipe(heroDish.id)}
                    onKeyDown={e => openOnKey(e, heroDish.id)}
                  >
                    <img
                      src={heroImg}
                      alt={heroName}
                      onError={e => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src = sanitizeFoodImageUrl('', heroDish.id)
                      }}
                    />
                    <div className="meal-hero-scrim" aria-hidden="true" />
                    <div className="meal-hero-top">
                      <span className="meal-overlay-pill">{heroDish.category}</span>
                      <button
                        type="button"
                        className={`heart${isHeroSaved ? ' saved' : ''}`}
                        onClick={e => handleSaveDish(e, heroDish)}
                        aria-label={isHeroSaved ? 'Bỏ lưu món' : 'Lưu món'}
                      >
                        <Heart size={15} strokeWidth={2.2} fill={isHeroSaved ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <div className="meal-hero-bottom">
                      <span className="meal-featured-tag">Món chính gợi ý</span>
                      <h4 title={heroName}>{heroName}</h4>
                      <div className="meal-slim-meta meal-slim-meta--light">
                        <span><Clock size={13} strokeWidth={2} aria-hidden="true" /> {heroDish.time} phút</span>
                        <span aria-hidden="true">•</span>
                        <span><Sparkles size={13} strokeWidth={2} aria-hidden="true" /> {difficultyLabel(heroDish.time)}</span>
                        <span aria-hidden="true">•</span>
                        <span><Flame size={13} strokeWidth={2} aria-hidden="true" /> {heroDish.cal}</span>
                      </div>
                    </div>
                  </article>
                )
              })()}

              {/* 2 Món ăn kèm xếp dọc (50% phải) */}
              <div className="meal-side-stack">
                {sideDishes.map(dish => {
                  const cleanName = stripDishEmoji(dish.name)
                  const isSaved = saved.has(dish.id)
                  const imgSrc = sanitizeFoodImageUrl(dish.img, dish.id)
                  return (
                    <article
                      key={dish.id}
                      className="meal-side-card"
                      role="button"
                      tabIndex={0}
                      aria-label={`Xem công thức ${cleanName}`}
                      onClick={() => onShowRecipe(dish.id)}
                      onKeyDown={e => openOnKey(e, dish.id)}
                    >
                      <div className="meal-side-thumb">
                        <img
                          src={imgSrc}
                          alt={cleanName}
                          loading="lazy"
                          onError={e => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = sanitizeFoodImageUrl('', dish.id)
                          }}
                        />
                      </div>
                      <div className="meal-side-body">
                        <div className="meal-side-top">
                          <span className="meal-side-cat">{dish.category}</span>
                          <button
                            type="button"
                            className={`heart meal-side-heart${isSaved ? ' saved' : ''}`}
                            onClick={e => handleSaveDish(e, dish)}
                            aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món'}
                          >
                            <Heart size={13} strokeWidth={2.2} fill={isSaved ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                        <h4 title={cleanName}>{cleanName}</h4>
                        <div className="meal-slim-meta">
                          <span><Clock size={12} strokeWidth={2} aria-hidden="true" /> {dish.time} phút</span>
                          <span aria-hidden="true">•</span>
                          <span>{difficultyLabel(dish.time)}</span>
                          <span aria-hidden="true">•</span>
                          <span>{dish.cal}</span>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="home-empty-filter">
              <p>Chưa có món phù hợp với bộ lọc này trong danh sách gợi ý nhanh.</p>
              <button type="button" className="text-link" onClick={() => setActiveChip('all')}>
                Hiển thị lại tất cả →
              </button>
            </div>
          )}
        </div>

        {/* Cột phải (35%): Widget Thực đơn theo ngày nhận biết thời gian thực */}
        <aside className="side-stack">
          <div className="panel home-week-widget">
            <div className="section-head">
              <div>
                <h3>Thực đơn {FULL_DAYS[activeDay]} ({dates[activeDay]})</h3>
                <p>Chạm vào món để xem nhanh công thức</p>
              </div>
            </div>

            <div className="week-strip" role="tablist" aria-label="Chọn ngày trong tuần">
              {SHORT_DAYS.map((label, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={activeDay === i}
                  className={`day${activeDay === i ? ' active' : ''}`}
                  onClick={() => setActiveDay(i)}
                >
                  <b>{label}</b>
                  {dates[i]}
                </button>
              ))}
            </div>

            <div className="home-week-meals">
              {dayMeals.map(m => {
                const cleanName = stripDishEmoji(m.dish.name)
                const imgSrc = sanitizeFoodImageUrl(m.dish.img, m.dish.id)
                return (
                  <div
                    key={m.key}
                    role="button"
                    tabIndex={0}
                    className={`meal-row meal-row--interactive${m.isCurrent ? ' meal-row--current' : ''}${m.isPast ? ' meal-row--past' : ''}`}
                    aria-label={`${m.label}: ${cleanName}. Bấm để xem chi tiết`}
                    onClick={() => onShowRecipe(m.dish.id)}
                    onKeyDown={e => openOnKey(e, m.dish.id)}
                  >
                    <img
                      src={imgSrc}
                      alt={cleanName}
                      onError={e => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src = sanitizeFoodImageUrl('', m.dish.id)
                      }}
                    />
                    <div className="meal-info">
                      <div className="meal-slot-head">
                        <small>{m.short}</small>
                        {m.isCurrent && <span className="meal-now-tag">Bữa sắp tới</span>}
                      </div>
                      <strong title={cleanName}>{cleanName}</strong>
                      {!m.isPast && (
                        <span className="meal-time-meta">
                          <Clock size={11} strokeWidth={2} aria-hidden="true" />
                          {m.dish.time} phút · {m.dish.cal}
                        </span>
                      )}
                    </div>
                    <ChevronRight size={16} strokeWidth={2} className="meal-row-arrow" aria-hidden="true" />
                  </div>
                )
              })}
            </div>

            <div className="week-widget-footer">
              <div className="week-nutrition-bar">
                <span>Tổng dinh dưỡng:</span>
                <strong>~{totalDayKcal.toLocaleString('vi-VN')} kcal · Đủ 3 bữa</strong>
              </div>
              <button
                type="button"
                className="week-widget-cta"
                onClick={() => onNavigate('plan')}
              >
                Chỉnh sửa thực đơn →
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* ── Tầng 3: Lưới 60% / 40% — Đi chợ 2 cột cô đọng & Gia đình danh sách ngang ── */}
      <div className="lower-grid">
        <section className="panel home-lower-panel" aria-labelledby="shopping-heading">
          <div className="section-head">
            <div>
              <h3 id="shopping-heading">Danh sách đi chợ ({doneShopCount}/{totalShopCount})</h3>
              <p>Tích nhanh nguyên liệu vừa mua ngay tại trang chủ</p>
            </div>
            <button type="button" className="text-link" onClick={() => onNavigate('shopping')}>
              Mở danh sách →
            </button>
          </div>

          {ingredients.length === 0 ? (
            <p className="empty-state" style={{ padding: '14px 0' }}>Giỏ đi chợ đang trống.</p>
          ) : (
            <div className="shopping-list shopping-list--2col">
              {displayedIngredients.map((item, i) => {
                const isDone = checked.has(i)
                return (
                  <label key={i} className={`shop-item shop-item--compact${isDone ? ' is-done' : ''}`}>
                    <input
                      type="checkbox"
                      checked={isDone}
                      onChange={e => checkIngredient(i, e.target.checked)}
                    />
                    <span className="shop-item-text" title={`${item[0]} (${item[1]})`}>
                      {item[0]} <em className="shop-qty-inline">({item[1]})</em>
                    </span>
                  </label>
                )
              })}
              {hiddenShopCount > 0 && (
                <button
                  type="button"
                  className="shop-more-cell"
                  onClick={() => onNavigate('shopping')}
                >
                  +{hiddenShopCount} món khác...
                </button>
              )}
            </div>
          )}

          <div className="budget home-shop-footer">
            <div className="home-shop-progress-wrap">
              <div className="home-shop-progress-meta">
                <small>Tiến độ chuẩn bị</small>
                <strong>Đã mua {doneShopCount}/{totalShopCount} món</strong>
              </div>
              <div className="home-shop-bar" role="progressbar" aria-valuenow={shopPercent} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${shopPercent}%` }} />
              </div>
            </div>
            <button type="button" className="primary" onClick={() => onNavigate('shopping')}>
              Đi chợ ngay →
            </button>
          </div>
        </section>

        <section className="panel home-lower-panel" aria-labelledby="family-heading">
          <div className="section-head">
            <div>
              <h3 id="family-heading">Gia đình mình ({members.length} thành viên)</h3>
              <p>Khẩu vị ưu tiên cho thực đơn hằng ngày</p>
            </div>
            <button type="button" className="text-link" onClick={() => onNavigate('family')}>
              Quản lý →
            </button>
          </div>

          <div className="family-compact-list">
            {members.map(m => {
              const likesSummary = Array.isArray(m.likes) && m.likes.length > 0
                ? m.likes.slice(0, 2).join(', ')
                : prefLabel(m)
              return (
                <div key={m.id} className="family-compact-row">
                  <div className="avatar family-avatar-compact" aria-hidden="true">
                    {getInitials(m.name)}
                  </div>
                  <div className="family-compact-identity">
                    <strong>{m.name}</strong>
                    <small>({m.age}t)</small>
                  </div>
                  <span className="family-compact-likes" title={likesSummary}>
                    {likesSummary}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="family-allergy-summary">
            <AlertTriangle size={15} strokeWidth={2} aria-hidden="true" />
            <span>
              {allergyList.length > 0 ? (
                <>
                  <strong>Dị ứng:</strong> {allergyList.join(', ')}
                </>
              ) : (
                'Chưa ghi nhận dị ứng thực phẩm'
              )}
            </span>
          </div>
        </section>
      </div>

      {/* ── Footer gọn, đồng bộ ── */}
      <footer className="footer">
        <div className="footer-brand-col">
          <BrandLogo size="preview" />
          <div className="footer-sub">Trợ lý lập mâm cơm gia đình Việt & Đi chợ thông minh.</div>
        </div>
        <div className="footer-links-row">
          <button type="button" className="link-btn" onClick={() => onNavigate('recipes')}>Kho công thức</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link-btn" onClick={() => onNavigate('plan')}>Lên thực đơn</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link-btn" onClick={() => onNavigate('guide')}>Hướng dẫn sử dụng</button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => toast('Bảo mật: Dữ liệu thực đơn & khẩu vị gia đình của bạn được bảo vệ an toàn.')}
          >
            Quyền riêng tư
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => toast('Hotline hỗ trợ: 1900 8888 • Email: hotro@dailymeal.vn')}
          >
            Góp ý & Liên hệ
          </button>
        </div>
      </footer>
    </section>
  )
}
