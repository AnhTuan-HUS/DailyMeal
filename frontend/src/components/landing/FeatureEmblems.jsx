/**
 * @file components/landing/FeatureEmblems.jsx
 * @description Bộ 14 biểu tượng nét mảnh đơn sắc (monochrome) thiết kế riêng theo phong cách
 * tối giản của DailyMeal (lưới chuẩn 24×24, nét 1.9px bo tròn, dùng duy nhất màu xanh thương hiệu
 * thông qua `currentColor` để đồng bộ tuyệt đối trên toàn bộ Landing Page).
 */

/* ============================================================
   NHÓM 1: Vì sao nên chọn DailyMeal? (4 tiêu chí cốt lõi)
   ============================================================ */

/**
 * Tiêu chí 1: "Lên thực đơn nhanh chóng" — Tia chớp tối giản thể hiện tốc độ chọn món tức thì.
 */
export function FastMenuEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M13 2.5L4.5 13.5H11.5L10.5 21.5L19.5 10.5H12.5L13 2.5Z" />
    </svg>
  )
}

/**
 * Tiêu chí 2: "Tùy chỉnh món ăn linh hoạt" — Hai vòng cung xoay đổi món mượt mà.
 */
export function FlexibleSwapEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M20 11A8.1 8.1 0 0 0 6.2 5.9L4 8" />
      <path d="M4 4V8H8" />
      <path d="M4 13A8.1 8.1 0 0 0 17.8 18.1L20 16" />
      <path d="M20 20V16H16" />
    </svg>
  )
}

/**
 * Tiêu chí 3: "Cân bằng dinh dưỡng gia đình" — Chiếc lá xanh tươi tối giản biểu trưng cho dinh dưỡng hài hòa.
 */
export function BalancedNutritionEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M5 19C5 10.5 11.2 4.5 19.5 4.5C19.5 12.8 13.5 19 5 19Z" />
      <path d="M4.5 19.5L13.5 10.5" />
    </svg>
  )
}

/**
 * Tiêu chí 4: "Làm mới thực đơn mỗi ngày" — Lịch thực đơn 7 ngày gọn gàng có dấu tích xác nhận.
 */
export function FreshWeeklyMenuEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="3.5" y="4.5" width="17" height="16" rx="3" />
      <path d="M8 2.5V6" />
      <path d="M16 2.5V6" />
      <path d="M3.5 9.5H20.5" />
      <path d="M9.2 14.8L11.2 16.8L15.2 12.8" />
    </svg>
  )
}

/* ============================================================
   NHÓM 2: Giải pháp cho mọi bữa ăn (3 nhóm đối tượng)
   ============================================================ */

/**
 * Đối tượng 1: "Người nội trợ" — Ngôi nhà ấm cúng tối giản.
 */
export function AudienceHomemakerEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3.5 10.5L12 3.5L20.5 10.5" />
      <path d="M5.5 9.5V19C5.5 19.8 6.2 20.5 7 20.5H17C17.8 20.5 18.5 19.8 18.5 19V9.5" />
      <path d="M9.8 20.5V15C9.8 14.3 10.3 13.8 11 13.8H13C13.7 13.8 14.2 14.3 14.2 15V20.5" />
    </svg>
  )
}

/**
 * Đối tượng 2: "Sinh viên" — Mũ cử nhân tối giản sắc nét (chuẩn hóa tỷ lệ đồng đều 17×16).
 */
export function AudienceStudentEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3 9.2L12 4.5L21 9.2L12 13.9L3 9.2Z" />
      <path d="M6.5 11.4V16.4C6.5 18.1 9 19.5 12 19.5C15 19.5 17.5 18.1 17.5 16.4V11.4" />
      <path d="M20.5 9.8V16" />
    </svg>
  )
}

/**
 * Đối tượng 3: "Người bận rộn" — Cặp công sở gọn gàng.
 */
