/**
 * @file pages/HomePage.jsx
 * @description Trang chủ DailyMeal (Bản tinh giản 4 khu vực: Header · Hero gốc · Bữa cơm hôm nay · Khám phá & Tiện ích bếp).
 * Giữ nguyên 100% Hero Banner ban đầu; tối giản metadata/badge/card thừa để ưu tiên ảnh món ăn,
 * khoảng trắng rộng, typography Lora & Be Vietnam Pro và nhịp điệu Editorial của Eldorado Stone.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Heart,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react'
import heroMealPhoto from '@/assets/landing-hero-meal.jpg'
import kitchenFreshPhoto from '@/assets/landing-kitchen-fresh.jpg'
import cookingPrepPhoto from '@/assets/audience-homemaker.jpg'
import { dishes as fallbackDishes } from '@/data/dishes'
import { getCurrentWeekDates } from '@/utils/date'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import { useHeroParallax, useRotatingPlaceholder } from '@/utils/useHeroMotion'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import BrandLogo from '@/components/common/BrandLogo'
import NutritionIncompleteModal from '@/components/family/NutritionIncompleteModal'

const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const FULL_DAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']

const TASTE_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'savory', label: 'Món mặn' },
  { id: 'soup', label: 'Món canh' },
  { id: 'veggie', label: 'Món xào & Rau' },
  { id: 'fry_grill', label: 'Chiên & Nướng' },
  { id: 'quick', label: 'Nấu nhanh 30p' },
]

const HERO_SEARCH_HINTS = [
  'Thịt kho tàu đậm đà...',
  'Canh chua cá lóc thanh mát...',
  'Món ngon từ ức gà...',
  'Rau muống xào tỏi giòn xanh...',
]

function dishPrefix(dish) {
  return stripDishEmoji(dish?.name || '')
    .toLowerCase()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ')
}

function matchesTasteTab(dish, tabId) {
  if (!dish || tabId === 'all') return true
  const name = stripDishEmoji(dish.name || '').toLowerCase()
  const cat = String(dish.category || '').toLowerCase()
  const methodId = Number(dish.cooking_method_id)
  const text = `${name} ${cat}`

  if (tabId === 'savory') {
    return (
      dish.type === 'man' ||
      dish.dishTypeName === 'main' ||
      methodId === 1 ||
      methodId === 6 ||
      /(\bkho\b|\brim\b|\bom\b|\bhầm\b|tiềm|món mặn)/.test(text)
    )
  }
  if (tabId === 'soup') {
    return (
      dish.type === 'canh' ||
      dish.dishTypeName === 'soup' ||
      methodId === 2 ||
      /(canh|súp|cháo|lẩu)/.test(text)
    )
  }
  if (tabId === 'veggie') {
    return (
      dish.type === 'rau' ||
      dish.dishTypeName === 'side' ||
      methodId === 3 ||
      methodId === 4 ||
      methodId === 8 ||
      /(\bxào\b|rau|luộc|hấp|nộm|gỏi|salad)/.test(text)
    )
  }
  if (tabId === 'fry_grill') {
    return (
      methodId === 5 ||
      methodId === 7 ||
      /(chiên|rán|nướng|áp chảo|quay|giòn)/.test(text)
    )
  }
  if (tabId === 'quick') {
    return Number(dish.time) > 0 && Number(dish.time) <= 30
  }
  return true
}

function pickDistinctGallery(pool, excludeIds, count = 3) {
  if (!Array.isArray(pool) || pool.length === 0) return []
  const picked = []
  const seenIds = new Set(excludeIds)
  const seenPrefixes = new Set()

  for (const d of pool) {
    if (picked.length >= count) break
    const p = dishPrefix(d)
    if (!seenIds.has(d.id) && !seenPrefixes.has(p)) {
      picked.push(d)
      seenIds.add(d.id)
      seenPrefixes.add(p)
    }
  }
  if (picked.length < count) {
    for (const d of pool) {
      if (picked.length >= count) break
      if (!picked.some(x => x.id === d.id)) picked.push(d)
    }
  }
  return picked
}

function getTimeContext() {
  const now = new Date()
  const dow = now.getDay()
  const todayIdx = dow === 0 ? 6 : dow - 1
  const h = now.getHours()
  let slotKey = 'dinner'
  let slotLabel = 'Bữa tối'
  if (h < 10) {
    slotKey = 'breakfast'
    slotLabel = 'Bữa sáng'
  } else if (h < 15) {
    slotKey = 'lunch'
    slotLabel = 'Bữa trưa'
  }
  return { todayIdx, slotKey, slotLabel }
}

/** Reveal nhẹ nhàng khi cuộn trang, hỗ trợ prefers-reduced-motion */
function useSectionReveal() {
  const containerRef = useRef(null)

  useEffect(() => {
    const root = containerRef.current
    if (!root) return undefined

    const targets = Array.from(root.querySelectorAll('[data-reveal]'))
    if (targets.length === 0) return undefined

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      targets.forEach(el => el.classList.add('is-visible'))
      return undefined
    }

    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    )

    targets.forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return containerRef
}

