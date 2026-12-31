/**
 * @file components/home/TodayMealShowcase.jsx
 * @description Khu vực "01 · Bữa cơm hôm nay" trên Trang chủ DailyMeal:
 *   - Thanh tổng hợp "Tổng dinh dưỡng cả ngày" luôn phủ kín 100% theo tỷ lệ 4 nhóm chất
 *     (Carbohydrate, Protein, Chất béo, Chất xơ) kèm tổng số món và tổng kcal thực.
 *   - Bố cục 2 cột ngang mép đáy: bên trái là 3 tab bữa (logo minh họa Sáng · Trưa · Tối gốc)
 *     kèm dải thẻ món kéo ngang không xuống dòng; bên phải là thẻ "Dinh dưỡng mâm cơm" với
 *     biểu đồ vòng tròn SVG 4 cung bo tròn không chồng lấn, chuyển đổi mượt mà theo từng bữa ăn.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Heart,
  PieChart,
  Plus,
} from 'lucide-react'
import MealSlotLogo from '@/components/common/MealSlotLogo'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import {
  buildFallbackDishNutrition,
  computeMacroDistribution,
  fetchTodayNutritionMap,
  sumNutrition,
} from '@/utils/recipeNutrition'

/**
 * Hook tạo hiệu ứng số đếm chuyển đổi mượt mà bằng `requestAnimationFrame` khi người dùng chuyển bữa ăn.
 *
 * @param {number} targetValue - Giá trị đích cần chạy tới.
 * @param {number} [durationMs=480] - Thời lượng hiệu ứng (ms).
 * @returns {number} Giá trị nguyên đang hiển thị.
 */
