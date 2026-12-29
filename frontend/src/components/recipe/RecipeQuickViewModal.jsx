/**
 * @file components/recipe/RecipeQuickViewModal.jsx
 * @description Hộp thoại xem nhanh chi tiết công thức món ăn ngay tại Trang chủ (tránh nhảy đột ngột sang `/cook`).
 * Hiển thị ảnh món, thời gian nấu, khẩu phần, năng lượng, cảnh báo dị ứng gia đình, danh sách nguyên liệu
 * và tóm tắt các bước chế biến, kèm nút Lưu yêu thích, Đẩy nguyên liệu sang Đi chợ và "Bắt đầu vào bếp".
 */
import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Heart,
  ShoppingBasket,
  Users,
  X,
} from 'lucide-react'
import { recipesApi } from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getDishAllergyMatches } from '@/utils/allergies'
import dishFallback from '@/assets/dish-fallback.svg'

/**
 * Chuẩn hóa danh sách nguyên liệu để hiển thị gọn trong modal xem nhanh.
 *
 * @param {object | null} dish - Đối tượng công thức món ăn.
 * @returns {Array<{ key: string, text: string }>}
 */
function formatIngredientLines(dish) {
  if (!dish) return []
  if (Array.isArray(dish.rawIngredients) && dish.rawIngredients.length > 0) {
    return dish.rawIngredients
      .map((ri, idx) => {
        const name = String(ri?.ingredient_name || '').trim()
        if (!name) return null
        const qty = ri?.quantity ? `${ri.quantity}${ri?.unit ? ` ${ri.unit}` : ''}` : ''
        return { key: `ri-${idx}`, text: qty ? `${name} — ${qty}` : name }
      })
      .filter(Boolean)
  }
  if (Array.isArray(dish.ingredients) && dish.ingredients.length > 0) {
    return dish.ingredients
      .map((entry, idx) => {
        const text = typeof entry === 'string' ? entry.trim() : String(entry?.ingredient_name || entry?.name || '').trim()
        return text ? { key: `ing-${idx}`, text } : null
      })
      .filter(Boolean)
  }
  return []
}

/**
 * Trích xuất các bước làm tóm tắt từ công thức.
 *
 * @param {object | null} dish - Đối tượng công thức món ăn.
 * @returns {Array<string>}
 */
function formatStepPreview(dish) {
  if (!dish) return []
  if (Array.isArray(dish.rawSteps) && dish.rawSteps.length > 0) {
    return [...dish.rawSteps]
      .sort((a, b) => (Number(a?.step_number) || 0) - (Number(b?.step_number) || 0))
      .map(s => String(s?.instruction_text || '').replace(/^Bước\s*\d+\s*[:.-]?\s*/i, '').trim())
      .filter(Boolean)
  }
  if (Array.isArray(dish.steps) && dish.steps.length > 0) {
    return dish.steps.map(s => String(s || '').trim()).filter(Boolean)
  }
  return []
}

/**
 * Hiển thị modal xem nhanh công thức món ăn trước khi người dùng quyết định vào bếp.
 *
 * @param {{
 *   recipeId: number | null,
 *   initialDish?: object | null,
 *   onClose: () => void,
 *   onStartCook: (recipeId: number) => void,
 * }} props
 * @returns {JSX.Element | null}
 */
