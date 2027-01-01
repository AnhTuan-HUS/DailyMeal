/**
 * @file components/plan/MealDishRail.jsx
 * @description Dải thẻ món ăn kéo ngang trái/phải cho từng bữa ăn (Sáng · Trưa · Tối) trên trang Lên thực đơn:
 *   - Hiển thị tối đa 3 thẻ đồng kích thước trên mỗi hàng (desktop); từ món thứ 4 trở đi tự mở rộng sang phải
 *     thay vì xuống dòng, đồng bộ trải nghiệm vuốt/kéo ngang với Trang chủ.
 *   - Hỗ trợ vuốt cảm ứng, kéo chuột trái/phải và 2 nút mũi tên điều hướng nổi (< / >) khi danh sách tràn ngang.
 *   - Đã lược bỏ nút "Đổi nhanh", giữ gọn bộ thao tác: Đổi món · Công thức · Xóa món trên một hàng thẳng tắp.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import dishFallback from '@/assets/dish-fallback.svg'
import { getDishAllergyMatches } from '@/utils/allergies'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'

/**
 * Dải thẻ món ăn trượt ngang cho 1 bữa ăn trong ngày.
 *
 * @param {{
 *   mealKey: 'breakfast' | 'lunch' | 'dinner',
 *   mealLabel: string,
 *   dayIdx: number,
 *   slotItems: Array<{ id: number, role: string, dish: object }>,
 *   members: Array<object>,
 *   onOpenQuickView: (dish: object) => void,
 *   onShowRecipe: (dishId: number) => void,
 *   onOpenReplacePicker: (dayIdx: number, mealKey: string, dishIdx: number, role: string | null) => void,
 *   onRemoveDish: (dayIdx: number, mealKey: string, dishIdx: number) => void,
 * }} props
 */
