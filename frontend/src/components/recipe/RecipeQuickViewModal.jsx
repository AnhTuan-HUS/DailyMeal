/**
 * @file components/recipe/RecipeQuickViewModal.jsx
 * @description Hộp thoại xem nhanh chi tiết món ăn (ảnh nguyên vẹn 2 lớp, thời gian nấu, năng lượng,
 * cảnh báo dị ứng gia đình và danh sách nguyên liệu chính), kèm nút Lưu yêu thích, Đẩy nguyên liệu
 * sang Đi chợ và "Bắt đầu vào bếp".
 */
import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Heart,
  ShoppingBasket,
  X,
} from 'lucide-react'
import { recipesApi } from '@/services'
import { sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getDishAllergyMatches } from '@/utils/allergies'
import { buildScaledIngredientEntries, getScaledRawIngredients } from '@/utils/servings'
import dishFallback from '@/assets/dish-fallback.svg'

/**
 * Chuẩn hóa danh sách nguyên liệu (có quy đổi theo `targetServings` nếu được truyền từ Lên thực đơn)
 * để hiển thị gọn trong modal xem nhanh.
 *
 * @param {object | null} dish - Đối tượng công thức món ăn.
 * @param {number | null} [targetServings] - Số người ăn cần quy đổi định lượng.
 * @returns {Array<{ key: string, text: string }>}
 */
function formatIngredientLines(dish, targetServings = null) {
  if (!dish) return []
  return buildScaledIngredientEntries(dish, targetServings).map(entry => ({
    key: `ing-${entry.idx}`,
    text: entry.qtyLabel ? `${entry.name} — ${entry.qtyLabel}` : entry.name,
  }))
}

/**
 * Hiển thị modal xem nhanh công thức món ăn trước khi người dùng quyết định vào bếp
 * (hỗ trợ chế độ khách `guestMode` khi xem trước công thức trực tiếp trên LandingPage).
 *
 * @param {{
 *   recipeId: number | null,
 *   initialDish?: object | null,
 *   guestMode?: boolean,
 *   onClose: () => void,
 *   onStartCook: (recipeId: number) => void,
 * }} props
 * @returns {JSX.Element | null}
 */