export function AudienceOfficeEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="3.5" y="7.5" width="17" height="12.5" rx="2.5" />
      <path d="M8.5 7.5V5.5C8.5 4.7 9.2 4 10 4H14C14.8 4 15.5 4.7 15.5 5.5V7.5" />
      <path d="M3.5 12.5H20.5" />
      <path d="M10.5 12.5V14H13.5V12.5" />
    </svg>
  )
}

/* ============================================================
   NHÓM 3: Quy trình 4 bước đơn giản
   ============================================================ */

/**
 * Bước 1: "Mở ứng dụng" — Thanh tùy chỉnh khẩu vị, thành viên và nguyên liệu cần tránh.
 */
export function StepOpenAppEmblem({ size = 25, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M4 7H9" />
      <path d="M13 7H20" />
      <circle cx="11" cy="7" r="2" />
      <path d="M4 12H14" />
      <path d="M18 12H20" />
      <circle cx="16" cy="12" r="2" />
      <path d="M4 17H7" />
      <path d="M11 17H20" />
      <circle cx="9" cy="17" r="2" />
    </svg>
  )
}

/**
 * Bước 2: "Nhận mâm cơm gợi ý" — Khay mâm cơm nắp đậy tinh tế.
 */
export function StepMealTrayEmblem({ size = 25, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 6.5V4.5" />
      <path d="M10.5 4.5H13.5" />
      <path d="M4.5 16.5C4.5 11.8 7.9 8.2 12 8.2C16.1 8.2 19.5 11.8 19.5 16.5" />
      <path d="M3 16.5H21" />
      <path d="M6 19.5H18" />
    </svg>
  )
}

/**
 * Bước 3: "Đổi món nếu cần" — Mũi tên đảo chiều linh hoạt một chạm.
 */
export function StepSwapDishEmblem({ size = 25, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M5 8.5H18.5" />
      <path d="M15.5 5.5L18.5 8.5L15.5 11.5" />
      <path d="M19 15.5H5.5" />
      <path d="M8.5 12.5L5.5 15.5L8.5 18.5" />
    </svg>
  )
}

/**
 * Bước 4: "Chốt mâm" — Vòng tròn dấu tích xác nhận gọn gàng.
 */
export function StepConfirmMealEmblem({ size = 25, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.2L10.9 14.6L15.8 9.6" />
    </svg>
  )
}

/* ============================================================
   NHÓM 4: Gợi ý thông minh, phù hợp với bạn (3 điểm nhấn — chuẩn hóa cùng kích thước thị giác)
   ============================================================ */

/**
 * Điểm nhấn 1: "Thực đơn phong phú, dễ nấu tại nhà" — Sổ tay công thức mở tinh gọn.
 */
export function FeatureRecipeBookEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 6C9.8 4.4 6.8 4 3.5 4.8V18.8C6.8 18 9.8 18.4 12 20" />
      <path d="M12 6C14.2 4.4 17.2 4 20.5 4.8V18.8C17.2 18 14.2 18.4 12 20" />
      <path d="M12 6V20" />
    </svg>
  )
}

/**
 * Điểm nhấn 2: "Cân bằng dinh dưỡng (mặn – canh – rau)" & cảnh báo dị ứng — Khiên bảo vệ an toàn.
 */
export function FeatureNutritionShieldEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 3.2L19.8 6.2V11.8C19.8 16.4 16.5 19.6 12 21.2C7.5 19.6 4.2 16.4 4.2 11.8V6.2L12 3.2Z" />
      <path d="M9 12.2L11 14.2L15.2 10" />
    </svg>
  )
}

/**
 * Điểm nhấn 3: "Danh sách đi chợ thông minh theo quầy" — Túi đi chợ tối giản thân thiện.
 */
export function FeatureSmartCartEmblem({ size = 26, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M6 7.4L7.8 4H16.2L18 7.4" />
      <rect x="3.8" y="7.4" width="16.4" height="12.8" rx="3" />
      <path d="M9 11.2C9 12.9 10.3 14.2 12 14.2C13.7 14.2 15 12.9 15 11.2" />
    </svg>
  )
}
