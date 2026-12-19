/**
 * @file pages/PlanPage.jsx
 * @description Trang Lên thực đơn tuần (7 ngày × 3 bữa) theo phong cách Modern Vietnamese Kitchen × Editorial
 * lấy cảm hứng từ Duchy Café: Asymmetric Split Hero, Double-Rule Day Strip, 1+2 Culinary Showcase,
 * Split Nguyên liệu & Khẩu vị gia đình, và Weekly Folio tinh giản.
 */
import { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { dishes as fallbackDishes } from '@/data/dishes'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getCurrentWeekDates } from '@/utils/date'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import dishFallback from '@/assets/dish-fallback.svg'

const MEAL_TYPES = [
  { key: 'breakfast', label: 'Bữa sáng', tag: 'Sáng' },
  { key: 'lunch',     label: 'Bữa trưa',  tag: 'Trưa' },
  { key: 'dinner',    label: 'Bữa tối',   tag: 'Tối' },
]

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']
const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function getTodayIdx() {
  const dow = new Date().getDay()
  return dow === 0 ? 6 : dow - 1
}

function getPreferredSpotlightKey(isToday) {
  if (!isToday) return 'dinner'
  const hour = new Date().getHours()
  if (hour < 10) return 'breakfast'
  if (hour < 15) return 'lunch'
  return 'dinner'
}

function formatIngredientText(ing) {
  if (!ing) return ''
  if (typeof ing === 'string') return ing.trim()
  if (typeof ing === 'object') {
    const name = String(ing.ingredient_name || ing.name || '').trim()
    const qty = ing.quantity ? `${ing.quantity}${ing.unit ? ` ${ing.unit}` : ''}` : ''
    return qty ? `${name} (${qty})` : name
  }
  return String(ing)
}

function getDayIngredients(dayMeals) {
  const seen = new Set()
  const items = []
  MEAL_TYPES.forEach(mt => {
    const dish = dayMeals[mt.key]
    if (!dish || !Array.isArray(dish.ingredients)) return
    dish.ingredients.forEach(raw => {
      const label = formatIngredientText(raw)
      const key = label.toLowerCase()
      if (label && !seen.has(key)) {
        seen.add(key)
        items.push({ label, raw })
      }
    })
  })
  return items
}

function getDayStats(dayMeals) {
  let time = 0
  let cal = 0
  MEAL_TYPES.forEach(mt => {
    const d = dayMeals[mt.key]
    if (d) {
      time += Number(d.time) || 0
      cal += parseInt(d.cal, 10) || 0
    }
  })
  return { time, cal }
}

function matchesMealSlotHint(dish, mealKey) {
  if (!dish) return false
  const name = stripDishEmoji(dish.name || '').toLowerCase()
  if (mealKey === 'breakfast') {
    return (Number(dish.time) || 30) <= 30 || /(bún|phở|cháo|miến|xôi|bánh|trứng)/.test(name)
  }
  if (mealKey === 'dinner') {
    return dish.type === 'canh' || dish.type === 'rau' || /(canh|súp|xào|luộc|gỏi|nộm|rau)/.test(name)
  }
  return dish.type === 'man' || /(kho|rang|nướng|chiên|thịt|cá|sườn)/.test(name)
}

