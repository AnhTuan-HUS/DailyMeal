/**
 * @file components/recipe/RecipeCard.jsx
 * @description Thẻ hiển thị tóm tắt một món ăn (Recipe Card) dùng chung tại Trang chủ và trang Khám phá món ăn.
 * Cho phép lưu/bỏ lưu món yêu thích (nút trái tim) và mở xem chi tiết cách chế biến.
 */
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import dishFallback from '@/assets/dish-fallback.svg'

/**
 * Hiển thị ảnh minh họa, nhãn danh mục, thời gian nấu, khẩu phần và nút Lưu yêu thích của một món ăn.
 *
 * Đầu vào:
 *   props ({ dish: object, onShowRecipe: (dishId: number) => void }):
 *     - dish: Đối tượng món ăn (`id`, `name`, `category`, `time`, `servings`, `img`, `desc`).
 *     - onShowRecipe: Hàm callback mở trang Vào bếp với công thức của món ăn được chọn.
 * Đầu ra:
 *   JSX.Element: Phần tử `<article className="recipe">`.
 */
export default function RecipeCard({ dish, onShowRecipe }) {
  const { saved, toggleSave } = useApp()
  const toast = useToast()
  const isSaved = saved.has(dish.id)

  /**
   * Đảo trạng thái lưu món yêu thích và ngăn sự kiện nổi bọt (propagation) lên thẻ cha.
   *
   * Đầu vào: e (React.MouseEvent) — Sự kiện click chuột.
   * Đầu ra: void
   */
  function handleSave(e) {
    e.stopPropagation()
    toggleSave(dish.id, dish)
    toast(isSaved ? 'Đã bỏ món khỏi danh sách lưu' : `Đã lưu "${dish.name}" vào món yêu thích`)
  }

  return (
    <article className="recipe">
      <div className="recipe-img">
        <img
          src={dish.img}
          alt={dish.name}
          loading="lazy"
          onError={e => {
            e.currentTarget.onerror = null
            e.currentTarget.src = dishFallback
          }}
        />
        <span className="pill">{dish.category}</span>
        <button
          className={`heart${isSaved ? ' saved' : ''}`}
          onClick={handleSave}
          aria-label="Lưu món"
        >
          {isSaved ? '♥' : '♡'}
        </button>
      </div>
      <div className="recipe-body">
        <h4 className="recipe-title">{dish.name}</h4>
        <p className="recipe-desc">{dish.desc}</p>
        <div className="recipe-meta">
          <span>◷ {dish.time} phút</span>
          <span>♧ {dish.servings} người</span>
        </div>
        <button
          className="text-link"
          style={{ padding: '12px 0 0', display: 'block' }}
          onClick={() => onShowRecipe && onShowRecipe(dish.id)}
        >
          Xem công thức →
        </button>
      </div>
    </article>
  )
}
