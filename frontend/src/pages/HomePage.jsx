/**
 * @file pages/HomePage.jsx
 * @description Trang chủ DailyMeal (Bản tinh giản 4 khu vực: Header · Hero gốc · Bữa cơm hôm nay · Khám phá & Tiện ích bếp).
 * Giữ nguyên 100% Hero Banner ban đầu; tối giản metadata/badge/card thừa để ưu tiên ảnh món ăn,
 * khoảng trắng rộng, typography Lora & Be Vietnam Pro và nhịp điệu Editorial của Eldorado Stone.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Clock,
  Flame,
  Heart,
  Plus,
} from 'lucide-react'
import heroMealPhoto from '@/assets/landing-hero-meal.jpg'
import homeShoppingFridgePhoto from '@/assets/home-shopping-fridge.jpg'
import homeCookAssistantPhoto from '@/assets/home-cook-assistant.jpg'
import { dishes as fallbackDishes } from '@/data/dishes'
import { getCurrentWeekDates } from '@/utils/date'
import { normalizeMealSlot } from '@/utils/mealPlan'
import { useHeroParallax } from '@/utils/useHeroMotion'
import { dishTypesApi, recipesApi, DISH_TYPE_VI_LABELS } from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import BrandLogo from '@/components/common/BrandLogo'
import MealSlotLogo from '@/components/common/MealSlotLogo'
import EmptyMealStateCard from '@/components/plan/EmptyMealStateCard'
import RecipeQuickViewModal from '@/components/recipe/RecipeQuickViewModal'

const FULL_DAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']

/** 3 tab bữa ăn hôm nay trên Trang chủ (bố cục chuyển tab tách biệt hoàn toàn so với trang Lên thực đơn). */
const HOME_MEAL_TABS = [
  { key: 'breakfast', label: 'Bữa sáng', tone: 'breakfast' },
  { key: 'lunch', label: 'Bữa trưa', tone: 'lunch' },
  { key: 'dinner', label: 'Bữa tối', tone: 'dinner' },
]

/** Dự phòng đúng 6 loại món ăn thực tế trong bảng `dish_type` của PostgreSQL. */
const DEFAULT_DISH_TYPES = [
  { dish_type_id: 1, dish_type_name: 'main', label: DISH_TYPE_VI_LABELS.main },
  { dish_type_id: 2, dish_type_name: 'soup', label: DISH_TYPE_VI_LABELS.soup },
  { dish_type_id: 3, dish_type_name: 'side', label: DISH_TYPE_VI_LABELS.side },
  { dish_type_id: 4, dish_type_name: 'staple', label: DISH_TYPE_VI_LABELS.staple },
  { dish_type_id: 5, dish_type_name: 'appetizer_condiment', label: DISH_TYPE_VI_LABELS.appetizer_condiment },
  { dish_type_id: 6, dish_type_name: 'dessert', label: DISH_TYPE_VI_LABELS.dessert },
]

/**
 * Ưu tiên các công thức có ảnh thật (không phải ảnh fallback) lên đầu danh sách
 * trước khi chọn bộ món hiển thị ở khu vực Hương vị chọn lọc.
 *
 * @param {Array<object>} items - Danh sách công thức nhận từ API.
 * @returns {Array<object>}
 */
function prioritizeRecipesWithImage(items) {
  if (!Array.isArray(items) || items.length === 0) return []
  const withImage = []
  const withoutImage = []
  items.forEach(dish => {
    if (!dish?.id) return
    if (dish.img && !String(dish.img).includes('dish-fallback')) {
      withImage.push(dish)
    } else {
      withoutImage.push(dish)
    }
  })
  return [...withImage, ...withoutImage]
}

function dishPrefix(dish) {
  return stripDishEmoji(dish?.name || '')
    .toLowerCase()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ')
}