export default function HomePage({ onNavigate, onShowRecipe }) {
  const toast = useToast()
  const pageRef = useSectionReveal()
  const {
    catalogDishes,
    dishCache,
    ingredients,
    checked,
    members,
    incompleteMembers,
    setFocusedMemberId,
    weekPlan,
    swapWeekMeal,
    saved,
    toggleSave,
  } = useApp()

  const dates = useMemo(() => getCurrentWeekDates(), [])
  const [{ todayIdx, slotKey: upcomingKey, slotLabel: upcomingLabel }] = useState(getTimeContext)
  const [activeDay, setActiveDay] = useState(todayIdx)
  const [heroQuery, setHeroQuery] = useState('')
  const [activeTab, setActiveTab] = useState('all')
  const [pendingSwapSlot, setPendingSwapSlot] = useState(null)
  const [warnModalOpen, setWarnModalOpen] = useState(false)
  const heroPlaceholder = useRotatingPlaceholder(HERO_SEARCH_HINTS, 3500)
  const { parallaxStyle, handleMouseMove, handleMouseLeave } = useHeroParallax()

  const activeCatalog = catalogDishes.length > 0 ? catalogDishes : fallbackDishes
  const findDish = id => dishCache[id] || activeCatalog.find(d => d.id === id) || activeCatalog[0]

  const safeWeekPlan = useMemo(() => (Array.isArray(weekPlan) ? weekPlan : []), [weekPlan])
  const selectedDayPlan = safeWeekPlan[activeDay] || safeWeekPlan[0] || {
    breakfast: activeCatalog[0]?.id,
    lunch: activeCatalog[1]?.id || activeCatalog[0]?.id,
    dinner: activeCatalog[2]?.id || activeCatalog[0]?.id,
  }

  // KHU VỰC 3: Đúng 3 bữa thật của ngày đang chọn từ `weekPlan`
  const todayTable = useMemo(() => {
    const breakfastDish = findDish(selectedDayPlan?.breakfast)
    const lunchDish = findDish(selectedDayPlan?.lunch)
    const dinnerDish = findDish(selectedDayPlan?.dinner)
    const isViewingToday = activeDay === todayIdx

    const slotMap = {
      breakfast: { role: 'Bữa sáng', dish: breakfastDish },
      lunch: { role: 'Bữa trưa', dish: lunchDish },
      dinner: { role: 'Bữa tối', dish: dinnerDish },
    }
    const leadSlot = slotMap[upcomingKey] || slotMap.dinner
    const mainSlot = {
      slotKey: upcomingKey,
      role: isViewingToday ? `${leadSlot.role} hôm nay` : leadSlot.role,
      dish: leadSlot.dish,
    }

    const sides = ['breakfast', 'lunch', 'dinner']
      .filter(key => key !== upcomingKey && slotMap[key]?.dish)
      .map(key => ({
        slotKey: key,
        role: slotMap[key].role,
        dish: slotMap[key].dish,
      }))

    const usedIds = new Set(
      [mainSlot.dish?.id, ...sides.map(s => s.dish?.id)].filter(Boolean)
    )

    const allergyHits = []
    ;[breakfastDish, lunchDish, dinnerDish].forEach(d => {
      getDishAllergyMatches(d, members).forEach(hit => {
        if (!allergyHits.some(x => x.allergy === hit.allergy && x.memberName === hit.memberName)) {
          allergyHits.push(hit)
        }
      })
    })

    return {
      mainSlot,
      sides,
      usedIds,
      allergyHits,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDayPlan, activeCatalog, dishCache, upcomingKey, activeDay, todayIdx, members])

  // Đếm số lượng món thực tế theo từng danh mục & ẩn tab trống (trừ "Tất cả")
  const visibleTasteTabs = useMemo(() => {
    return TASTE_TABS.map(tab => ({
      ...tab,
      count:
        tab.id === 'all'
          ? activeCatalog.length
          : activeCatalog.filter(d => matchesTasteTab(d, tab.id)).length,
    })).filter(tab => tab.id === 'all' || tab.count > 0)
  }, [activeCatalog])

  const effectiveTab = visibleTasteTabs.some(t => t.id === activeTab) ? activeTab : 'all'

  // KHU VỰC 4A: 3 món khám phá bất đối xứng (50% / 25% / 25%) không trùng Khu vực 3
  const tasteDishes = useMemo(() => {
    const filtered = activeCatalog.filter(d => matchesTasteTab(d, effectiveTab))
    return pickDistinctGallery(filtered, todayTable.usedIds, 3)
  }, [activeCatalog, effectiveTab, todayTable.usedIds])

  // Dữ liệu thật cho section "Mọi thứ cho căn bếp của bạn"
  const totalShopCount = ingredients.length
  const doneShopCount = checked.size
  const pendingShopCount = Math.max(0, totalShopCount - doneShopCount)
  const todayRealPlan = safeWeekPlan[todayIdx] || selectedDayPlan
  const upcomingDish = findDish(todayRealPlan?.[upcomingKey])

  const allergyList = useMemo(() => getUniqueAllergies(members), [members])

  function performQuickSwap(slotKey) {
    swapWeekMeal(activeDay, slotKey)
    toast('Đã đổi sang món khác từ kho công thức')
  }

  function handleQuickSwap(e, slotKey) {
    e.stopPropagation()
    if (incompleteMembers.length > 0) {
      setPendingSwapSlot(slotKey)
      setWarnModalOpen(true)
      return
    }
    performQuickSwap(slotKey)
  }

  function handleSelectIncompleteMember(member) {
    setWarnModalOpen(false)
    setPendingSwapSlot(null)
    if (member?.id != null) setFocusedMemberId(member.id)
    onNavigate('family')
  }

  function handleContinueSwapAnyway() {
    const slot = pendingSwapSlot
    setWarnModalOpen(false)
    setPendingSwapSlot(null)
    if (slot) performQuickSwap(slot)
  }

  function handleHeroSearch(e) {
    e.preventDefault()
    onNavigate('recipes', heroQuery)
  }

  function handleSaveDish(e, dish) {
    e.stopPropagation()
    const cleanName = stripDishEmoji(dish.name)
    const wasSaved = saved.has(dish.id)
    toggleSave(dish.id, dish)
    toast(wasSaved ? 'Đã bỏ khỏi món đã lưu' : `Đã lưu "${cleanName}" vào món yêu thích`)
  }

  function openRecipeKey(e, dishId) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onShowRecipe(dishId)
    }
  }

  return (
    <section id="page-home" ref={pageRef} className="ed-home">
      {/* ── KHU VỰC 2: HERO BANNER BAN ĐẦU (Ken Burns + Parallax + Stagger + Spotlight) ── */}
      <section
        className="hero"
        aria-label="Banner chào mừng"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="dm-hero-parallax" style={parallaxStyle} aria-hidden="true">
          <img
            src={heroMealPhoto}
            alt=""
            className="dm-hero-kenburns"
            loading="eager"
          />
        </div>
        <div className="hero-scrim" aria-hidden="true" />

        <div className="hero-content">
          <div className="eyebrow dm-stagger-1">TỪ BẾP NHÀ ĐẾN TRÁI TIM</div>
          <h2 className="dm-stagger-2">
            Hôm nay<br />nhà mình ăn gì?
          </h2>
          <p className="dm-stagger-3">
            Khám phá hàng nghìn công thức ngon, dễ nấu và lên thực đơn phù hợp cho gia đình bạn.
          </p>
          <form className="search dm-stagger-4" id="heroSearch" onSubmit={handleHeroSearch}>
            <input
              id="heroQuery"
              value={heroQuery}
              onChange={e => setHeroQuery(e.target.value)}
              placeholder={heroPlaceholder}
              aria-label="Tìm món ăn"
            />
            <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Search size={15} strokeWidth={2.2} aria-hidden="true" />
              Tìm món
            </button>
          </form>
        </div>

        {todayTable?.mainSlot?.dish && (
          <button
            type="button"
            className="dm-hero-spotlight"
            onClick={() => onShowRecipe(todayTable.mainSlot.dish.id)}
            title="Xem công thức món nổi bật hôm nay"
          >
            <span className="dm-hero-spotlight-ico" aria-hidden="true">
              <Flame size={15} strokeWidth={2.1} />
            </span>
            <span className="dm-hero-spotlight-copy">
              <span className="dm-hero-spotlight-label">
                Gợi ý hôm nay · {todayTable.mainSlot.dish.time || 25} phút
              </span>
              <strong className="dm-hero-spotlight-title">
                {stripDishEmoji(todayTable.mainSlot.dish.name)}
              </strong>
            </span>
          </button>
        )}
      </section>

      {/* ── KHU VỰC 3: BỮA CƠM HÔM NAY (Tinh giản — ưu tiên ảnh lớn & tên món) ── */}
      <section className="ed-section ed-reveal" data-reveal aria-labelledby="ed-table-heading">
        <div className="ed-sec-header">
          <div>
            <span className="ed-eyebrow">01 · Bữa cơm {FULL_DAYS[activeDay].toLowerCase()} ({dates[activeDay]})</span>
            <h3 id="ed-table-heading" className="ed-h3">
              Một bữa cơm ngon bắt đầu từ những lựa chọn giản dị.
            </h3>
          </div>
          <div className="ed-table-controls">
            <div className="ed-day-pills" role="tablist" aria-label="Chọn ngày xem mâm cơm">
              {SHORT_DAYS.map((label, i) => (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={activeDay === i}
                  title={`${FULL_DAYS[i]} (${dates[i]})`}
                  className={`ed-day-pill${activeDay === i ? ' is-active' : ''}`}
                  onClick={() => setActiveDay(i)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="ed-text-cta ed-text-cta--rule" onClick={() => onNavigate('plan')}>
              Chỉnh sửa thực đơn <ArrowRight size={14} strokeWidth={2} />
            </button>
          </div>
        </div>

        <div className="ed-table-mosaic">
          {todayTable.mainSlot.dish && (() => {
            const mainDish = todayTable.mainSlot.dish
            const cleanName = stripDishEmoji(mainDish.name)
            const isSaved = saved.has(mainDish.id)
            return (
              <article
                className="ed-table-lead"
                role="button"
                tabIndex={0}
                aria-label={`Mở công thức ${cleanName}`}
                onClick={() => onShowRecipe(mainDish.id)}
                onKeyDown={e => openRecipeKey(e, mainDish.id)}
              >
                <img
                  src={sanitizeFoodImageUrl(mainDish.img, mainDish.id)}
                  alt={cleanName}
                  onError={e => {
                    e.currentTarget.onerror = null
                    e.currentTarget.src = sanitizeFoodImageUrl('', mainDish.id)
                  }}
                />
                <div className="ed-table-scrim" aria-hidden="true" />
                <div className="ed-table-lead-top">
                  <span className="ed-photo-tag">{todayTable.mainSlot.role}</span>
                  <div className="ed-lead-top-actions">
                    <button
                      type="button"
                      className="ed-sq-swap"
                      onClick={e => handleQuickSwap(e, todayTable.mainSlot.slotKey)}
                      aria-label={`Đổi món ${todayTable.mainSlot.role}`}
                      title="Đổi nhanh món khác"
                    >
                      <RefreshCw size={14} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      className={`ed-sq-heart${isSaved ? ' is-saved' : ''}`}
                      onClick={e => handleSaveDish(e, mainDish)}
                      aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món'}
                    >
                      <Heart size={15} strokeWidth={2} fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
                <div className="ed-table-lead-copy">
                  <h4>{cleanName}</h4>
                  <span className="ed-meta-single">
                    <Clock size={13} strokeWidth={2} aria-hidden="true" />
                    {mainDish.category} · {mainDish.time} phút · {mainDish.cal}
                  </span>
                </div>
              </article>
            )
          })()}

          <div className="ed-table-side">
            <div className="ed-table-list">
              {todayTable.sides.map(item => {
                const cleanName = stripDishEmoji(item.dish.name)
                return (
                  <article key={item.slotKey} className="ed-table-item">
                    <button
                      type="button"
                      className="ed-table-item-trigger"
                      aria-label={`${item.role}: ${cleanName}`}
                      onClick={() => onShowRecipe(item.dish.id)}
                    >
                      <div className="ed-table-thumb">
                        <img
                          src={sanitizeFoodImageUrl(item.dish.img, item.dish.id)}
                          alt={cleanName}
                          loading="lazy"
                          onError={e => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = sanitizeFoodImageUrl('', item.dish.id)
                          }}
                        />
                      </div>
                      <div className="ed-table-item-copy">
                        <span className="ed-item-role">{item.role}</span>
                        <h5>{cleanName}</h5>
                        <span className="ed-item-meta">
                          {item.dish.category} · {item.dish.time} phút · {item.dish.cal}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="ed-item-swap"
                      aria-label={`Đổi món ${item.role}`}
                      title="Đổi sang món khác"
                      onClick={e => handleQuickSwap(e, item.slotKey)}
                    >
                      Đổi món
                    </button>
                  </article>
                )
              })}
            </div>

            <div className="ed-table-foot">
              <div className="ed-table-foot-inline">
                <Users size={13} strokeWidth={2} aria-hidden="true" />
                <span>{members.length} thành viên</span>
                {incompleteMembers.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      className="ed-nutrition-warn-btn"
                      onClick={() => {
                        setPendingSwapSlot(null)
                        setWarnModalOpen(true)
                      }}
                    >
                      <AlertTriangle size={12} strokeWidth={2.2} aria-hidden="true" />
                      <span>
                        Chưa đủ thông tin dinh dưỡng ({incompleteMembers.length}) — Cập nhật ngay
                      </span>
                    </button>
                  </>
                )}
                {todayTable.allergyHits.length > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="ed-allergy-note">
                      <AlertTriangle size={12} strokeWidth={2} aria-hidden="true" />
                      Ngày này có món chạm dị ứng ({todayTable.allergyHits[0].allergy})
                    </span>
                  </>
                ) : allergyList.length > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="ed-allergy-note">
                      <AlertTriangle size={12} strokeWidth={2} aria-hidden="true" />
                      Kiêng: {allergyList.join(', ')}
                    </span>
                  </>
                ) : null}
              </div>
              <button type="button" className="ed-inline-link" onClick={() => onNavigate('family')}>
                Khẩu vị gia đình →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── KHU VỰC 4: KHÁM PHÁ HƯƠNG VỊ & TIỆN ÍCH NHÀ BẾP ── */}
      <section className="ed-section ed-section--tonal ed-reveal" data-reveal aria-labelledby="ed-taste-heading">
        {/* Phần A: 3 món khám phá bất đối xứng (50% / 25% / 25%) sạch gọn */}
        <div className="ed-sec-header ed-sec-header--rule">
          <div>
            <span className="ed-eyebrow">02 · Hương vị chọn lọc</span>
            <h3 id="ed-taste-heading" className="ed-h3">Khám phá những hương vị mới.</h3>
          </div>
          <button type="button" className="ed-text-cta" onClick={() => onNavigate('recipes')}>
            Xem kho món <ArrowRight size={14} strokeWidth={2} />
          </button>
        </div>

        <div className="ed-taste-tabs" role="tablist" aria-label="Lọc nhanh theo danh mục món ăn">
          {visibleTasteTabs.map(tab => {
            const isSelected = effectiveTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`ed-taste-tab${isSelected ? ' is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {tasteDishes.length > 0 ? (
          <div className="ed-taste-showcase">
            {tasteDishes.map((dish, idx) => {
              const cleanName = stripDishEmoji(dish.name)
              const isSaved = saved.has(dish.id)
              const isLead = idx === 0
              return (
                <article
                  key={dish.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Xem công thức ${cleanName}`}
                  className={`ed-showcase-item${isLead ? ' is-lead' : ''}`}
                  onClick={() => onShowRecipe(dish.id)}
                  onKeyDown={e => openRecipeKey(e, dish.id)}
                >
                  <div className="ed-showcase-media">
                    <img
                      src={sanitizeFoodImageUrl(dish.img, dish.id)}
                      alt={cleanName}
                      loading="lazy"
                      onError={e => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src = sanitizeFoodImageUrl('', dish.id)
                      }}
                    />
                    <button
                      type="button"
                      className={`ed-sq-heart${isSaved ? ' is-saved' : ''}`}
                      onClick={e => handleSaveDish(e, dish)}
                      aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món'}
                    >
                      <Heart size={14} strokeWidth={2} fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="ed-showcase-copy">
                    <h4>{cleanName}</h4>
                    {isLead && dish.desc && (
                      <p className="ed-showcase-desc">{dish.desc}</p>
                    )}
                    <span className="ed-item-meta">
                      <Clock size={12} strokeWidth={2} aria-hidden="true" />
                      {dish.category} · {dish.time} phút
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="ed-taste-empty">
            <p>Chưa có món phù hợp với bộ lọc này trong nhóm gợi ý nhanh.</p>
            <button type="button" className="ed-text-cta ed-text-cta--rule" onClick={() => onNavigate('recipes')}>
              Xem toàn bộ kho món <ArrowRight size={14} strokeWidth={2} />
            </button>
          </div>
        )}
      </section>

      {/* ── SECTION CUỐI: MỌI THỨ CHO CĂN BẾP CỦA BẠN (2 khối ảnh lớn cân đối) ── */}
      <section className="ed-section ed-kitchen-showcase ed-reveal" data-reveal aria-labelledby="ed-kitchen-heading">
        <div className="ed-sec-header ed-sec-header--rule">
          <div>
            <span className="ed-eyebrow">03 · Tiện ích nhà bếp</span>
            <h3 id="ed-kitchen-heading" className="ed-h3">Mọi thứ cho căn bếp của bạn.</h3>
          </div>
        </div>

        <div className="ed-kitchen-duo">
          {/* Nội dung 1: Đi chợ & Quản lý tủ lạnh */}
          <article
            className="ed-feature-block"
            role="button"
            tabIndex={0}
            aria-label="Đi chợ và quản lý tủ lạnh"
            onClick={() => onNavigate('shopping')}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onNavigate('shopping')
              }
            }}
          >
            <div className="ed-feature-media">
              <img
                src={kitchenFreshPhoto}
                alt="Nguyên liệu tươi và không gian chuẩn bị trong bếp"
                loading="lazy"
              />
            </div>
            <div className="ed-feature-copy">
              <span className="ed-feature-status">
                {pendingShopCount > 0
                  ? `Còn ${pendingShopCount} nguyên liệu cần mua`
                  : `Đã chuẩn bị đủ ${totalShopCount} nguyên liệu`}
              </span>
              <h4>Đi chợ &amp; Quản lý tủ lạnh</h4>
              <p>Tổng hợp thực phẩm cần mua gọn gàng và tận dụng nguyên liệu sẵn có trong căn bếp.</p>
              <span className="ed-feature-cta">
                Quản lý nguyên liệu <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
              </span>
            </div>
          </article>

          {/* Nội dung 2: Trợ lý vào bếp */}
          <article
            className="ed-feature-block"
            role="button"
            tabIndex={0}
            aria-label="Trợ lý vào bếp"
            onClick={() => onNavigate('cook')}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onNavigate('cook')
              }
            }}
          >
            <div className="ed-feature-media">
              <img
                src={cookingPrepPhoto}
                alt="Chuẩn bị và chế biến món ăn trong gian bếp gia đình"
                loading="lazy"
              />
            </div>
            <div className="ed-feature-copy">
              <span className="ed-feature-status">
                {upcomingLabel}: {stripDishEmoji(upcomingDish?.name || 'Bữa ăn gia đình')}
              </span>
              <h4>Trợ lý vào bếp</h4>
              <p>Hướng dẫn từng bước rõ ràng, định lượng chuẩn xác và đồng hành suốt quá trình nấu.</p>
              <span className="ed-feature-cta">
                Bắt đầu nấu ăn <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
              </span>
            </div>
          </article>
        </div>
      </section>

      {/* ── FOOTER TỐI GIẢN ĐỒNG BỘ ── */}
      <footer className="footer ed-footer">
        <div className="footer-brand-col">
          <BrandLogo size="preview" />
          <div className="footer-sub">Bữa cơm ngon, sum vầy mỗi tối · Không gian ẩm thực gia đình Việt.</div>
        </div>
        <div className="footer-links-row">
          <button type="button" className="link-btn" onClick={() => onNavigate('recipes')}>Khám phá món</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link-btn" onClick={() => onNavigate('plan')}>Thực đơn</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link-btn" onClick={() => onNavigate('shopping')}>Đi chợ</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link-btn" onClick={() => onNavigate('family')}>Gia đình</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link-btn" onClick={() => onNavigate('guide')}>Hướng dẫn</button>
        </div>
      </footer>

      {/* Modal nhắc cập nhật hồ sơ cũ thiếu năm sinh / giới tính (Issue #56) */}
      {warnModalOpen && incompleteMembers.length > 0 && (
        <NutritionIncompleteModal
          incompleteMembers={incompleteMembers}
          onClose={() => {
            setWarnModalOpen(false)
            setPendingSwapSlot(null)
          }}
          onSelectMember={handleSelectIncompleteMember}
          onContinueAnyway={pendingSwapSlot ? handleContinueSwapAnyway : undefined}
        />
      )}
    </section>
  )
}
