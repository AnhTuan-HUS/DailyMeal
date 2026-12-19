import { useState } from 'react'
import { ChevronDown, ChevronUp, Clock, RotateCcw } from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import { stripDishEmoji } from '@/services/recipesApi'
import { dateShort, dayLabel } from '@/utils/family'

const STATUS_ACTIONS = [
  { id: 'cooked', label: 'Đã nấu' },
  { id: 'skipped', label: 'Bỏ qua' },
  { id: 'swapped', label: 'Đổi món' },
]

export default function HistoryTab({ history = [], catalogDishes = [], onSetStatus, onShowRecipe }) {
  const { toast } = useToast()
  const [expanded, setExpanded] = useState(false)
  const [swapPickerFor, setSwapPickerFor] = useState(null)

  const getDishById = id => catalogDishes.find(d => d.id === id) || catalogDishes[0] || null
  const recentIds = new Set(history.map(h => h.dishId))
  const suggestions = catalogDishes.filter(d => !recentIds.has(d.id)).slice(0, 5)
  const cookedCount = history.filter(h => h.status === 'cooked').length

  function pickStatus(entry, status) {
    if (status === 'swapped') {
      setSwapPickerFor(swapPickerFor === entry.daysAgo ? null : entry.daysAgo)
      return
    }
    setSwapPickerFor(null)
    onSetStatus(entry.daysAgo, entry.status === status ? null : status)
    toast(entry.status === status ? 'Đã bỏ đánh dấu' : `Đã cập nhật: ${status === 'cooked' ? 'Đã nấu' : 'Bỏ qua'}`)
  }

  function applySwap(entry, newDish) {
    const cleanName = stripDishEmoji(newDish.name)
    onSetStatus(entry.daysAgo, 'swapped', cleanName)
    setSwapPickerFor(null)
    toast(`Đã đổi sang ${cleanName}`)
  }

  return (
    <section className="oft-history-bar-section" aria-labelledby="oft-history-heading">
      <div className="oft-history-bar">
        <div className="oft-history-bar-copy">
          <Clock size={16} strokeWidth={1.9} />
          <div>
            <strong id="oft-history-heading">Nhật ký bữa cơm 7 ngày gần nhất</strong>
            <span>• Đã ghi nhận {cookedCount}/{history.length} bữa nấu tại nhà để tránh lặp món</span>
          </div>
        </div>

        <button
          type="button"
          className="oft-btn-ghost-sm"
          aria-expanded={expanded}
          onClick={() => setExpanded(prev => !prev)}
        >
          <span>{expanded ? 'Thu gọn' : 'Xem nhật ký'}</span>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {expanded && (
        <div className="oft-history-body">
          <div className="oft-history-list">
            {history.map(entry => {
              const dish = getDishById(entry.dishId)
              if (!dish) return null
              const picking = swapPickerFor === entry.daysAgo
              const cleanName = stripDishEmoji(dish.name)
              const swapCandidates = catalogDishes.filter(d => d.id !== entry.dishId).slice(0, 6)

              return (
                <div key={entry.daysAgo} className={`oft-history-row is-${entry.status || 'none'}`}>
                  <div className="oft-history-date">
                    <strong>{dayLabel(entry.daysAgo)}</strong>
                    <span>{dateShort(entry.daysAgo)}</span>
                  </div>

                  <button
                    type="button"
                    className="oft-history-dish"
                    onClick={() => onShowRecipe(dish.id)}
                  >
                    <strong>{cleanName}</strong>
                    {entry.status === 'swapped' && entry.swappedTo ? (
                      <small>Đã đổi sang: {entry.swappedTo}</small>
                    ) : (
                      <small>{dish.time || 25} phút • {dish.kcal ? `${dish.kcal} kcal` : 'Món gia đình'}</small>
                    )}
                  </button>

                  <div className="oft-history-actions">
                    {STATUS_ACTIONS.map(action => {
                      const active = entry.status === action.id
                      return (
                        <button
                          key={action.id}
                          type="button"
                          className={`oft-history-pill${active ? ` is-active is-${action.id}` : ''}`}
                          onClick={() => pickStatus(entry, action.id)}
                        >
                          {action.label}
                        </button>
                      )
                    })}
                  </div>

                  {picking && (
                    <div className="oft-swap-drawer">
                      <div className="oft-swap-label">
                        <RotateCcw size={13} />
                        <span>Chọn món thay thế cho {dayLabel(entry.daysAgo).toLowerCase()}:</span>
                      </div>
                      <div className="oft-swap-chips">
                        {swapCandidates.map(cand => (
                          <button key={cand.id} type="button" onClick={() => applySwap(entry, cand)}>
                            {stripDishEmoji(cand.name)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {suggestions.length > 0 && (
            <div className="oft-history-fresh">
              <span>Gợi ý đổi vị chưa lặp trong 7 ngày qua:</span>
              <div className="oft-swap-chips">
                {suggestions.map(d => (
                  <button key={d.id} type="button" onClick={() => onShowRecipe(d.id)}>
                    {stripDishEmoji(d.name)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
