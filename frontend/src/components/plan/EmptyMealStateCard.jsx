/**
 * @file components/plan/EmptyMealStateCard.jsx
 * @description Thẻ trạng thái trống "Bạn chưa có thực đơn nào..." dùng chung giữa Trang chủ (`HomePage`)
 * và Trang Lên thực đơn (`PlanPage`).
 * Thiết kế đồng bộ phong cách biên tập ảnh thật & xanh rừng – kem ấm của DailyMeal:
 * bên trái là tiêu đề serif, mô tả ngắn và cặp nút hành động; bên phải là ảnh mâm cơm thật kèm nhãn 3 bữa.
 */
import { Plus, Sparkles } from 'lucide-react'
import heroMealPhoto from '@/assets/landing-hero-meal.jpg'
import MealSlotLogo from '@/components/common/MealSlotLogo'

/**
 * Thẻ trạng thái chưa có thực đơn thiết kế chuẩn DailyMeal (ảnh ẩm thực thật + xanh rừng – kem ấm).
 *
 * @param {object} props
 * @param {string} [props.dayLabel='hôm nay'] - Nhãn ngày hiển thị trong tiêu đề & nút gợi ý.
 * @param {string} [props.eyebrow='THỰC ĐƠN GIA ĐÌNH'] - Nhãn nhỏ phía trên tiêu đề.
 * @param {() => void} props.onQuickSuggest - Callback khi bấm nút "Gợi ý nhanh cho ...".
 * @param {() => void} props.onManualPlan - Callback khi bấm nút "+ Tự lên thực đơn".
 */
export default function EmptyMealStateCard({
  dayLabel = 'hôm nay',
  eyebrow = 'THỰC ĐƠN GIA ĐÌNH',
  onQuickSuggest,
  onManualPlan,
}) {
  return (
    <div className="dm-empty-meal-card" role="region" aria-label={`Chưa có thực đơn cho ${dayLabel}`}>
      <div className="dm-empty-meal-copy">
        <span className="dm-empty-meal-eyebrow">{eyebrow}</span>
        <h3 className="dm-empty-meal-title">
          Bạn chưa có thực đơn nào cho {dayLabel}
        </h3>
        <p className="dm-empty-meal-desc">
          Nhận ngay gợi ý mâm cơm chuẩn Việt, cân bằng dinh dưỡng theo khẩu vị gia đình hoặc tự chọn từng món cho Sáng, Trưa, Tối.
        </p>
        <div className="dm-empty-meal-actions">
          <button
            type="button"
            className="dm-empty-btn-primary"
            onClick={onQuickSuggest}
          >
            <Sparkles size={16} strokeWidth={2.2} aria-hidden="true" />
            <span>Gợi ý nhanh cho {dayLabel}</span>
          </button>
          <button
            type="button"
            className="dm-empty-btn-secondary"
            onClick={onManualPlan}
          >
            <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
            <span>Tự lên thực đơn</span>
          </button>
        </div>
      </div>

      {/* Khung ảnh mâm cơm Việt thật đồng bộ nhận diện toàn trang */}
      <div className="dm-empty-photo-wrap" aria-hidden="true">
        <img
          src={heroMealPhoto}
          alt=""
          className="dm-empty-photo"
          loading="lazy"
        />
        <div className="dm-empty-photo-scrim" />
        <div className="dm-empty-photo-pills">
          <span>
            <MealSlotLogo meal="breakfast" size={18} />
            Sáng
          </span>
          <span>
            <MealSlotLogo meal="lunch" size={18} />
            Trưa
          </span>
          <span>
            <MealSlotLogo meal="dinner" size={18} />
            Tối
          </span>
        </div>
      </div>
    </div>
  )
}
