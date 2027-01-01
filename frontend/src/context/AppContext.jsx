/**
 * @file context/AppContext.jsx
 * @description Lớp điều phối (Facade Provider) kết hợp 2 Context chuyên biệt của DailyMeal:
 *   1. `ShoppingContext` — Tủ lạnh & Danh sách đi chợ
 *   2. `FamilyPlanContext` — Kho công thức, Món yêu thích, Thực đơn tuần, Gia đình & Lịch sử
 *
 * Giữ nguyên hook `useApp()` tương thích ngược cho các trang dùng nhiều nhánh dữ liệu cùng lúc,
 * đồng thời khuyến khích các component độc lập gọi trực tiếp `useShopping()` hoặc `useFamilyPlan()`
 * để tránh re-render toàn cây React.
 */
import { useMemo } from 'react'
import { ShoppingProvider, useShopping } from '@/context/ShoppingContext'
import { FamilyPlanProvider, useFamilyPlan } from '@/context/FamilyPlanContext'

/**
 * Bọc theo đúng thứ tự phụ thuộc một chiều: Shopping → FamilyPlan.
 *
 * @param {{ children: import('react').ReactNode }} props
 * @returns {JSX.Element}
 */
export function AppProvider({ children }) {
  return (
    <ShoppingProvider>
      <FamilyPlanProvider>{children}</FamilyPlanProvider>
    </ShoppingProvider>
  )
}

/**
 * Hook tổng hợp tương thích ngược toàn bộ các trường từ 2 Context chuyên biệt.
 */
// oxlint-disable-next-line react/only-export-components
export function useApp() {
  const shopping = useShopping()
  const familyPlan = useFamilyPlan()

  return useMemo(
    () => ({
      ...familyPlan,
      ...shopping,
    }),
    [familyPlan, shopping]
  )
}