export default function MealDishRail({
  mealKey,
  mealLabel,
  dayIdx,
  slotItems,
  members,
  onOpenQuickView,
  onShowRecipe,
  onOpenReplacePicker,
  onRemoveDish,
}) {
  const railRef = useRef(null)
  const dragStateRef = useRef({ active: false, startX: 0, startScroll: 0, dragged: false })
  const [isDraggingRail, setIsDraggingRail] = useState(false)
  const [railScrollState, setRailScrollState] = useState({ canLeft: false, canRight: false })

  /** Cập nhật trạng thái hiện/ẩn 2 nút mũi tên cuộn ngang theo vị trí thanh cuộn thực tế. */
  const syncRailScroll = useCallback(() => {
    const el = railRef.current
    if (!el) {
      setRailScrollState({ canLeft: false, canRight: false })
      return
    }
    const maxScroll = el.scrollWidth - el.clientWidth
    setRailScrollState({
      canLeft: el.scrollLeft > 6,
      canRight: maxScroll > 6 && el.scrollLeft < maxScroll - 6,
    })
  }, [])

  // Đưa thanh cuộn về đầu khi đổi ngày và theo dõi thay đổi kích thước khung hiển thị
  useEffect(() => {
    const el = railRef.current
    if (el) el.scrollLeft = 0
    const raf = requestAnimationFrame(syncRailScroll)
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(syncRailScroll) : null
    if (ro && el) ro.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      if (ro) ro.disconnect()
    }
  }, [dayIdx, mealKey, slotItems.length, syncRailScroll])

  /** Cuộn mượt sang trái hoặc phải đúng 1 thẻ món (kèm khoảng cách gap). */
  function scrollRailBy(direction) {
    const el = railRef.current
    if (!el) return
    const firstCard = el.querySelector('.mp2-meal-card')
    const step = firstCard ? firstCard.getBoundingClientRect().width + 14 : Math.max(300, el.clientWidth * 0.7)
    el.scrollBy({ left: direction * step, behavior: 'smooth' })
  }

  function handleRailMouseDown(e) {
    if (e.button !== 0) return
    // Không chặn thao tác bấm trực tiếp lên các nút hành động trong thẻ
    if (e.target.closest('.mp2-tray-dish-actions button')) return
    const el = railRef.current
    if (!el || el.scrollWidth <= el.clientWidth + 4) return
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScroll: el.scrollLeft,
      dragged: false,
    }
    setIsDraggingRail(true)
  }

  function handleRailMouseMove(e) {
    const state = dragStateRef.current
    const el = railRef.current
    if (!state.active || !el) return
    const dx = e.clientX - state.startX
    if (Math.abs(dx) > 6) state.dragged = true
    el.scrollLeft = state.startScroll - dx
  }

  function handleRailMouseEnd() {
    if (!dragStateRef.current.active) return
    dragStateRef.current.active = false
    setIsDraggingRail(false)
    syncRailScroll()
    setTimeout(() => {
      dragStateRef.current.dragged = false
    }, 0)
  }

  return (
    <div className="mp2-meal-rail-wrap">
      {railScrollState.canLeft && (
        <button
          type="button"
          className="mp2-rail-nav is-left"
          aria-label={`Cuộn xem các món bên trái của ${mealLabel}`}
          onClick={() => scrollRailBy(-1)}
        >
          <ChevronLeft size={18} strokeWidth={2.3} />
        </button>
      )}

      {/* Dải thẻ cuộn ngang không xuống dòng: hiển thị 3 món trên 1 hàng, món thứ 4+ vuốt/kéo sang phải */}
      <div
        ref={railRef}
        className={`mp2-meal-cards${isDraggingRail ? ' is-dragging' : ''}`}
        onScroll={syncRailScroll}
        onMouseDown={handleRailMouseDown}
        onMouseMove={handleRailMouseMove}
        onMouseUp={handleRailMouseEnd}
        onMouseLeave={handleRailMouseEnd}
      >
        {slotItems.map((entry, dishIdx) => {
          const dish = entry.dish
          const cleanName = stripDishEmoji(dish.name)
          const dishAllergies = getDishAllergyMatches(dish, members)
          return (
            <article
              key={`${mealKey}-${dish.id}-${dishIdx}`}
              className="mp2-meal-card"
              onClick={e => {
                if (e.target.closest('.mp2-tray-dish-actions')) return
                if (!dragStateRef.current.dragged) onOpenQuickView?.(dish)
              }}
            >
              <button
                type="button"
                className="mp2-meal-card-media"
                onClick={e => {
                  e.stopPropagation()
                  if (!dragStateRef.current.dragged) onOpenQuickView?.(dish)
                }}
                aria-label={`Xem nhanh món ${cleanName}`}
              >
                <img
                  src={sanitizeFoodImageUrl(dish.img, dish.id)}
                  alt={cleanName}
                  draggable={false}
                  loading="lazy"
                  onError={e => {
                    e.currentTarget.onerror = null
                    e.currentTarget.src = dishFallback
                  }}
                />
              </button>

              <div className="mp2-meal-card-body">
                {dishAllergies.length > 0 && (
                  <div className="mp2-dish-badges">
                    <span className="mp2-warn-tag">Lưu ý: {dishAllergies[0].allergy}</span>
                  </div>
                )}
                <h4 className="mp2-tray-dish-title">
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation()
                      if (!dragStateRef.current.dragged) onOpenQuickView?.(dish)
                    }}
                  >
                    {cleanName}
                  </button>
                </h4>
                <p className="mp2-tray-dish-meta">
                  <Clock size={12} strokeWidth={2} aria-hidden="true" />
                  <span>{dish.time} phút · {dish.cal}</span>
                </p>
                <div className="mp2-tray-dish-actions">
                  <button
                    type="button"
                    className="mp2-action-btn"
                    onClick={e => {
                      e.stopPropagation()
                      onOpenReplacePicker(dayIdx, mealKey, dishIdx, entry.role)
                    }}
                  >
                    <RefreshCw size={12} strokeWidth={2} />
                    <span>Đổi món</span>
                  </button>
                  <button
                    type="button"
                    className="mp2-link-action"
                    onClick={e => {
                      e.stopPropagation()
                      onShowRecipe(dish.id)
                    }}
                  >
                    <span>Công thức</span>
                    <ArrowRight size={12} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    className="mp2-action-remove mp2-push-right"
                    onClick={e => {
                      e.stopPropagation()
                      onRemoveDish(dayIdx, mealKey, dishIdx)
                    }}
                    aria-label={`Gỡ ${cleanName} khỏi ${mealLabel}`}
                    title="Xóa món này"
                  >
                    <Trash2 size={14} strokeWidth={1.9} />
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {railScrollState.canRight && (
        <button
          type="button"
          className="mp2-rail-nav is-right"
          aria-label={`Cuộn xem thêm món bên phải của ${mealLabel}`}
          onClick={() => scrollRailBy(1)}
        >
          <ChevronRight size={18} strokeWidth={2.3} />
        </button>
      )}
    </div>
  )
}