export default function RecipeQuickViewModal({
  recipeId,
  initialDish = null,
  targetServings = null,
  guestMode = false,
  onClose,
  onStartCook,
}) {
  const toast = useToast()
  const { dishCache, registerDishInCache, saved, toggleSave, addBulkIngredients, members } = useApp()
  const [fetchedRecord, setFetchedRecord] = useState({ id: null, dish: null })
  const [failedImgUrl, setFailedImgUrl] = useState('')

  const cachedOrInitial = recipeId ? dishCache[recipeId] || initialDish : null
  const needsFetch = Boolean(
    recipeId && !(cachedOrInitial?.rawIngredients?.length > 0)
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

  // Khóa cuộn trang nền (background scroll lock) khi mở hộp thoại xem nhanh công thức
  useEffect(() => {
    if (!recipeId || typeof document === 'undefined') return undefined
    const htmlEl = document.documentElement
    const bodyEl = document.body
    const prevHtmlOverflow = htmlEl.style.overflow
    const prevBodyOverflow = bodyEl.style.overflow
    const prevBodyPaddingRight = bodyEl.style.paddingRight

    // Bù trừ độ rộng thanh cuộn để giao diện nền không bị giật ngang khi khóa scroll
    const scrollbarWidth = Math.max(0, window.innerWidth - htmlEl.clientWidth)
    htmlEl.style.overflow = 'hidden'
    bodyEl.style.overflow = 'hidden'
    if (scrollbarWidth > 0) {
      bodyEl.style.paddingRight = `${scrollbarWidth}px`
    }

    return () => {
      htmlEl.style.overflow = prevHtmlOverflow
      bodyEl.style.overflow = prevBodyOverflow
      bodyEl.style.paddingRight = prevBodyPaddingRight
    }
  }, [recipeId])

  const dish = useMemo(() => {
    if (!recipeId) return null
    return (fetchedRecord.id === recipeId ? fetchedRecord.dish : null) || dishCache[recipeId] || initialDish || null
  }, [recipeId, fetchedRecord, dishCache, initialDish])

  if (!recipeId || !dish) return null

  const cleanName = stripDishEmoji(dish.name)
  const isSaved = saved.has(dish.id)
  const ingredientLines = formatIngredientLines(dish, targetServings)
  const allergyAlerts = getDishAllergyMatches(dish, members)
  const rawImgSrc = sanitizeFoodImageUrl(dish.img, dish.id)
  const imgSrc = failedImgUrl === rawImgSrc ? dishFallback : rawImgSrc

  function handleSaveToggle() {
    // Lưu trạng thái dự kiến trước khi gọi `toggleSave` (vì `toggleSave` cập nhật bất đồng bộ, không trả boolean)
    const willSave = !isSaved
    toggleSave(dish.id, dish)
    toast(willSave ? `Đã lưu "${cleanName}" vào món yêu thích` : `Đã bỏ lưu "${cleanName}"`)
  }

  function handleAddIngredientsToShopping() {
    const source = getScaledRawIngredients(dish, targetServings)
    const { addedCount, skippedFromFridge } = addBulkIngredients(source || [])
    const servingsSuffix = targetServings ? ` (cho ${targetServings} người)` : ''
    if (addedCount > 0) {
      toast(
        skippedFromFridge > 0
          ? `Đã thêm ${addedCount} nguyên liệu${servingsSuffix} vào Đi chợ (trừ ${skippedFromFridge} món đã có trong tủ lạnh)`
          : `Đã thêm ${addedCount} nguyên liệu của "${cleanName}"${servingsSuffix} vào Đi chợ`
      )
    } else {
      toast('Nguyên liệu của món này đã có sẵn trong Tủ lạnh hoặc Sổ đi chợ.')
    }
  }

  return (
    <div className="rqv-backdrop" role="presentation">
      <div
        className="rqv-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rqv-dish-title"
      >
        {/* Khung ảnh 2 lớp: nền mờ hài hòa màu món + ảnh chính hiển thị nguyên vẹn 100% không bị cắt xén */}
        <div className="rqv-media">
          <img
            src={imgSrc}
            alt=""
            aria-hidden="true"
            className="rqv-media-bg"
          />
          <img
            src={imgSrc}
            alt={cleanName}
            className="rqv-media-fg"
            onError={() => {
              if (failedImgUrl !== rawImgSrc) setFailedImgUrl(rawImgSrc)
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
            {!guestMode && (
              <button
                type="button"
                className={`rqv-save-btn${isSaved ? ' is-saved' : ''}`}
                onClick={handleSaveToggle}
                aria-label={isSaved ? 'Bỏ lưu món ăn' : 'Lưu món yêu thích'}
                title={isSaved ? 'Đã lưu yêu thích' : 'Lưu món yêu thích'}
              >
                <Heart size={18} strokeWidth={2} fill={isSaved ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>

          <div className="rqv-metrics">
            <span>
              <Clock size={14} strokeWidth={2} aria-hidden="true" />
              {dish.time || 25} phút
            </span>
            {dish.cal && (
              <span>
                <Flame size={14} strokeWidth={2} aria-hidden="true" />
                {dish.cal}
              </span>
            )}
          </div>

          {!guestMode && allergyAlerts.length > 0 && (
            <div className="rqv-allergy" role="status">
              <AlertTriangle size={15} strokeWidth={2} />
              <span>
                Lưu ý dị ứng:{' '}
                {allergyAlerts.map(a => `${a.memberName} (${a.allergy})`).join(', ')}
              </span>
            </div>
          )}

          {loading ? (
            <p className="rqv-loading">Đang tải chi tiết nguyên liệu…</p>
          ) : (
            <div className="rqv-sections">
              {ingredientLines.length > 0 && (
                <div className="rqv-sec">
                  <h4>
                    Nguyên liệu chính ({ingredientLines.length})
                    {targetServings ? ` · cho ${targetServings} người` : ''}
                  </h4>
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
            </div>
          )}

          <div className="rqv-actions">
            {guestMode ? (
              <button
                type="button"
                className="rqv-btn-secondary"
                onClick={onClose}
              >
                <span>Đóng</span>
              </button>
            ) : (
              <button
                type="button"
                className="rqv-btn-secondary"
                onClick={handleAddIngredientsToShopping}
              >
                <ShoppingBasket size={15} strokeWidth={2} />
                <span>Thêm vào Đi chợ</span>
              </button>
            )}
            <button
              type="button"
              className="rqv-btn-primary"
              onClick={() => {
                onClose()
                onStartCook(dish.id)
              }}
            >
              <span>{guestMode ? 'Đăng ký để lên thực đơn' : 'Bắt đầu vào bếp'}</span>
              <ArrowRight size={15} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