function useAnimatedNumber(targetValue, durationMs = 480) {
  const [displayValue, setDisplayValue] = useState(() => Math.round(Number(targetValue) || 0))
  const currentRef = useRef(displayValue)

  useEffect(() => {
    const end = Math.round(Number(targetValue) || 0)
    const start = currentRef.current
    if (start === end) return undefined

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      currentRef.current = end
      const id = requestAnimationFrame(() => setDisplayValue(end))
      return () => cancelAnimationFrame(id)
    }

    let rafId = 0
    const startTime = performance.now()

    const tick = now => {
      const progress = Math.min(1, (now - startTime) / durationMs)
      const eased = 1 - (1 - progress) ** 3
      const nextVal = Math.round(start + (end - start) * eased)
      currentRef.current = nextVal
      setDisplayValue(nextVal)
      if (progress < 1) {
        rafId = requestAnimationFrame(tick)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [targetValue, durationMs])

  return displayValue
}

/**
 * Biểu đồ vòng tròn 4 mảng dinh dưỡng bằng SVG:
 * - Đảm bảo mọi chất có giá trị > 0 đều nhận cung tối thiểu (`MIN_VISUAL_PCT = 8%`) để vẽ thành
 *   đoạn cong bo tròn rõ ràng và luôn tách khe hở đều nhau tuyệt đối (không chạm/đè cung kể cả khi 1%).
 * - Khi đổi giữa Bữa sáng / Trưa / Tối, các cung tròn và con số `kcal` ở tâm chuyển đổi mượt mà.
 *
 * @param {{
 *   macros: Array<{ key: string, label: string, color: string, grams: number, pct: number }>,
 *   totalKcal: number,
 * }} props
 */
function MacroDonutChart({ macros, totalKcal }) {
  const animatedKcal = useAnimatedNumber(totalKcal, 520)
  const size = 140
  const strokeWidth = 10
  const radius = (size - strokeWidth - 6) / 2
  const circumference = 2 * Math.PI * radius
  const hasData = totalKcal > 0 && macros.some(m => m.pct > 0)

  const activeCount = macros.filter(m => m.pct > 0).length
  // Thu gọn khoảng hở thị giác giữa 2 đầu cung bo tròn liền kề (4.5px tạo khe tách gọn, không quá thưa)
  const visualGap = activeCount > 1 ? 4.5 : 0
  const capAndGap = activeCount > 1 ? strokeWidth + visualGap : 0

  const segments = useMemo(() => {
    if (!hasData) {
      return macros.map(m => ({ ...m, visibleArc: 0, dashOffset: 0 }))
    }

    // Phân bổ tỷ lệ hiển thị trên vòng tròn: đảm bảo cung nhỏ (1%–5%) vẫn đủ dài (>= 8%) để tạo khe tách đều
    const MIN_VISUAL_PCT = activeCount > 1 ? 8 : 100
    const visualPcts = macros.map(m => (m.pct > 0 ? Math.max(MIN_VISUAL_PCT, m.pct) : 0))
    const visualTotal = visualPcts.reduce((sum, v) => sum + v, 0) || 100
    const normalizedPcts = visualPcts.map(v => (v > 0 ? (v / visualTotal) * 100 : 0))

    let accumulated = 0
    return macros.map((m, idx) => {
      const rawArc = (normalizedPcts[idx] / 100) * circumference
      const visibleArc =
        rawArc <= 0
          ? 0
          : activeCount === 1
            ? circumference
            : Math.max(4, rawArc - capAndGap)
      const slotStart = rawArc > 0 ? accumulated + (rawArc - visibleArc) / 2 : accumulated
      const dashOffset = -slotStart
      accumulated += rawArc
      return {
        ...m,
        visibleArc,
        dashOffset,
      }
    })
  }, [macros, hasData, circumference, activeCount, capAndGap])

  return (
    <div className="hm-donut-wrap" aria-label={`Tổng năng lượng mâm cơm ${Math.round(totalKcal)} kcal`}>
      <svg
        className="hm-donut-svg"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-hidden="true"
      >
        {/* Vòng viền mờ dịu ngoài cùng tạo độ sâu giống hình mẫu 2 */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f2f5f2"
          strokeWidth={strokeWidth + 5}
        />

        {/* 4 cung tròn dinh dưỡng tách khe đều đẹp (bắt đầu từ 12 giờ, xoay cùng chiều kim đồng hồ) */}
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {segments.map(seg => (
            <circle
              key={seg.key}
              className="hm-donut-arc"
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${seg.visibleArc} ${circumference + 28}`}
              strokeDashoffset={seg.dashOffset}
              style={{ opacity: seg.visibleArc > 0 ? 1 : 0 }}
            />
          ))}
        </g>
      </svg>

      <div className="hm-donut-center">
        <strong>{animatedKcal.toLocaleString('vi-VN')}</strong>
        <span>kcal</span>
      </div>
    </div>
  )
}

/**
 * Hiển thị trọn bộ khu vực "Bữa cơm hôm nay" trên Trang chủ (Tổng dinh dưỡng cả ngày,
 * 3 tab bữa ăn + dải món kéo ngang không giới hạn số món + vòng dinh dưỡng từng bữa).
 *
 * @param {{
 *   mealTabs: Array<{ key: string, label: string, tone: string }>,
 *   todayMeals: { byMeal: Record<string, Array<{ dish: object }>>, totalDishes: number },
 *   activeMealKey: string,
 *   onSelectMealTab: (mealKey: string) => void,
 *   saved: Set<number>,
 *   registerDishInCache: (dish: object) => void,
 *   onSaveDish: (e: React.MouseEvent, dish: object) => void,
 *   onOpenQuickView: (dish: object) => void,
 *   onFocusMealInPlan: (mealKey: string) => void,
 * }} props
 */
export default function TodayMealShowcase({
  mealTabs,
  todayMeals,
  activeMealKey,
  onSelectMealTab,
  saved,
  registerDishInCache,
  onSaveDish,
  onOpenQuickView,
  onFocusMealInPlan,
}) {
  const [nutritionByDishId, setNutritionByDishId] = useState({})
  const railRef = useRef(null)
  const dragStateRef = useRef({ active: false, startX: 0, startScrollLeft: 0, dragged: false })
  const [isDraggingRail, setIsDraggingRail] = useState(false)
  const [railScrollState, setRailScrollState] = useState({ canLeft: false, canRight: false })

  // Gom toàn bộ món ăn xuất hiện trong ngày hôm nay để nạp dinh dưỡng thực từ PostgreSQL
  const allTodayDishes = useMemo(() => {
    const list = []
    mealTabs.forEach(tab => {
      ;(todayMeals.byMeal[tab.key] || []).forEach(entry => {
        if (entry?.dish?.id) list.push(entry.dish)
      })
    })
    return list
  }, [mealTabs, todayMeals])

  const dishSignature = useMemo(
    () =>
      Array.from(new Set(allTodayDishes.map(d => d.id)))
        .sort((a, b) => a - b)
        .join(','),
    [allTodayDishes]
  )

  // Nạp bảng dinh dưỡng thật từ `/api/v1/recipes/{id}` + `/api/v1/ingredients/{id}` (có cache)
  useEffect(() => {
    if (!dishSignature) return undefined
    let active = true
    fetchTodayNutritionMap(allTodayDishes, registerDishInCache).then(map => {
      if (!active || !map) return
      setNutritionByDishId(prev => ({ ...prev, ...map }))
    })
    return () => {
      active = false
    }
  }, [dishSignature, allTodayDishes, registerDishInCache])

  const getDishNutrition = useCallback(
    dish => nutritionByDishId[dish?.id] || buildFallbackDishNutrition(dish),
    [nutritionByDishId]
  )

  // Tính dinh dưỡng từng bữa (Sáng / Trưa / Tối) và tổng cả ngày
  const nutritionStats = useMemo(() => {
    const byMeal = {}
    const allNutritions = []

    mealTabs.forEach(tab => {
      const items = todayMeals.byMeal[tab.key] || []
      const mealList = items.map(entry => getDishNutrition(entry.dish))
      byMeal[tab.key] = sumNutrition(mealList)
      allNutritions.push(...mealList)
    })

    const dayTotal = sumNutrition(allNutritions)
    return {
      byMeal,
      dayTotal,
      dayMacros: computeMacroDistribution(dayTotal),
    }
  }, [mealTabs, todayMeals, getDishNutrition])

  const activeMealMeta = mealTabs.find(t => t.key === activeMealKey) || mealTabs[0]
  const activeMealItems = useMemo(
    () => todayMeals.byMeal[activeMealKey] || [],
    [todayMeals, activeMealKey]
  )
  const activeMealNut = nutritionStats.byMeal[activeMealKey] || {
    kcal: 0,
    protein: 0,
    carb: 0,
    fat: 0,
    fiber: 0,
  }
  const activeMealMacros = useMemo(() => computeMacroDistribution(activeMealNut), [activeMealNut])

  // Đồng bộ trạng thái 2 nút mũi tên kéo trái/phải cho dải món ăn
  const syncRailScroll = useCallback(() => {
    const el = railRef.current
    if (!el) {
      setRailScrollState({ canLeft: false, canRight: false })
      return
    }
    const maxScroll = el.scrollWidth - el.clientWidth
    setRailScrollState({
      canLeft: el.scrollLeft > 4,
      canRight: maxScroll - el.scrollLeft > 4,
    })
  }, [])

  // Đưa dải món về đầu khi chuyển bữa ăn và cập nhật khả năng cuộn ngang
  useEffect(() => {
    const el = railRef.current
    if (el) {
      el.scrollTo({ left: 0, behavior: 'smooth' })
    }
    const raf = requestAnimationFrame(syncRailScroll)
    window.addEventListener('resize', syncRailScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', syncRailScroll)
    }
  }, [activeMealKey, activeMealItems.length, syncRailScroll])

  /** Hỗ trợ kéo chuột trực tiếp sang trái/phải trên dải món ăn (giữ click mượt khi không kéo). */
  function handleRailMouseDown(e) {
    if (e.button !== 0 || !railRef.current) return
    if (e.target.closest('button.hm-heart-btn')) return
    dragStateRef.current = {
      active: true,
      startX: e.pageX,
      startScrollLeft: railRef.current.scrollLeft,
      dragged: false,
    }
  }

  function handleRailMouseMove(e) {
    const st = dragStateRef.current
    if (!st.active || !railRef.current) return
    const dx = e.pageX - st.startX
    if (!st.dragged && Math.abs(dx) > 6) {
      st.dragged = true
      setIsDraggingRail(true)
    }
    if (st.dragged) {
      e.preventDefault()
      railRef.current.scrollLeft = st.startScrollLeft - dx
    }
  }

  function handleRailMouseEnd() {
    if (!dragStateRef.current.active) return
    dragStateRef.current.active = false
    setIsDraggingRail(false)
    setTimeout(() => {
      dragStateRef.current.dragged = false
    }, 60)
  }

  function scrollRailBy(direction) {
    const el = railRef.current
    if (!el) return
    const step = Math.max(240, Math.round(el.clientWidth * 0.72))
    el.scrollBy({ left: direction * step, behavior: 'smooth' })
  }

  const activeDaySegments = nutritionStats.dayMacros.filter(m => m.pct > 0)

  return (
    <div className="hm-today-showcase hm-today-showcase--v2">
      {/* 1. THANH TỔNG DINH DƯỠNG CẢ NGÀY (luôn phủ kín 100% theo tỷ lệ % 4 nhóm chất) */}
      <div className="hm-day-nutri-card" aria-label="Tổng dinh dưỡng cả ngày hôm nay">
        <div className="hm-day-nutri-left">
          <div className="hm-day-nutri-head">
            <BarChart3 size={16} strokeWidth={2.2} className="hm-day-nutri-ico" aria-hidden="true" />
            <strong className="hm-day-nutri-title">Tổng dinh dưỡng cả ngày</strong>
            <span className="hm-day-dot" aria-hidden="true">•</span>
            <span className="hm-day-meta">{todayMeals.totalDishes} món</span>
            <span className="hm-day-dot" aria-hidden="true">•</span>
            <span className="hm-day-meta hm-day-meta--kcal">
              {nutritionStats.dayTotal.kcal.toLocaleString('vi-VN')} kcal
            </span>
          </div>

          <div
            className="hm-day-bar-track"
            role="img"
            aria-label={`Tỷ lệ dinh dưỡng cả ngày: ${nutritionStats.dayMacros.map(m => `${m.label} ${m.pct}%`).join(', ')}`}
          >
            {activeDaySegments.map(m => (
              <span
                key={m.key}
                className="hm-day-bar-seg"
                style={{
                  flex: `${m.pct} 0 0%`,
                  backgroundColor: m.color,
                }}
                title={`${m.label}: ${m.pct}% (${m.grams} g)`}
              />
            ))}
          </div>
        </div>

        <div className="hm-day-macros">
          {nutritionStats.dayMacros.map(m => (
            <div key={m.key} className="hm-day-macro-item">
              <div className="hm-day-macro-top">
                <span className="hm-macro-dot" style={{ backgroundColor: m.color }} aria-hidden="true" />
                <span className="hm-day-macro-label">{m.label}</span>
              </div>
              <strong className="hm-day-macro-pct">{m.pct}%</strong>
              <small className="hm-day-macro-g">{m.grams} g</small>
            </div>
          ))}
        </div>
      </div>

      {/* 2. BỐ CỤC 2 CỘT NGANG MÉP ĐÁY: BÊN TRÁI (3 TAB BỮA LOGO GỐC + DẢI MÓN KÉO NGANG) · BÊN PHẢI (VÒNG DINH DƯỠNG) */}
      <div className="hm-today-workspace">
        <div className="hm-today-left">
          {/* Thanh 3 tab chọn bữa dùng lại logo minh họa Sáng · Trưa · Tối gốc */}
          <div className="hm-meal-tabs hm-meal-tabs--v2" role="tablist" aria-label="Chọn bữa ăn hôm nay">
            {mealTabs.map(tab => {
              const count = (todayMeals.byMeal[tab.key] || []).length
              const mealKcal = nutritionStats.byMeal[tab.key]?.kcal || 0
              const isActive = activeMealKey === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`hm-meal-tab hm-meal-tab--v2 hm-meal-tab--${tab.tone}${isActive ? ' is-active' : ''}`}
                  onClick={() => onSelectMealTab(tab.key)}
                >
                  <span className="hm-meal-tab-ico" aria-hidden="true">
                    <MealSlotLogo meal={tab.key} size={40} />
                  </span>
                  <span className="hm-meal-tab-copy">
                    <strong>{tab.label}</strong>
                    <small>
                      {count > 0
                        ? `${count} món · ${mealKcal.toLocaleString('vi-VN')} kcal`
                        : 'Chưa có món'}
                    </small>
                  </span>
                </button>
              )
            })}
          </div>

          {/* Khung dải món ăn kéo ngang trái/phải không giới hạn số món (không bị xuống dòng) */}
          <div
            className="hm-meal-panel hm-meal-panel--v2"
            role="tabpanel"
            aria-label={`Danh sách món ${activeMealMeta.label}`}
          >
            {activeMealItems.length === 0 ? (
              <div className="hm-meal-empty hm-meal-empty--stretch">
                <p>
                  Hôm nay bạn chưa chọn món nào cho <strong>{activeMealMeta.label}</strong>.
                </p>
                <button
                  type="button"
                  className="dm-empty-btn-secondary"
                  onClick={() => onFocusMealInPlan(activeMealKey)}
                >
                  <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>Thêm món vào {activeMealMeta.label}</span>
                </button>
              </div>
            ) : (
              <div className="hm-dish-rail-wrap">
                {railScrollState.canLeft && (
                  <button
                    type="button"
                    className="hm-rail-nav is-left"
                    aria-label="Cuộn xem các món bên trái"
                    onClick={() => scrollRailBy(-1)}
                  >
                    <ChevronLeft size={18} strokeWidth={2.3} />
                  </button>
                )}

                <div
                  ref={railRef}
                  className={`hm-dish-rail${isDraggingRail ? ' is-dragging' : ''}`}
                  onScroll={syncRailScroll}
                  onMouseDown={handleRailMouseDown}
                  onMouseMove={handleRailMouseMove}
                  onMouseUp={handleRailMouseEnd}
                  onMouseLeave={handleRailMouseEnd}
                >
                  {activeMealItems.map((entry, idx) => {
                    const dish = entry.dish
                    const cleanName = stripDishEmoji(dish.name)
                    const isSaved = saved.has(dish.id)
                    const dishNut = getDishNutrition(dish)
                    return (
                      <article
                        key={`${activeMealKey}-${dish.id}-${idx}`}
                        className="hm-dish-card hm-dish-card--v2"
                        onClick={() => {
                          if (!dragStateRef.current.dragged) onOpenQuickView(dish)
                        }}
                      >
                        <div className="hm-dish-media hm-dish-media--v2">
                          <img
                            src={sanitizeFoodImageUrl(dish.img, dish.id)}
                            alt={cleanName}
                            draggable={false}
                            loading="lazy"
                            onError={e => {
                              e.currentTarget.onerror = null
                              e.currentTarget.src = sanitizeFoodImageUrl('', dish.id)
                            }}
                          />
                          <button
                            type="button"
                            className={`hm-heart-btn${isSaved ? ' is-saved' : ''}`}
                            onClick={e => onSaveDish(e, dish)}
                            aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món'}
                          >
                            <Heart size={20} strokeWidth={2} fill="currentColor" />
                          </button>
                        </div>

                        {/* Thân thẻ đúng chuẩn hình 1: Thời gian + kcal ở trên, tên món in đậm ở dưới */}
                        <div className="hm-dish-body hm-dish-body--v2">
                          <div className="hm-dish-metrics hm-dish-metrics--v2">
                            <span>
                              <Clock size={13} strokeWidth={2} aria-hidden="true" />
                              {dish.time} phút
                            </span>
                            <span>
                              <Flame size={13} strokeWidth={2} aria-hidden="true" />
                              {dishNut.kcal.toLocaleString('vi-VN')} kcal
                            </span>
                          </div>
                          <h5>
                            <button
                              type="button"
                              className="hm-card-title-btn"
                              onClick={e => {
                                e.stopPropagation()
                                if (!dragStateRef.current.dragged) onOpenQuickView(dish)
                              }}
                            >
                              {cleanName}
                            </button>
                          </h5>
                        </div>
                      </article>
                    )
                  })}
                </div>

                {railScrollState.canRight && (
                  <button
                    type="button"
                    className="hm-rail-nav is-right"
                    aria-label="Cuộn xem thêm món bên phải"
                    onClick={() => scrollRailBy(1)}
                  >
                    <ChevronRight size={18} strokeWidth={2.3} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* CỘT PHẢI: THẺ "DINH DƯỠNG MÂM CƠM" TINH GỌN (ĐÃ BỎ NHÃN PHỤ & DÒNG GỢI Ý) */}
        <aside className="hm-nutri-card" aria-label={`Dinh dưỡng ${activeMealMeta.label}`}>
          <div className="hm-nutri-card-head">
            <div className="hm-nutri-card-title">
              <PieChart size={17} strokeWidth={2.1} aria-hidden="true" />
              <h4>Dinh dưỡng mâm cơm</h4>
            </div>
          </div>

          <div className="hm-nutri-card-body">
            <MacroDonutChart macros={activeMealMacros} totalKcal={activeMealNut.kcal} />

            <ul className="hm-nutri-legend">
              {activeMealMacros.map(m => (
                <li key={m.key} className="hm-nutri-legend-row">
                  <span className="hm-nutri-legend-name">
                    <span className="hm-macro-dot" style={{ backgroundColor: m.color }} aria-hidden="true" />
                    <span>{m.label}</span>
                  </span>
                  <span className="hm-nutri-legend-vals">
                    <strong>{m.pct}%</strong>
                    <small>{m.grams} g</small>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
