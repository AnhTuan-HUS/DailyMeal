/**
 * @file pages/HomePage.jsx
 * @description Trang chủ tổng quan (Dashboard Home Page) của ứng dụng DailyMeal.
 * Đồng bộ dữ liệu thời gian thực từ `AppContext`: thực đơn tuần thực tế (`weekPlan`), ngày tháng hiện tại,
 * danh sách đi chợ với ngân sách động (`calculateGroceryBudget`) và hồ sơ khẩu vị gia đình.
 */
import { useState, useMemo } from 'react'
import { AlertTriangle, CalendarDays, ChefHat, Search, ShoppingCart, Users } from 'lucide-react'
import { dishes as fallbackDishes } from '@/data/dishes'
import { roleOf, prefLabel } from '../utils/family'
import {
  getActivityLevelLabel,
  getSexLabel,
  isProfileMissingNutrition,
} from '@/services/eatingProfilesApi'
import { getCurrentWeekDates } from '@/utils/date'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import BrandLogo from '@/components/common/BrandLogo'
import MemberModal from '@/components/family/MemberModal'
import RecipeCard from '@/components/recipe/RecipeCard'
import dishFallback from '@/assets/dish-fallback.svg'

const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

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
    updateMember,
    weekPlan,
  } = useApp()
  const dates = useMemo(() => getCurrentWeekDates(), [])
  const [activeDay, setActiveDay] = useState(() => {
    const dow = new Date().getDay()
    return dow === 0 ? 6 : dow - 1
  })
  const [heroQuery, setHeroQuery] = useState('')
  const [editingMember, setEditingMember] = useState(null)

  async function handleSaveMember(data) {
    if (!editingMember) return
    await updateMember(editingMember.id, data)
    toast(`Đã cập nhật thông tin dinh dưỡng cho ${data.name}`)
    setEditingMember(null)
  }

  const activeCatalog = catalogDishes.length > 0 ? catalogDishes : fallbackDishes
  const findDish = id => dishCache[id] || activeCatalog.find(d => d.id === id) || activeCatalog[0]

  const safeWeekPlan = Array.isArray(weekPlan) ? weekPlan : []
  const selectedDayPlan = safeWeekPlan[activeDay] || safeWeekPlan[0] || {
    breakfast: activeCatalog[0]?.id,
    lunch: activeCatalog[1]?.id || activeCatalog[0]?.id,
    dinner: activeCatalog[2]?.id || activeCatalog[0]?.id,
  }
  const dayMeals = [
    { label: 'Bữa sáng', dish: findDish(selectedDayPlan?.breakfast) },
    { label: 'Bữa trưa', dish: findDish(selectedDayPlan?.lunch) },
    { label: 'Bữa tối',  dish: findDish(selectedDayPlan?.dinner) },
  ]

  function handleHeroSearch(e) {
    e.preventDefault()
    onNavigate('recipes', heroQuery)
  }

  return (
    <section id="page-home">
      {/* ── Hero ── */}
      <section className="hero" aria-label="Banner chào mừng">
        <div className="hero-content">
          <div className="eyebrow">♥ TỪ BẾP NHÀ ĐẾN TRÁI TIM</div>
          <h2>
            Hôm nay<br />nhà mình ăn gì?
          </h2>
          <p>Khám phá hàng nghìn công thức ngon, dễ nấu và lên thực đơn phù hợp cho gia đình bạn.</p>
          <form className="search" id="heroSearch" onSubmit={handleHeroSearch}>
            <input
              id="heroQuery"
              value={heroQuery}
              onChange={e => setHeroQuery(e.target.value)}
              placeholder="Tìm món ăn, nguyên liệu, công thức..."
              aria-label="Tìm món ăn"
            />
            <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Search size={15} strokeWidth={2.2} aria-hidden="true" />
              Tìm món
            </button>
          </form>
        </div>
      </section>

      {/* ── Quick links ── */}
      <div className="quick-links" role="list">
        <button className="quick" role="listitem" onClick={() => onNavigate('plan')}>
          <span className="quick-icon" aria-hidden="true"><CalendarDays size={22} strokeWidth={2} /></span>
          <span>
            <strong>Lên thực đơn</strong>
            <small>Gợi ý bữa ăn theo tuần</small>
          </span>
        </button>
        <button className="quick" role="listitem" onClick={() => onNavigate('shopping')}>
          <span className="quick-icon" aria-hidden="true"><ShoppingCart size={22} strokeWidth={2} /></span>
          <span>
            <strong>Đi chợ</strong>
            <small>Danh sách nguyên liệu</small>
          </span>
        </button>
        <button className="quick" role="listitem" onClick={() => onNavigate('cook')}>
          <span className="quick-icon" aria-hidden="true"><ChefHat size={22} strokeWidth={2} /></span>
          <span>
            <strong>Vào bếp</strong>
            <small>Hướng dẫn chi tiết</small>
          </span>
        </button>
        <button className="quick" role="listitem" onClick={() => onNavigate('family')}>
          <span className="quick-icon" aria-hidden="true"><Users size={22} strokeWidth={2} /></span>
          <span>
            <strong>Gia đình</strong>
            <small>Quản lý khẩu vị</small>
          </span>
        </button>
      </div>

      {/* ── Content grid ── */}
      <div className="content-grid">
        {/* Left: recipes */}
        <div>
          <div className="section-head">
            <div>
              <h3>Gợi ý cho bữa ăn hôm nay</h3>
              <p>Món ngon được chọn từ kho {totalRecipesCount.toLocaleString('vi-VN')} công thức bếp Việt</p>
            </div>
            <button className="text-link" onClick={() => onNavigate('recipes')}>Xem tất cả →</button>
          </div>
          <div className="recipes">
            {activeCatalog.slice(0, 3).map(d => (
              <RecipeCard key={d.id} dish={d} onShowRecipe={onShowRecipe} />
            ))}
          </div>
        </div>

        {/* Right: sidebar panels */}
        <aside className="side-stack">
          {/* Week plan panel — Đồng bộ thời gian thực với trang Lên thực đơn */}
          <div className="panel">
            <div className="section-head">
              <div>
                <h3>Thực đơn tuần này</h3>
                <p>{dates[0]} – {dates[6]} · Gợi ý cân bằng dinh dưỡng</p>
              </div>
              <button className="text-link" onClick={() => onNavigate('plan')}>Chi tiết →</button>
            </div>
            <div className="week-strip">
              {SHORT_DAYS.map((label, i) => (
                <button
                  key={i}
                  className={`day${activeDay === i ? ' active' : ''}`}
                  onClick={() => setActiveDay(i)}
                >
                  <b>{label}</b>
                  {dates[i]}
                </button>
              ))}
            </div>
            {/* Bữa ăn thực tế của ngày đang chọn */}
            <div>
              {dayMeals.map((m, i) => (
                <div className="meal-row" key={i}>
                  <img
                    src={m.dish.img}
                    alt={m.dish.name}
                    onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                  />
                  <div className="meal-info">
                    <small>{m.label}</small>
                    <strong>{m.dish.name}</strong>
                    <span>◷ {m.dish.time} phút · {m.dish.cal}</span>
                  </div>
                  <button className="mini-btn" onClick={() => onShowRecipe(m.dish.id)}>
                    Chi tiết
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Promo panel */}
          <div className="panel promo">
            <div className="promo-icon">⏱️</div>
            <div>
              <strong>Tối nay chỉ có 30 phút?</strong>
              <p>Khám phá những món ngon, đơn giản, tiết kiệm thời gian.</p>
              <button className="text-link" onClick={() => onNavigate('recipes')}>Xem món nhanh →</button>
            </div>
          </div>
        </aside>
      </div>

      {/* ── Lower grid ── */}
      <div className="lower-grid">
        {/* Shopping list */}
        <section className="panel" aria-labelledby="shopping-heading">
          <div className="section-head">
            <div>
              <h3 id="shopping-heading">Danh sách đi chợ</h3>
              <p>Nguyên liệu cần chuẩn bị ({ingredients.length - checked.size}/{ingredients.length} món chưa mua)</p>
            </div>
            <button className="text-link" onClick={() => onNavigate('shopping')}>Mở danh sách →</button>
          </div>
          <div className="shopping-list">
            {ingredients.length === 0 ? (
              <p className="empty-state" style={{ padding: '14px 0' }}>Giỏ đi chợ đang trống.</p>
            ) : (
              ingredients.slice(0, 6).map((item, i) => (
                <label key={i} className="shop-item">
                  <input
                    type="checkbox"
                    checked={checked.has(i)}
                    onChange={e => checkIngredient(i, e.target.checked)}
                  />
                  <span style={checked.has(i) ? { textDecoration: 'line-through', color: 'var(--muted)' } : {}}>
                    {item[0]}
                  </span>
                  <span className="qty">{item[1]}</span>
                </label>
              ))
            )}
          </div>
          <div className="budget">
            <div>
              <small>Tiến độ chuẩn bị</small>
              <strong>Đã mua {checked.size}/{ingredients.length} món</strong>
            </div>
            <button className="primary" onClick={() => onNavigate('shopping')}>Đi chợ ngay →</button>
          </div>
        </section>

        {/* Family */}
        <section className="panel" aria-labelledby="family-heading">
          <div className="section-head">
            <div>
              <h3 id="family-heading">Gia đình mình</h3>
              <p>Khẩu vị và sở thích của các thành viên</p>
            </div>
            <button className="text-link" onClick={() => onNavigate('family')}>Quản lý →</button>
          </div>
          <div className="family-grid">
            {members.map(m => {
              const isIncomplete = isProfileMissingNutrition(m)
              const hasAge = typeof m.age === 'number' && Number.isFinite(m.age)
              const sexLabel = getSexLabel(m.sex)
              const activityLabel = getActivityLevelLabel(m.activity_level)
              const metaParts = [
                hasAge ? `${m.age} tuổi` : 'Chưa có năm sinh',
                sexLabel || null,
                activityLabel,
              ].filter(Boolean)

              return (
                <div
                  key={m.id}
                  className={`family-member${isIncomplete ? ' family-member--incomplete' : ''}`}
                >
                  <div className="avatar" style={{ fontSize: 18 }}>{roleOf(m.role).emoji}</div>
                  <div className="family-member-body">
                    <strong>{m.name}</strong>
                    <small>{metaParts.join(' · ')}</small>
                    <small>{prefLabel(m)}</small>
                    {isIncomplete && (
                      <button
                        type="button"
                        className="home-missing-badge"
                        onClick={() => setEditingMember(m)}
                      >
                        <AlertTriangle size={12} strokeWidth={2.2} aria-hidden="true" />
                        <span>Chưa đủ thông tin để tính dinh dưỡng — Cập nhật ngay</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      {editingMember && (
        <MemberModal
          member={editingMember}
          onClose={() => setEditingMember(null)}
          onSave={handleSaveMember}
        />
      )}

      {/* ── Footer ── */}
      <footer className="footer">
        <div>
          <BrandLogo size="preview" />
          <div style={{ fontSize: 12, marginTop: 6 }}>Trợ lý lập mâm cơm gia đình Việt & Đi chợ thông minh.</div>
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 12.5, alignItems: 'center' }}>
          <button type="button" className="link-btn" onClick={() => onNavigate('guide')}>Hướng dẫn sử dụng</button>
          <span>·</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => toast('Bảo mật: Dữ liệu thực đơn & khẩu vị gia đình của bạn được bảo vệ an toàn.')}
          >
            Quyền riêng tư
          </button>
          <span>·</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => toast('Hotline hỗ trợ: 1900 8888 • Email: hotro@dailymeal.vn')}
          >
            Liên hệ
          </button>
        </div>
      </footer>
    </section>
  )
}