function pickDistinctGallery(pool, excludeIds, count = 4) {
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
    registerDishInCache,
    weekPlan,
    saved,
    toggleSave,
  } = useApp()

  const dates = useMemo(() => getCurrentWeekDates(), [])
  const [{ todayIdx, slotKey: upcomingKey }] = useState(getTimeContext)
  const [selectedMealTab, setSelectedMealTab] = useState(null)

  // Khu vực 03 · Hương vị chọn lọc: đồng bộ trực tiếp bảng `dish_type` & `/api/v1/recipes` (mỗi mục tuyển chọn món ảnh đẹp nhất)
  const [dishTypes, setDishTypes] = useState(DEFAULT_DISH_TYPES)
  const [selectedDishTypeId, setSelectedDishTypeId] = useState('all')
  const [exploreByType, setExploreByType] = useState({})
  const [loadingExplore, setLoadingExplore] = useState(false)
  const [quickViewDish, setQuickViewDish] = useState(null)

  const { parallaxRef, handleMouseMove, handleMouseLeave } = useHeroParallax()

  const activeCatalog = catalogDishes.length > 0 ? catalogDishes : fallbackDishes
  const findDishStrict = id => {
    if (!id) return null
    return dishCache[id] || activeCatalog.find(d => d.id === id) || null
  }

  // Nạp danh mục Loại món ăn thật từ PostgreSQL (`GET /api/v1/dish-types`)
  useEffect(() => {
    let active = true
    dishTypesApi
      .list()
      .then(list => {
        if (active && Array.isArray(list) && list.length > 0) {
          setDishTypes(list)
        }
      })
      .catch(() => {
        // Giữ danh mục mặc định khớp 6 loại trong bảng dish_type
      })
    return () => {
      active = false
    }
  }, [])

  // Nạp động danh sách món theo từng `dish_type_id` từ `/api/v1/recipes` (không hardcode recipe_id để tránh 404)
  useEffect(() => {
    if (exploreByType[selectedDishTypeId]) return undefined
    let active = true
    setLoadingExplore(true)

    const queryParams =
      selectedDishTypeId === 'all'
        ? { page: 1, limit: 20 }
        : { dish_type_id: Number(selectedDishTypeId), page: 1, limit: 16 }

    ;(async () => {
      try {
        const { items } = await recipesApi.list(queryParams)
        if (!active) return
        const prioritized = prioritizeRecipesWithImage(items)
        const picked = pickDistinctGallery(prioritized, [], 4)
        if (picked.length > 0) registerDishInCache(picked)
        setExploreByType(prev => ({ ...prev, [selectedDishTypeId]: picked }))
      } catch {
        if (active) {
          setExploreByType(prev => ({ ...prev, [selectedDishTypeId]: [] }))
        }
      } finally {
        if (active) setLoadingExplore(false)
      }
    })()

    return () => {
      active = false
    }
  }, [selectedDishTypeId, exploreByType, registerDishInCache])

  const safeWeekPlan = useMemo(() => (Array.isArray(weekPlan) ? weekPlan : []), [weekPlan])
  const todayRealPlan = safeWeekPlan[todayIdx] || null

  // KHU VỰC 3: Chỉ lấy thực đơn THẬT của ngày hôm nay theo 3 bữa Sáng · Trưa · Tối (không tự điền món giả khi chưa có)
  const todayMeals = useMemo(() => {
    const byMeal = {}
    const usedIds = new Set()
    let totalDishes = 0

    HOME_MEAL_TABS.forEach(tab => {
      const entries = normalizeMealSlot(todayRealPlan?.[tab.key], tab.key)
      const resolved = entries
        .map(entry => {
          const dish = findDishStrict(entry.id)
          if (!dish) return null
          usedIds.add(dish.id)
          return { ...entry, dish }
        })
        .filter(Boolean)
      byMeal[tab.key] = resolved
      totalDishes += resolved.length
    })

    return { byMeal, usedIds, totalDishes }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayRealPlan, activeCatalog, dishCache])

  // Mặc định mở bữa sắp tới nếu có món; nếu bữa sắp tới trống thì ưu tiên bữa đầu tiên đã có món hôm nay
  const defaultMealKey =
    (todayMeals.byMeal[upcomingKey] || []).length > 0
      ? upcomingKey
      : HOME_MEAL_TABS.find(t => (todayMeals.byMeal[t.key] || []).length > 0)?.key || upcomingKey
  const activeMealKey = selectedMealTab || defaultMealKey
  const activeMealItems = todayMeals.byMeal[activeMealKey] || []
  const activeMealMeta = HOME_MEAL_TABS.find(t => t.key === activeMealKey) || HOME_MEAL_TABS[0]

  // KHU VỰC 03: Hiển thị đúng bộ món ảnh đẹp đã tuyển chọn theo từng loại món (dự phòng từ catalog khi đang nạp)
  const exploreDishes = useMemo(() => {
    const serverPool = exploreByType[selectedDishTypeId]
    if (Array.isArray(serverPool) && serverPool.length > 0) {
      return serverPool.slice(0, 4)
    }
    if (selectedDishTypeId === 'all') {
      return pickDistinctGallery(activeCatalog, todayMeals.usedIds, 4)
    }
    const localFiltered = activeCatalog.filter(
      d => Number(d.dish_type_id ?? d.dishTypeId) === Number(selectedDishTypeId)
    )
    return pickDistinctGallery(localFiltered, todayMeals.usedIds, 4)
  }, [exploreByType, selectedDishTypeId, activeCatalog, todayMeals.usedIds])

  function handleQuickSuggestFromHome() {
    try {
      sessionStorage.setItem('dm_plan_open_action', 'suggest-today')
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
    onNavigate('plan')
  }

  function handleManualPlanFromHome() {
    try {
      sessionStorage.setItem('dm_plan_open_action', 'manual-today')
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
    onNavigate('plan')
  }

  /** Chuyển sang trang Lên thực đơn và cuộn thẳng tới phần chi tiết thực đơn hôm nay (Thứ ..., ngày ...). */
  function handleEditTodayPlanFromHome() {
    try {
      sessionStorage.setItem('dm_plan_open_action', 'focus-today')
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
    onNavigate('plan')
  }

  /** Chuyển sang trang Lên thực đơn và cuộn thẳng tới đúng bữa (Bữa sáng / Bữa trưa / Bữa tối) của hôm nay. */
  function handleFocusMealInPlan(mealKey) {
    try {
      sessionStorage.setItem('dm_plan_open_action', `focus-meal:${mealKey}`)
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
    onNavigate('plan')
  }

  function handleSaveDish(e, dish) {
    e.stopPropagation()
    const cleanName = stripDishEmoji(dish.name)
    const wasSaved = saved.has(dish.id)
    toggleSave(dish.id, dish)
    toast(wasSaved ? 'Đã bỏ khỏi món đã lưu' : `Đã lưu "${cleanName}" vào món yêu thích`)
  }

  /** Mở hộp thoại xem nhanh chi tiết công thức ngay trên Trang chủ thay vì nhảy đột ngột sang `/cook`. */
  function openQuickView(dish) {
    if (!dish?.id) return
    setQuickViewDish(dish)
  }

  function openRecipeKey(e, dish) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      openQuickView(dish)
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
        <div ref={parallaxRef} className="dm-hero-parallax" aria-hidden="true">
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
        </div>
      </section>

      {/* ── KHU VỰC 01: BỮA CƠM HÔM NAY (Chỉ hiển thị thực đơn hôm nay theo 3 tab Bữa sáng · Bữa trưa · Bữa tối) ── */}
      <section className="ed-section ed-reveal" data-reveal aria-labelledby="ed-table-heading">
        <div className="ed-sec-header ed-sec-header--rule">
          <div>
            <span className="ed-eyebrow">01 · Bữa cơm hôm nay</span>
            <h3 id="ed-table-heading" className="ed-h3">
              Một bữa cơm ngon bắt đầu từ những lựa chọn giản dị.
            </h3>
          </div>
          {todayMeals.totalDishes > 0 && (
            <div className="ed-table-controls">
              <button type="button" className="ed-text-cta" onClick={handleEditTodayPlanFromHome}>
                Chỉnh sửa thực đơn <ArrowRight size={14} strokeWidth={2} />
              </button>
            </div>
          )}
        </div>

        {todayMeals.totalDishes === 0 ? (
          <EmptyMealStateCard
            dayLabel="hôm nay"
            eyebrow={`THỰC ĐƠN ${FULL_DAYS[todayIdx].toUpperCase()} (${dates[todayIdx]})`}
            onQuickSuggest={handleQuickSuggestFromHome}
            onManualPlan={handleManualPlanFromHome}
          />
        ) : (
          <div className="hm-today-showcase">
            {/* Thanh 3 tab chọn bữa: Bữa sáng · Bữa trưa · Bữa tối */}
            <div className="hm-meal-tabs" role="tablist" aria-label="Chọn bữa ăn hôm nay">
              {HOME_MEAL_TABS.map(tab => {
                const count = (todayMeals.byMeal[tab.key] || []).length
                const isActive = activeMealKey === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`hm-meal-tab hm-meal-tab--${tab.tone}${isActive ? ' is-active' : ''}`}
                    onClick={() => setSelectedMealTab(tab.key)}
                  >
                    <span className="hm-meal-tab-ico" aria-hidden="true">
                      <MealSlotLogo meal={tab.key} size={40} />
                    </span>
                    <span className="hm-meal-tab-copy">
                      <strong>{tab.label}</strong>
                      <small>{count > 0 ? `${count} món` : 'Chưa có món'}</small>
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Khung hiển thị món ăn của tab bữa đang chọn */}
            <div className="hm-meal-panel" role="tabpanel" aria-label={`Danh sách món ${activeMealMeta.label}`}>
              {activeMealItems.length === 0 ? (
                <div className="hm-meal-empty">
                  <p>Hôm nay bạn chưa chọn món nào cho <strong>{activeMealMeta.label}</strong>.</p>
                  <button
                    type="button"
                    className="dm-empty-btn-secondary"
                    onClick={() => handleFocusMealInPlan(activeMealKey)}
                  >
                    <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>Thêm món vào {activeMealMeta.label}</span>
                  </button>
                </div>
              ) : (
                /* Thống nhất lưới 3 cột cố định từ trái sang phải cho mọi số lượng món (1, 2, 3+ món cùng kích thước thẻ) */
                <div className="hm-dish-gallery hm-dish-gallery--cols-3">
                  {activeMealItems.map((entry, idx) => {
                    const dish = entry.dish
                    const cleanName = stripDishEmoji(dish.name)
                    const isSaved = saved.has(dish.id)
                    return (
                      <article
                        key={`${activeMealKey}-${dish.id}-${idx}`}
                        className="hm-dish-card"
                        role="button"
                        tabIndex={0}
                        aria-label={`Xem công thức ${cleanName}`}
                        onClick={() => openQuickView(dish)}
                        onKeyDown={e => openRecipeKey(e, dish)}
                      >
                        <div className="hm-dish-media">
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
                            className={`hm-heart-btn${isSaved ? ' is-saved' : ''}`}
                            onClick={e => handleSaveDish(e, dish)}
                            aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món'}
                          >
                            <Heart size={20} strokeWidth={2} fill="currentColor" />
                          </button>
                        </div>
                        <div className="hm-dish-body">
                          <div className="hm-dish-metrics">
                            <span>
                              <Clock size={13} strokeWidth={2} aria-hidden="true" />
                              {dish.time} phút
                            </span>
                            <span>
                              <Flame size={13} strokeWidth={2} aria-hidden="true" />
                              {dish.cal}
                            </span>
                          </div>
                          <h5>{cleanName}</h5>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── KHU VỰC 02: TIỆN ÍCH NHÀ BẾP (2 khối ảnh cân đối vừa gọn trong 1 khung màn hình) ── */}
      <section className="ed-section ed-kitchen-showcase ed-reveal" data-reveal aria-labelledby="ed-kitchen-heading">
        <div className="ed-sec-header ed-sec-header--rule">
          <div>
            <span className="ed-eyebrow">02 · Tiện ích nhà bếp</span>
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
                src={homeShoppingFridgePhoto}
                alt="Giỏ rau củ tươi, danh sách đi chợ và tủ lạnh ngăn nắp"
                loading="lazy"
              />
            </div>
            <div className="ed-feature-copy">
              <h4>Đi chợ &amp; Quản lý tủ lạnh</h4>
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
                src={homeCookAssistantPhoto}
                alt="Nấu ăn từng bước cùng trợ lý công thức trên máy tính bảng"
                loading="lazy"
              />
            </div>
            <div className="ed-feature-copy">
              <h4>Trợ lý vào bếp</h4>
              <span className="ed-feature-cta">
                Bắt đầu nấu ăn <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
              </span>
            </div>
          </article>
        </div>
      </section>

      {/* ── KHU VỰC 03: HƯƠNG VỊ CHỌN LỌC — ĐỒNG BỘ 6 LOẠI MÓN THẬT TRONG DB & TUYỂN CHỌN ẢNH ĐẸP NHẤT ── */}
      <section className="ed-section ed-reveal" data-reveal aria-labelledby="ed-taste-heading">
        <div className="ed-sec-header ed-sec-header--rule">
          <div>
            <span className="ed-eyebrow">03 · Hương vị chọn lọc</span>
            <h3 id="ed-taste-heading" className="ed-h3">Khám phá những hương vị mới.</h3>
          </div>
          <button type="button" className="ed-text-cta" onClick={() => onNavigate('recipes')}>
            Xem kho món <ArrowRight size={14} strokeWidth={2} />
          </button>
        </div>

        {/* Hàng pill loại món ăn đồng bộ 100% bảng `dish_type` */}
        <div className="hm-dtype-pills" role="tablist" aria-label="Lọc theo loại món ăn trong dự án">
          <button
            type="button"
            role="tab"
            aria-selected={selectedDishTypeId === 'all'}
            className={`hm-dtype-pill${selectedDishTypeId === 'all' ? ' is-active' : ''}`}
            onClick={() => setSelectedDishTypeId('all')}
          >
            Tất cả loại món
          </button>
          {dishTypes.map(dt => {
            const idStr = String(dt.dish_type_id)
            const isSelected = selectedDishTypeId === idStr
            return (
              <button
                key={idStr}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`hm-dtype-pill${isSelected ? ' is-active' : ''}`}
                onClick={() => setSelectedDishTypeId(idStr)}
              >
                {dt.label || DISH_TYPE_VI_LABELS[dt.dish_type_name] || dt.dish_type_name}
              </button>
            )
          })}
        </div>

        {/* Lưới 4 món ăn thật tuyển chọn hình ảnh đẹp mắt nhất theo từng loại món */}
        {loadingExplore && exploreDishes.length === 0 ? (
          <div className="hm-explore-grid" aria-busy="true" aria-label="Đang tải món ăn">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="hm-explore-skel">
                <div className="hm-explore-skel-img" />
                <div className="hm-explore-skel-line is-short" />
                <div className="hm-explore-skel-line" />
              </div>
            ))}
          </div>
        ) : exploreDishes.length > 0 ? (
          <div className="hm-explore-grid">
            {exploreDishes.map(dish => {
              const cleanName = stripDishEmoji(dish.name)
              const isSaved = saved.has(dish.id)
              return (
                <article
                  key={dish.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Xem công thức ${cleanName}`}
                  className="hm-explore-card"
                  onClick={() => openQuickView(dish)}
                  onKeyDown={e => openRecipeKey(e, dish)}
                >
                  <div className="hm-explore-media">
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
                      className={`hm-heart-btn${isSaved ? ' is-saved' : ''}`}
                      onClick={e => handleSaveDish(e, dish)}
                      aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món'}
                    >
                      <Heart size={22} strokeWidth={2} fill="currentColor" />
                    </button>
                  </div>
                  <div className="hm-explore-body">
                    <span className="hm-explore-time">
                      <Clock size={12.5} strokeWidth={2} aria-hidden="true" />
                      <span>{dish.time} phút</span>
                    </span>
                    <h4>{cleanName}</h4>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="ed-taste-empty">
            <p>Chưa có món ăn trong danh mục này.</p>
            <button type="button" className="ed-text-cta ed-text-cta--rule" onClick={() => onNavigate('recipes')}>
              Xem toàn bộ kho món <ArrowRight size={14} strokeWidth={2} />
            </button>
          </div>
        )}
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

      {/* Hộp thoại xem nhanh công thức khi bấm thẻ món trên Trang chủ */}
      <RecipeQuickViewModal
        recipeId={quickViewDish?.id || null}
        initialDish={quickViewDish}
        onClose={() => setQuickViewDish(null)}
        onStartCook={id => onShowRecipe(id)}
      />
    </section>
  )
}
