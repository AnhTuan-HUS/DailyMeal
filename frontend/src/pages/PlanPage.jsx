/**
 * @file pages/PlanPage.jsx
 * @description Trang Lên thực đơn tuần (7 ngày × 3 bữa) đồng bộ thời gian thực với Trang chủ
 * và kho công thức PostgreSQL từ `AppContext`, hỗ trợ đổi món, tạo lại thực đơn và đẩy nguyên liệu sang Đi chợ.
 */
import { useState, useMemo, useRef } from 'react'
import { AlertTriangle, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { dishes as fallbackDishes } from '@/data/dishes'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getCurrentWeekDates } from '@/utils/date'
import MemberModal from '@/components/family/MemberModal'
import NutritionIncompleteModal from '@/components/family/NutritionIncompleteModal'
import dishFallback from '@/assets/dish-fallback.svg'

const MEAL_TYPES = [
  { key: 'breakfast', label: 'Bữa sáng', tag: 'SÁNG', dot: '#d97236' },
  { key: 'lunch',     label: 'Bữa trưa',  tag: 'TRƯA', dot: '#3d8f61' },
  { key: 'dinner',    label: 'Bữa tối',   tag: 'TỐI',  dot: '#2e7d52' },
]

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']
const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function getDayIngredients(dayMeals) {
  const all = []
  MEAL_TYPES.forEach(mt => {
    const dish = dayMeals[mt.key]
    if (dish && Array.isArray(dish.ingredients)) {
      dish.ingredients.forEach(ing => all.push(ing))
    }
  })
  const seen = new Set()
  return all.filter(x => {
    const key = String(x).toLowerCase().trim()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function getDayStats(dayMeals) {
  let time = 0
  let cal = 0
  MEAL_TYPES.forEach(mt => {
    const d = dayMeals[mt.key]
    if (d) {
      time += d.time || 0
      cal += parseInt(d.cal) || 0
    }
  })
  return { time, cal }
}

export default function PlanPage({ onShowRecipe, onNavigate }) {
  const toast = useToast()
  const {
    catalogDishes,
    dishCache,
    weekPlan,
    swapWeekMeal,
    regenerateWeekPlan,
    addBulkIngredients,
    incompleteMembers,
    updateMember,
  } = useApp()
  const dates = useMemo(() => getCurrentWeekDates(), [])

  const [activeDay, setActiveDay] = useState(() => {
    const dow = new Date().getDay()
    return dow === 0 ? 6 : dow - 1
  })
  const [showIngredients, setShowIngredients] = useState(false)
  const [showNutritionWarn, setShowNutritionWarn] = useState(false)
  const [editingMember, setEditingMember] = useState(null)
  const weekScrollRef = useRef(null)

  function scrollWeekOverview(dir) {
    const el = weekScrollRef.current
    if (!el) return
    el.scrollBy({ left: dir * 244, behavior: 'smooth' })
  }

  const activePool = catalogDishes.length > 0 ? catalogDishes : fallbackDishes
  const resolveDish = id => dishCache[id] || activePool.find(d => d.id === id) || activePool[0]

  // Ánh xạ kế hoạch ID trong AppContext sang đối tượng món ăn đầy đủ cho 7 ngày
  const resolvedPlan = useMemo(() => {
    return WEEKDAYS.map((_, idx) => {
      const entry = weekPlan?.[idx] || {}
      return {
        breakfast: resolveDish(entry.breakfast),
        lunch: resolveDish(entry.lunch || activePool[1]?.id),
        dinner: resolveDish(entry.dinner || activePool[2]?.id),
      }
    })
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [weekPlan, dishCache, activePool])

  function handleSwapMeal(dayIdx, mealKey) {
    swapWeekMeal(dayIdx, mealKey)
    toast('Đã đổi sang món ăn mới từ kho công thức')
  }

  function handleRegenerate() {
    // Nếu còn hồ sơ gia đình thiếu năm sinh hoặc giới tính -> hiện modal nhắc cập nhật trước khi gợi ý mâm cơm
    if (incompleteMembers.length > 0) {
      setShowNutritionWarn(true)
      return
    }
    regenerateWeekPlan()
    toast('Đã tạo thực đơn tuần mới cân bằng từ CSDL')
  }

  function handleContinueRegenerate() {
    setShowNutritionWarn(false)
    regenerateWeekPlan()
    toast('Đã tạo thực đơn gợi ý tạm thời (hãy bổ sung hồ sơ để tính dinh dưỡng chuẩn hơn)')
  }

  async function handleSaveIncompleteMember(data) {
    if (!editingMember) return
    await updateMember(editingMember.id, data)
    toast(`Đã cập nhật thông tin dinh dưỡng cho ${data.name}`)
    setEditingMember(null)
  }

  function pushToShopping(dayIdx) {
    const ings = getDayIngredients(resolvedPlan[dayIdx])
    const { addedCount } = addBulkIngredients(ings)
    toast(
      addedCount > 0
        ? `Đã thêm ${addedCount} nguyên liệu của ${WEEKDAYS[dayIdx]} vào danh sách đi chợ!`
        : `Nguyên liệu của ${WEEKDAYS[dayIdx]} đã có đủ trong giỏ đi chợ.`
    )
  }

  function pushWeekToShopping() {
    const allIngs = resolvedPlan.flatMap(dayMeals => getDayIngredients(dayMeals))
    const { addedCount } = addBulkIngredients(allIngs)
    toast(
      addedCount > 0
        ? `Đã thêm ${addedCount} nguyên liệu của cả tuần vào danh sách đi chợ!`
        : 'Toàn bộ nguyên liệu tuần này đã nằm trong giỏ đi chợ.'
    )
  }

  const todayStats = getDayStats(resolvedPlan[activeDay])
  const dayIngredients = getDayIngredients(resolvedPlan[activeDay])

  return (
    <section id="page-plan" className="plan-page">
      <div className="plan-toolbar">
        <div className="plan-week-tag">
          <span className="week-range">Tuần {dates[0]} – {dates[6]}</span>
          <span className="week-dot">•</span>
          <span className="week-sub">7 ngày · 21 bữa ăn</span>
        </div>

        <div className="plan-actions">
          {onNavigate && (
            <button className="btn-plan-link" onClick={() => onNavigate('shopping')}>
              Xem giỏ đi chợ →
            </button>
          )}
          <button className="btn-plan-outline" onClick={pushWeekToShopping}>
            Đẩy cả tuần sang Đi chợ
          </button>
          <button className="btn-plan-primary" onClick={handleRegenerate}>
            Tạo lại thực đơn
          </button>
        </div>
      </div>

      {/* Nhắc cập nhật hồ sơ cũ thiếu năm sinh / giới tính ngay tại trang Lên thực đơn */}
      {incompleteMembers.length > 0 && (
        <div className="fam-incomplete-banner fam-incomplete-banner--compact" role="region" aria-label="Cảnh báo thiếu thông tin dinh dưỡng">
          <div className="fam-incomplete-banner-body">
            <span className="fam-incomplete-banner-ico" aria-hidden="true">
              <AlertTriangle size={17} strokeWidth={2.2} />
            </span>
            <div>
              <strong>Chưa đủ thông tin để tính dinh dưỡng — Cập nhật ngay</strong>
              <p>
                Hồ sơ của {incompleteMembers.map(m => m.name).join(', ')} còn thiếu năm sinh hoặc giới tính để tính đúng nhu cầu năng lượng cho mâm cơm.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="fam-incomplete-banner-btn"
            onClick={() => setShowNutritionWarn(true)}
          >
            Cập nhật ngay
            <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="plan-day-strip" role="tablist">
        {WEEKDAYS.map((day, i) => {
          const isActive = i === activeDay
          const stats = getDayStats(resolvedPlan[i])
          return (
            <button
              key={day}
              role="tab"
              aria-selected={isActive}
              className={`plan-day-tab${isActive ? ' active' : ''}`}
              onClick={() => setActiveDay(i)}
            >
              <span className="plan-day-short">{SHORT_DAYS[i]}</span>
              <span className="plan-day-date">{dates[i]}</span>
              <span className="plan-day-time">{stats.time}p</span>
            </button>
          )
        })}
      </div>

      <div className="plan-detail">
        <div className="plan-detail-head">
          <div>
            <h3 className="plan-detail-title">
              {WEEKDAYS[activeDay]}, {dates[activeDay]}
            </h3>
            <div className="plan-detail-meta">
              <span>Tổng thời gian: <strong>{todayStats.time} phút</strong></span>
              <span>·</span>
              <span>Năng lượng: <strong>~{todayStats.cal} kcal</strong></span>
              <span>·</span>
              <span>Phần ăn: <strong>3–4 người</strong></span>
            </div>
          </div>
          <button
            className="btn-plan-subaction"
            onClick={() => pushToShopping(activeDay)}
          >
            + Đẩy nguyên liệu ngày này sang Đi chợ
          </button>
        </div>

        <div className="plan-meals">
          {MEAL_TYPES.map(mt => {
            const dish = resolvedPlan[activeDay][mt.key]
            if (!dish) return null
            return (
              <div key={mt.key} className="plan-meal-card">
                <div className="plan-meal-img-wrap">
                  <img
                    src={dish.img}
                    alt={dish.name}
                    className="plan-meal-img"
                    onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                  />
                  <span className="plan-meal-badge">{mt.label}</span>
                </div>
                <div className="plan-meal-body">
                  <div>
                    <h4 className="plan-meal-name">{dish.name}</h4>
                    <p className="plan-meal-desc">{dish.desc}</p>
                  </div>
                  <div className="plan-meal-meta">
                    <span className="plan-chip">{dish.category}</span>
                    <span className="plan-chip">{dish.time} phút</span>
                    <span className="plan-chip">{dish.cal}</span>
                  </div>
                  <div className="plan-meal-actions">
                    <button
                      className="btn-plan-swap"
                      onClick={() => handleSwapMeal(activeDay, mt.key)}
                      title="Đổi món ngẫu nhiên khác"
                    >
                      Đổi món
                    </button>
                    <button
                      className="btn-plan-view"
                      onClick={() => onShowRecipe(dish.id)}
                    >
                      Xem công thức →
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="plan-ingredients-section">
          <button
            className="plan-ingredients-toggle"
            onClick={() => setShowIngredients(!showIngredients)}
          >
            <span>Nguyên liệu cần chuẩn bị cho ngày này ({dayIngredients.length} loại)</span>
            <span className="plan-toggle-arrow">{showIngredients ? 'Thu gọn ▲' : 'Xem chi tiết ▼'}</span>
          </button>
          {showIngredients && (
            <div className="plan-ingredients-list">
              {dayIngredients.map((ing, i) => (
                <span key={i} className="plan-ing-chip">{ing}</span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="plan-week-overview">
        <div className="overview-header">
          <div>
            <h4 className="plan-section-title">Tổng quan 7 ngày trong tuần</h4>
            <span className="overview-hint">Vuốt ngang hoặc bấm mũi tên · Bấm vào từng ngày để xem chi tiết mâm cơm</span>
          </div>
          <div className="overview-controls" aria-label="Cuộn danh sách 7 ngày">
            <button
              type="button"
              className="overview-nav-btn"
              onClick={() => scrollWeekOverview(-1)}
              aria-label="Vuốt sang trái"
              title="Xem các ngày trước"
            >
              <ChevronLeft size={18} strokeWidth={2.2} />
            </button>
            <button
              type="button"
              className="overview-nav-btn"
              onClick={() => scrollWeekOverview(1)}
              aria-label="Vuốt sang phải"
              title="Xem các ngày tiếp theo"
            >
              <ChevronRight size={18} strokeWidth={2.2} />
            </button>
          </div>
        </div>
        <div className="plan-week-grid" ref={weekScrollRef}>
          {resolvedPlan.map((dayMeals, i) => {
            const stats = getDayStats(dayMeals)
            const isActive = i === activeDay
            return (
              <div
                key={i}
                className={`plan-week-card${isActive ? ' is-active' : ''}`}
                onClick={() => setActiveDay(i)}
              >
                <div className="plan-week-card-head">
                  <strong>{SHORT_DAYS[i]}</strong>
                  <span className="plan-week-date">{dates[i]}</span>
                </div>
                <div className="plan-week-meals">
                  {MEAL_TYPES.map(mt => (
                    <div key={mt.key} className="plan-week-meal-row">
                      <span className="meal-prefix">{mt.tag}</span>
                      <span className="meal-name">
                        {dayMeals[mt.key]?.name || '—'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="plan-week-card-foot">
                  <span>{stats.time}p</span>
                  <span>{stats.cal} kcal</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {showNutritionWarn && incompleteMembers.length > 0 && (
        <NutritionIncompleteModal
          incompleteMembers={incompleteMembers}
          onClose={() => setShowNutritionWarn(false)}
          onSelectMember={member => {
            setShowNutritionWarn(false)
            setEditingMember(member)
          }}
          onContinueAnyway={handleContinueRegenerate}
        />
      )}

      {editingMember && (
        <MemberModal
          member={editingMember}
          onClose={() => setEditingMember(null)}
          onSave={handleSaveIncompleteMember}
        />
      )}
    </section>
  )
}