export default function PlanPage({ onShowRecipe, onNavigate }) {
  const toast = useToast()
  const {
    catalogDishes,
    dishCache,
    weekPlan,
    swapWeekMeal,
    setWeekMeal,
    regenerateWeekPlan,
    addBulkIngredients,
    members,
  } = useApp()

  const dates = useMemo(() => getCurrentWeekDates(), [])
  const todayIdx = useMemo(() => getTodayIdx(), [])
  const [activeDay, setActiveDay] = useState(todayIdx)
  const [pickerTarget, setPickerTarget] = useState(null)
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerFilter, setPickerFilter] = useState('slot')

  const dayShowcaseRef = useRef(null)
  const weekScrollRef = useRef(null)

  const activePool = catalogDishes.length > 0 ? catalogDishes : fallbackDishes
  const resolveDish = id => dishCache[id] || activePool.find(d => d.id === id) || activePool[0]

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

  const familyAllergies = useMemo(() => getUniqueAllergies(members), [members])

  // Bản đồ cảnh báo dị ứng theo từng ngày & bữa
  const weekAllergies = useMemo(() => {
    return resolvedPlan.map(dayMeals => {
      const byMeal = {}
      let hasAny = false
      MEAL_TYPES.forEach(mt => {
        const hits = getDishAllergyMatches(dayMeals[mt.key], members)
        byMeal[mt.key] = hits
        if (hits.length > 0) hasAny = true
      })
      return { byMeal, hasAny }
    })
  }, [resolvedPlan, members])

  const currentDayMeals = resolvedPlan[activeDay]
  const currentDayAllergies = weekAllergies[activeDay]
  const todayStats = getDayStats(currentDayMeals)
  const dayIngredients = useMemo(() => getDayIngredients(currentDayMeals), [currentDayMeals])

  const spotlightKey = getPreferredSpotlightKey(activeDay === todayIdx)
  const spotlightMeta = MEAL_TYPES.find(m => m.key === spotlightKey) || MEAL_TYPES[2]
  const spotlightDish = currentDayMeals[spotlightMeta.key] || currentDayMeals.dinner
  const companionMeals = MEAL_TYPES.filter(m => m.key !== spotlightMeta.key)

  const dayAllergySummaries = useMemo(() => {
    const list = []
    MEAL_TYPES.forEach(mt => {
      const hits = currentDayAllergies?.byMeal?.[mt.key] || []
      if (hits.length > 0) {
        const dishName = stripDishEmoji(currentDayMeals[mt.key]?.name || '')
        const details = hits.map(h => `${h.memberName} kiêng ${h.allergy}`).join(', ')
        list.push(`${mt.label} (${dishName}): ${details}`)
      }
    })
    return list
  }, [currentDayAllergies, currentDayMeals])

  function selectDay(idx, scrollToShowcase = false) {
    setActiveDay(idx)
    if (scrollToShowcase && dayShowcaseRef.current) {
      dayShowcaseRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  function scrollWeekOverview(dir) {
    const el = weekScrollRef.current
    if (!el) return
    el.scrollBy({ left: dir * 240, behavior: 'smooth' })
  }

  function handleSwapMeal(dayIdx, mealKey) {
    swapWeekMeal(dayIdx, mealKey)
    toast('Đã đổi sang món khác từ kho công thức')
  }

  function handleRegenerate() {
    regenerateWeekPlan()
    toast('Đã làm mới thực đơn cả tuần cân bằng từ CSDL')
  }

  function pushToShopping(dayIdx) {
    const rawList = getDayIngredients(resolvedPlan[dayIdx]).map(item => item.raw)
    const { addedCount } = addBulkIngredients(rawList)
    toast(
      addedCount > 0
        ? `Đã thêm ${addedCount} nguyên liệu của ${WEEKDAYS[dayIdx]} vào giỏ đi chợ`
        : `Nguyên liệu của ${WEEKDAYS[dayIdx]} đã có sẵn trong giỏ đi chợ.`
    )
  }

  function pushWeekToShopping() {
    const allRaw = resolvedPlan.flatMap(dayMeals => getDayIngredients(dayMeals).map(item => item.raw))
    const { addedCount } = addBulkIngredients(allRaw)
    toast(
      addedCount > 0
        ? `Đã thêm ${addedCount} nguyên liệu của cả tuần vào giỏ đi chợ`
        : 'Toàn bộ nguyên liệu tuần này đã nằm trong giỏ đi chợ.'
    )
  }

  function openPicker(dayIdx, mealKey) {
    setPickerTarget({ dayIdx, mealKey })
    setPickerQuery('')
    setPickerFilter('slot')
  }

  function handlePickDish(dish) {
    if (!pickerTarget || !dish?.id) return
    setWeekMeal(pickerTarget.dayIdx, pickerTarget.mealKey, dish.id)
    const slotLabel = MEAL_TYPES.find(m => m.key === pickerTarget.mealKey)?.label || 'bữa ăn'
    toast(`Đã chọn "${stripDishEmoji(dish.name)}" cho ${slotLabel} ${WEEKDAYS[pickerTarget.dayIdx]}`)
    setPickerTarget(null)
  }

  const pickerCandidates = useMemo(() => {
    if (!pickerTarget) return []
    const q = pickerQuery.trim().toLowerCase()
    return activePool
      .filter(dish => {
        const name = stripDishEmoji(dish.name || '').toLowerCase()
        const desc = String(dish.desc || '').toLowerCase()
        if (q && !name.includes(q) && !desc.includes(q)) return false
        if (pickerFilter === 'slot') return matchesMealSlotHint(dish, pickerTarget.mealKey)
        if (pickerFilter === 'quick') return (Number(dish.time) || 30) <= 30
        if (pickerFilter === 'safe') return getDishAllergyMatches(dish, members).length === 0
        return true
      })
      .slice(0, 30)
  }, [activePool, members, pickerFilter, pickerQuery, pickerTarget])

  const pickerCurrentId = pickerTarget ? resolvedPlan[pickerTarget.dayIdx]?.[pickerTarget.mealKey]?.id : null
  const pickerSlotLabel = pickerTarget
    ? MEAL_TYPES.find(m => m.key === pickerTarget.mealKey)?.label || ''
    : ''

  return (
    <section id="page-plan" className="plan-ed-page">
      {/* SECTION 1: ASYMMETRIC EDITORIAL HERO */}
      <div className="plan-ed-hero">
        <div
          className="plan-ed-hero-media"
          onClick={() => spotlightDish?.id && onShowRecipe(spotlightDish.id)}
          role="button"
          tabIndex={0}
          onKeyDown={e => {
            if ((e.key === 'Enter' || e.key === ' ') && spotlightDish?.id) {
              e.preventDefault()
              onShowRecipe(spotlightDish.id)
            }
          }}
          aria-label={`Xem công thức ${stripDishEmoji(spotlightDish?.name || '')}`}
        >
          <img
            src={sanitizeFoodImageUrl(spotlightDish?.img, spotlightDish?.id)}
            alt={stripDishEmoji(spotlightDish?.name || 'Mâm cơm gia đình')}
            onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
          />
          <div className="plan-ed-hero-caption">
            <span>{WEEKDAYS[activeDay]} · {dates[activeDay]}</span>
            <strong>{stripDishEmoji(spotlightDish?.name || 'Mâm cơm gia đình')}</strong>
          </div>
        </div>

        <div className="plan-ed-hero-copy">
          <div className="plan-ed-eyebrow">
            KẾ HOẠCH BỮA CƠM · TUẦN {dates[0]} – {dates[6]}
          </div>
          <h1 className="plan-ed-title">Mâm cơm trọn vị cho cả tuần bận rộn</h1>
          <p className="plan-ed-desc">
            Sắp xếp 21 bữa ăn cân bằng cho {members.length} thành viên
            {familyAllergies.length > 0
              ? ` — ưu tiên hạn chế trùng món và tránh ${familyAllergies.join(', ')}.`
              : ' — đa dạng món mặn, canh và rau từ kho công thức Việt.'}
          </p>

          <div className="plan-ed-hero-rule" />

          <div className="plan-ed-hero-actions">
            <button type="button" className="plan-ed-btn-primary" onClick={handleRegenerate}>
              <RefreshCw size={15} strokeWidth={2} />
              <span>Tạo thực đơn mới</span>
            </button>
            <button type="button" className="plan-ed-btn-outline" onClick={pushWeekToShopping}>
              Đẩy cả tuần sang Đi chợ
            </button>
          </div>

          {onNavigate && (
            <button
              type="button"
              className="plan-ed-inline-cta"
              onClick={() => onNavigate('shopping')}
            >
              <span>Xem giỏ đi chợ hiện tại</span>
              <ArrowRight size={14} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {/* SECTION 2: DOUBLE-RULE DAY STRIP */}
      <div className="plan-ed-day-bar" role="tablist" aria-label="Chọn ngày trong tuần">
        {WEEKDAYS.map((day, idx) => {
          const isActive = idx === activeDay
          const stats = getDayStats(resolvedPlan[idx])
          const hasAllergy = weekAllergies[idx]?.hasAny
          return (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`plan-ed-day-tab${isActive ? ' is-active' : ''}`}
              onClick={() => selectDay(idx)}
            >
              <span className="plan-ed-day-name">
                {SHORT_DAYS[idx]}
                {idx === todayIdx && <em className="plan-ed-today-tag">Hôm nay</em>}
              </span>
              <span className="plan-ed-day-date">{dates[idx]}</span>
              <span className="plan-ed-day-meta">
                {stats.time} phút
                {hasAllergy && (
                  <span
                    className="plan-ed-day-dot"
                    title="Có món cần lưu ý dị ứng gia đình"
                    aria-label="Cảnh báo dị ứng"
                  />
                )}
              </span>
            </button>
          )
        })}
      </div>

      {/* SECTION 3: ASYMMETRIC DAILY CULINARY SHOWCASE */}
      <div ref={dayShowcaseRef} className="plan-ed-showcase">
        <div className="plan-ed-showcase-head">
          <div>
            <div className="plan-ed-eyebrow">THỰC ĐƠN TRONG NGÀY</div>
            <h2 className="plan-ed-day-heading">
              {WEEKDAYS[activeDay]}, {dates[activeDay]}
            </h2>
            <p className="plan-ed-day-summary">
              3 bữa ăn · {todayStats.time} phút nấu · ~{todayStats.cal} kcal · {members.length} khẩu phần
            </p>
          </div>
          <button
            type="button"
            className="plan-ed-inline-cta"
            onClick={() => pushToShopping(activeDay)}
          >
            <span>+ Đẩy nguyên liệu ngày này sang Đi chợ</span>
          </button>
        </div>

        {dayAllergySummaries.length > 0 && (
          <div className="plan-ed-allergy-note" role="status">
            <AlertTriangle size={16} strokeWidth={2} />
            <div>
              <strong>Lưu ý khẩu vị gia đình:</strong>{' '}
              {dayAllergySummaries.join(' · ')}. Bạn có thể bấm “Đổi nhanh” hoặc “Chọn món” để thay thế.
            </div>
          </div>
        )}

        <div className="plan-ed-meals-grid">
          {/* Cột trái: Bữa trọng tâm */}
          {spotlightDish && (
            <article className="plan-ed-lead-meal">
              <div
                className="plan-ed-lead-media"
                onClick={() => onShowRecipe(spotlightDish.id)}
              >
                <img
                  src={sanitizeFoodImageUrl(spotlightDish.img, spotlightDish.id)}
                  alt={stripDishEmoji(spotlightDish.name)}
                  onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                />
              </div>

              <div className="plan-ed-lead-body">
                <div className="plan-ed-slot-kicker">
                  <span>{spotlightMeta.label.toUpperCase()} · ĐIỂM NHẤN</span>
                  {currentDayAllergies?.byMeal?.[spotlightMeta.key]?.length > 0 && (
                    <span className="plan-ed-warn-inline">
                      <AlertTriangle size={12} /> Có dị ứng
                    </span>
                  )}
                </div>

                <h3 className="plan-ed-meal-title">{stripDishEmoji(spotlightDish.name)}</h3>
                <p className="plan-ed-meal-desc">{spotlightDish.desc}</p>

                <div className="plan-ed-meal-specs">
                  <span>{spotlightDish.category}</span>
                  <span>·</span>
                  <span>{spotlightDish.time} phút</span>
                  <span>·</span>
                  <span>{spotlightDish.cal}</span>
                </div>

                <div className="plan-ed-meal-links">
                  <button
                    type="button"
                    className="plan-ed-link-action"
                    onClick={() => handleSwapMeal(activeDay, spotlightMeta.key)}
                  >
                    <RefreshCw size={13} strokeWidth={2} />
                    <span>Đổi nhanh</span>
                  </button>
                  <button
                    type="button"
                    className="plan-ed-link-action"
                    onClick={() => openPicker(activeDay, spotlightMeta.key)}
                  >
                    <SlidersHorizontal size={13} strokeWidth={2} />
                    <span>Chọn món</span>
                  </button>
                  <button
                    type="button"
                    className="plan-ed-link-primary"
                    onClick={() => onShowRecipe(spotlightDish.id)}
                  >
                    <span>Xem công thức</span>
                    <ArrowRight size={14} strokeWidth={2} />
                  </button>
                </div>
              </div>
            </article>
          )}

          {/* Cột phải: 2 bữa đồng hành */}
          <div className="plan-ed-companions">
            {companionMeals.map(mt => {
              const dish = currentDayMeals[mt.key]
              if (!dish) return null
              const slotAllergy = currentDayAllergies?.byMeal?.[mt.key] || []
              return (
                <article key={mt.key} className="plan-ed-row-meal">
                  <div
                    className="plan-ed-row-thumb"
                    onClick={() => onShowRecipe(dish.id)}
                  >
                    <img
                      src={sanitizeFoodImageUrl(dish.img, dish.id)}
                      alt={stripDishEmoji(dish.name)}
                      onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                    />
                  </div>

                  <div className="plan-ed-row-body">
                    <div className="plan-ed-slot-kicker">
                      <span>{mt.label.toUpperCase()}</span>
                      {slotAllergy.length > 0 && (
                        <span className="plan-ed-warn-inline">
                          <AlertTriangle size={12} /> {slotAllergy[0].allergy}
                        </span>
                      )}
                    </div>

                    <h3 className="plan-ed-row-title">{stripDishEmoji(dish.name)}</h3>
                    <p className="plan-ed-row-desc">{dish.desc}</p>

                    <div className="plan-ed-meal-specs">
                      <span>{dish.category}</span>
                      <span>·</span>
                      <span>{dish.time} phút</span>
                      <span>·</span>
                      <span>{dish.cal}</span>
                    </div>

                    <div className="plan-ed-meal-links">
                      <button
                        type="button"
                        className="plan-ed-link-action"
                        onClick={() => handleSwapMeal(activeDay, mt.key)}
                      >
                        Đổi nhanh
                      </button>
                      <button
                        type="button"
                        className="plan-ed-link-action"
                        onClick={() => openPicker(activeDay, mt.key)}
                      >
                        Chọn món
                      </button>
                      <button
                        type="button"
                        className="plan-ed-link-primary"
                        onClick={() => onShowRecipe(dish.id)}
                      >
                        <span>Công thức</span>
                        <ArrowRight size={13} strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </div>

      {/* SECTION 4: 50/50 SPLIT — NGUYÊN LIỆU NGÀY & KHẨU VỊ GIA ĐÌNH */}
      <div className="plan-ed-prep-split">
        <div className="plan-ed-prep-col">
          <div className="plan-ed-eyebrow">CHUẨN BỊ CHO {WEEKDAYS[activeDay].toUpperCase()}</div>
          <h3 className="plan-ed-split-title">
            Nguyên liệu cần chuẩn bị ({dayIngredients.length} loại)
          </h3>

          {dayIngredients.length > 0 ? (
            <ul className="plan-ed-ing-list">
              {dayIngredients.map((item, i) => (
                <li key={i} className="plan-ed-ing-item">
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="plan-ed-empty-note">Chưa có danh sách nguyên liệu chi tiết cho ngày này.</p>
          )}

          <div className="plan-ed-split-foot">
            <button
              type="button"
              className="plan-ed-btn-primary"
              onClick={() => pushToShopping(activeDay)}
            >
              Đẩy {dayIngredients.length} nguyên liệu sang Đi chợ
            </button>
            {onNavigate && (
              <button
                type="button"
                className="plan-ed-inline-cta"
                onClick={() => onNavigate('shopping')}
              >
                <span>Mở trang Đi chợ</span>
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            )}
          </div>
        </div>

        <div className="plan-ed-family-col">
          <div className="plan-ed-eyebrow">KHẨU VỊ GIA ĐÌNH</div>
          <h3 className="plan-ed-split-title">
            Thiết kế cho {members.length} thành viên
          </h3>
          <p className="plan-ed-family-intro">
            Khi bấm “Tạo thực đơn mới” hoặc “Đổi nhanh”, DailyMeal tự động đối chiếu danh sách thành viên để hạn chế lặp món trong tuần và ưu tiên món an toàn.
          </p>

          <ul className="plan-ed-member-list">
            {members.map(member => (
              <li key={member.id} className="plan-ed-member-row">
                <div className="plan-ed-member-main">
                  <strong>{member.name}</strong>
                  {Array.isArray(member.likes) && member.likes.length > 0 && (
                    <span>Thích: {member.likes.join(', ')}</span>
                  )}
                </div>
                {Array.isArray(member.allergies) && member.allergies.length > 0 ? (
                  <span className="plan-ed-member-warn">
                    Kiêng {member.allergies.join(', ')}
                  </span>
                ) : (
                  <span className="plan-ed-member-safe">Không dị ứng</span>
                )}
              </li>
            ))}
          </ul>

          {onNavigate && (
            <div className="plan-ed-split-foot">
              <button
                type="button"
                className="plan-ed-inline-cta"
                onClick={() => onNavigate('family')}
              >
                <span>Điều chỉnh hồ sơ gia đình</span>
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* SECTION 5: EDITORIAL WEEKLY FOLIO */}
      <div className="plan-ed-folio">
        <div className="plan-ed-folio-head">
          <div>
            <div className="plan-ed-eyebrow">TỔNG QUAN TUẦN NÀY</div>
            <h2 className="plan-ed-folio-title">Lịch ăn trọn tuần ({dates[0]} – {dates[6]})</h2>
          </div>

          <div className="overview-controls" aria-label="Cuộn lịch tuần">
            <button
              type="button"
              className="overview-nav-btn"
              onClick={() => scrollWeekOverview(-1)}
              aria-label="Xem ngày trước"
            >
              <ChevronLeft size={17} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="overview-nav-btn"
              onClick={() => scrollWeekOverview(1)}
              aria-label="Xem ngày sau"
            >
              <ChevronRight size={17} strokeWidth={2} />
            </button>
          </div>
        </div>

        <div className="plan-ed-folio-grid" ref={weekScrollRef}>
          {resolvedPlan.map((dayMeals, idx) => {
            const stats = getDayStats(dayMeals)
            const isActive = idx === activeDay
            const leadPhotoDish = dayMeals.dinner || dayMeals.lunch
            return (
              <button
                key={idx}
                type="button"
                className={`plan-ed-folio-col${isActive ? ' is-active' : ''}`}
                onClick={() => selectDay(idx, true)}
              >
                <div className="plan-ed-folio-col-head">
                  <div>
                    <span className="plan-ed-folio-short">{SHORT_DAYS[idx]}</span>
                    <span className="plan-ed-folio-date">{dates[idx]}</span>
                  </div>
                  <img
                    src={sanitizeFoodImageUrl(leadPhotoDish?.img, leadPhotoDish?.id)}
                    alt=""
                    className="plan-ed-folio-thumb"
                    onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                  />
                </div>

                <div className="plan-ed-folio-meals">
                  {MEAL_TYPES.map(mt => {
                    const dishName = stripDishEmoji(dayMeals[mt.key]?.name || '—')
                    return (
                      <div key={mt.key} className="plan-ed-folio-meal" title={dishName}>
                        <span className="plan-ed-folio-slot">{mt.tag}</span>
                        <span className="plan-ed-folio-name">{dishName}</span>
                      </div>
                    )
                  })}
                </div>

                <div className="plan-ed-folio-foot">
                  <span>{stats.time} phút</span>
                  <span>{stats.cal} kcal</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* MODAL CHỌN MÓN CHỦ ĐỘNG */}
      {pickerTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Chọn món cho ${pickerSlotLabel}`}
          onClick={() => setPickerTarget(null)}
        >
          <div className="modal plan-picker-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3>Chọn món cho {pickerSlotLabel}</h3>
                <p>
                  {WEEKDAYS[pickerTarget.dayIdx]}, {dates[pickerTarget.dayIdx]} · Dữ liệu trực tiếp từ kho công thức
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Đóng"
                onClick={() => setPickerTarget(null)}
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>

            <div className="plan-picker-toolbar">
              <div className="plan-picker-search">
                <Search size={16} strokeWidth={2} />
                <input
                  type="text"
                  autoFocus
                  value={pickerQuery}
                  onChange={e => setPickerQuery(e.target.value)}
                  placeholder="Tìm theo tên món hoặc nguyên liệu..."
                />
                {pickerQuery && (
                  <button
                    type="button"
                    className="plan-ed-clear-input"
                    aria-label="Xóa từ khóa"
                    onClick={() => setPickerQuery('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="plan-picker-tabs">
                {[
                  { id: 'slot', label: `Gợi ý ${pickerSlotLabel}` },
                  { id: 'all', label: 'Tất cả món' },
                  { id: 'quick', label: 'Nhanh ≤ 30p' },
                  { id: 'safe', label: 'An toàn dị ứng' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    className={pickerFilter === tab.id ? 'active' : ''}
                    onClick={() => setPickerFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="plan-picker-list">
              {pickerCandidates.length > 0 ? (
                pickerCandidates.map(dish => {
                  const isCurrent = dish.id === pickerCurrentId
                  const allergyHits = getDishAllergyMatches(dish, members)
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      className={`plan-picker-item${isCurrent ? ' is-selected' : ''}`}
                      onClick={() => handlePickDish(dish)}
                    >
                      <img
                        src={sanitizeFoodImageUrl(dish.img, dish.id)}
                        alt={stripDishEmoji(dish.name)}
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = dishFallback }}
                      />
                      <div className="plan-picker-info">
                        <strong>{stripDishEmoji(dish.name)}</strong>
                        <small>
                          {dish.category} · {dish.time} phút · {dish.cal}
                        </small>
                        {allergyHits.length > 0 ? (
                          <span className="picker-warn-tag">
                            Lưu ý: {allergyHits.map(h => `${h.memberName} kiêng ${h.allergy}`).join(', ')}
                          </span>
                        ) : (
                          <span className="picker-safe-tag">Phù hợp gia đình</span>
                        )}
                      </div>
                      {isCurrent && <Check size={17} strokeWidth={2.3} className="plan-ed-picked-ico" />}
                    </button>
                  )
                })
              ) : (
                <p className="plan-ed-empty-note">
                  Không tìm thấy món phù hợp. Thử chuyển sang tab “Tất cả món”.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