export default function RecipeQuickViewModal({ recipeId, initialDish = null, onClose, onStartCook }) {
  const toast = useToast()
  const { dishCache, registerDishInCache, saved, toggleSave, addBulkIngredients, members } = useApp()
  const [fetchedRecord, setFetchedRecord] = useState({ id: null, dish: null })

  const cachedOrInitial = recipeId ? dishCache[recipeId] || initialDish : null
  const needsFetch = Boolean(
    recipeId && !(cachedOrInitial?.rawSteps?.length > 0 && cachedOrInitial?.rawIngredients?.length > 0)
  )
  const loading = Boolean(needsFetch && fetchedRecord.id !== recipeId)

  // Nạp chi tiết công thức đầy đủ từ Backend nếu bộ nhớ đệm chưa có bước làm/nguyên liệu chi tiết
  useEffect(() => {
    if (!recipeId || !needsFetch) return undefined
    let active = true

    recipesApi
      .get(recipeId)
      .then(fetched => {
        if (!active) return
        setFetchedRecord({ id: recipeId, dish: fetched || null })
        if (fetched) registerDishInCache(fetched)
      })
      .catch(() => {
        // Giữ dữ liệu xem trước hiện có nếu mạng tạm thời gián đoạn
        if (active) setFetchedRecord({ id: recipeId, dish: null })
      })

    return () => {
      active = false
    }
  }, [recipeId, needsFetch, registerDishInCache])

  // Hỗ trợ phím Escape để đóng modal nhanh
  useEffect(() => {
    if (!recipeId) return undefined
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [recipeId, onClose])

  const dish = useMemo(() => {
    if (!recipeId) return null
    return (fetchedRecord.id === recipeId ? fetchedRecord.dish : null) || dishCache[recipeId] || initialDish || null
  }, [recipeId, fetchedRecord, dishCache, initialDish])

  if (!recipeId || !dish) return null

  const cleanName = stripDishEmoji(dish.name)
  const isSaved = saved.has(dish.id)
  const ingredientLines = formatIngredientLines(dish)
  const stepLines = formatStepPreview(dish)
  const allergyAlerts = getDishAllergyMatches(dish, members)
  const imgSrc = sanitizeFoodImageUrl(dish.img, dish.id)

  function handleSaveToggle() {
    const added = toggleSave(dish.id, dish)
    toast(added ? `Đã lưu "${cleanName}" vào món yêu thích` : `Đã bỏ lưu "${cleanName}"`)
  }

  function handleAddIngredientsToShopping() {
    const source =
      Array.isArray(dish.rawIngredients) && dish.rawIngredients.length > 0
        ? dish.rawIngredients
        : dish.ingredients
    const { addedCount, skippedFromFridge } = addBulkIngredients(source || [])
    if (addedCount > 0) {
      toast(
        skippedFromFridge > 0
          ? `Đã thêm ${addedCount} nguyên liệu vào Đi chợ (trừ ${skippedFromFridge} món đã có trong tủ lạnh)`
          : `Đã thêm ${addedCount} nguyên liệu của "${cleanName}" vào Đi chợ`
      )
    } else {
      toast('Nguyên liệu của món này đã có sẵn trong Tủ lạnh hoặc Sổ đi chợ.')
    }
  }

  return (
    <div
      className="rqv-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="rqv-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rqv-dish-title"
      >
        <div className="rqv-media">
          <img
            src={imgSrc}
            alt={cleanName}
            onError={e => {
              e.currentTarget.onerror = null
              e.currentTarget.src = dishFallback
            }}
          />
          <button
            type="button"
            className="rqv-close-btn"
            onClick={onClose}
            aria-label="Đóng xem nhanh công thức"
          >
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>

        <div className="rqv-body">
          <div className="rqv-head">
            <div>
              <span className="rqv-eyebrow">{dish.category || 'CÔNG THỨC DAILYMEAL'}</span>
              <h3 id="rqv-dish-title" className="rqv-title">{cleanName}</h3>
            </div>
            <button
              type="button"
              className={`rqv-save-btn${isSaved ? ' is-saved' : ''}`}
              onClick={handleSaveToggle}
              aria-label={isSaved ? 'Bỏ lưu món ăn' : 'Lưu món yêu thích'}
              title={isSaved ? 'Đã lưu yêu thích' : 'Lưu món yêu thích'}
            >
              <Heart size={18} strokeWidth={2} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className="rqv-metrics">
            <span>
              <Clock size={14} strokeWidth={2} aria-hidden="true" />
              {dish.time || 25} phút
            </span>
            <span>
              <Users size={14} strokeWidth={2} aria-hidden="true" />
              {dish.servings || 4} khẩu phần
            </span>
            {dish.cal && (
              <span>
                <Flame size={14} strokeWidth={2} aria-hidden="true" />
                {dish.cal}
              </span>
            )}
          </div>

          {allergyAlerts.length > 0 && (
            <div className="rqv-allergy" role="status">
              <AlertTriangle size={15} strokeWidth={2} />
              <span>
                Lưu ý dị ứng:{' '}
                {allergyAlerts.map(a => `${a.memberName} (${a.allergy})`).join(', ')}
              </span>
            </div>
          )}

          {loading ? (
            <p className="rqv-loading">Đang tải chi tiết nguyên liệu và hướng dẫn…</p>
          ) : (
            <div className="rqv-sections">
              {ingredientLines.length > 0 && (
                <div className="rqv-sec">
                  <h4>Nguyên liệu chính ({ingredientLines.length})</h4>
                  <ul className="rqv-ing-list">
                    {ingredientLines.slice(0, 10).map(item => (
                      <li key={item.key}>{item.text}</li>
                    ))}
                  </ul>
                  {ingredientLines.length > 10 && (
                    <span className="rqv-more-note">
                      +{ingredientLines.length - 10} nguyên liệu khác khi vào bếp
                    </span>
                  )}
                </div>
              )}

              {stepLines.length > 0 && (
                <div className="rqv-sec">
                  <h4>Tóm tắt cách làm ({stepLines.length} bước)</h4>
                  <ol className="rqv-step-list">
                    {stepLines.slice(0, 3).map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          <div className="rqv-actions">
            <button
              type="button"
              className="rqv-btn-secondary"
              onClick={handleAddIngredientsToShopping}
            >
              <ShoppingBasket size={15} strokeWidth={2} />
              <span>Thêm vào Đi chợ</span>
            </button>
            <button
              type="button"
              className="rqv-btn-primary"
              onClick={() => {
                onClose()
                onStartCook(dish.id)
              }}
            >
              <span>Bắt đầu vào bếp</span>
              <ArrowRight size={15} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
