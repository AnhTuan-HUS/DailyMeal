/**
 * @file components/recipe/RecipeCard.jsx
 * @description Thẻ hiển thị tóm tắt một món ăn (Recipe Card) dùng chung tại Trang chủ và trang Khám phá món ăn.
 * Hỗ trợ chế độ `variant="home"` tinh giản (Ảnh + Tên món + Thời gian nấu, bỏ mô tả và chân thẻ thừa).
 */
import { Clock, Heart, Users } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { getFoodFallbackPhoto, sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'

/**
 * Hiển thị ảnh minh họa, nhãn danh mục, thời gian nấu và nút Lưu yêu thích của một món ăn.
 */
export default function RecipeCard({ dish, onShowRecipe, variant = 'default' }) {
  const { saved, toggleSave } = useApp()
  const toast = useToast()
  const isSaved = saved.has(dish.id)
  const cleanName = stripDishEmoji(dish.name)
  const isHomeCompact = variant === 'home'

  function handleSave(e) {
    e.stopPropagation()
    toggleSave(dish.id, dish)
    toast(isSaved ? 'Đã bỏ món khỏi danh sách lưu' : `Đã lưu "${cleanName}" vào món yêu thích`)
  }

  function handleOpen() {
    if (onShowRecipe) onShowRecipe(dish.id)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      handleOpen()
    }
  }

  return (
    <article
      className={`recipe${isHomeCompact ? ' recipe--home' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`Xem công thức ${cleanName}`}
      onClick={handleOpen}
      onKeyDown={handleKeyDown}
    >
      <div className="recipe-img">
        <img
          src={sanitizeFoodImageUrl(dish.img, dish.id)}
          alt={cleanName}
          loading="lazy"
          onError={e => {
            e.currentTarget.onerror = null
            e.currentTarget.src = getFoodFallbackPhoto(dish.id)
          }}
        />
        <span className="pill">{dish.category}</span>
        <button
          type="button"
          className={`heart${isSaved ? ' saved' : ''}`}
          onClick={handleSave}
          aria-label={isSaved ? 'Bỏ lưu món' : 'Lưu món'}
        >
          <Heart size={15} strokeWidth={2.2} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>

      {isHomeCompact ? (
        <div className="recipe-body recipe-body--home">
          <h4 className="recipe-title" title={cleanName}>{cleanName}</h4>
          <div className="recipe-time-only">
            <Clock size={13} strokeWidth={2} aria-hidden="true" />
            <span>{dish.time} phút</span>
          </div>
        </div>
      ) : (
        <div className="recipe-body">
          <div className="recipe-copy">
            <h4 className="recipe-title" title={cleanName}>{cleanName}</h4>
            <p className="recipe-desc">{dish.desc}</p>
          </div>
          <div className="recipe-footer-block">
            <div className="recipe-meta">
              <span>
                <Clock size={13} strokeWidth={2} aria-hidden="true" />
                {dish.time} phút
              </span>
              <span>
                <Users size={13} strokeWidth={2} aria-hidden="true" />
                {dish.servings} người
              </span>
            </div>
            <button
              type="button"
              className="text-link recipe-cta-link"
              onClick={e => {
                e.stopPropagation()
                handleOpen()
              }}
            >
              Xem công thức →
            </button>
          </div>
        </div>
      )}
    </article>
  )
}
