/**
 * @file context/AppContext.jsx
 * @description Kho quản lý trạng thái nghiệp vụ trung tâm (Global Application State) của DailyMeal:
 * bao gồm Bộ sưu tập món đã lưu (`saved`), Danh sách đi chợ (`ingredients`, `checked`),
 * Hồ sơ & thành viên gia đình (`members`, `mealProfile`, `history`) và Trung tâm thông báo (`notifications`).
 */
import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { initialIngredients, familyMembers, initialMealProfile, initialHistory, dishes } from '@/data/dishes'
import { useAuth } from '@/context/AuthContext'

const AppContext = createContext(null)

/** Khóa lưu trữ danh sách thông báo người dùng trong `localStorage`. */
const NOTIF_STORAGE_KEY = 'dm_notifications_v1'

const SEED_NOTIFICATIONS = [
  {
    id: 101,
    category: 'meal',
    title: 'Đến giờ chuẩn bị bữa cơm rồi!',
    message: 'Thực đơn hôm nay có Cá hồi áp chảo sốt bơ chanh và Canh bí đỏ nấu tôm (tổng 35 phút).',
    time: '15 phút trước',
    read: false,
    targetPage: 'cook',
    actionLabel: 'Vào bếp ngay',
  },
  {
    id: 102,
    category: 'shopping',
    title: 'Giỏ đi chợ còn nguyên liệu cần mua',
    message: 'Đừng quên ghé chợ mua Cá hồi phi lê, Bông cải xanh và Tôm tươi cho thực đơn tuần này.',
    time: '1 giờ trước',
    read: false,
    targetPage: 'shopping',
    actionLabel: 'Mở giỏ đi chợ',
  },
  {
    id: 103,
    category: 'fridge',
    title: 'Cảnh báo tủ lạnh: Cứu thực phẩm sắp hết hạn',
    message: 'Trứng gà và Đậu hũ non trong tủ lạnh nên dùng trong 24h tới. Xem ngay gợi ý món ngon!',
    time: '3 giờ trước',
    read: false,
    targetPage: 'shopping',
    actionLabel: 'Cứu tủ lạnh',
  },
  {
    id: 104,
    category: 'family',
    title: 'Cập nhật lưu ý khẩu vị gia đình',
    message: 'Hệ thống đã tự động lọc các món có Đậu phộng để bảo vệ an toàn dị ứng cho Bé Bắp.',
    time: 'Hôm qua',
    read: true,
    targetPage: 'family',
    actionLabel: 'Xem hồ sơ gia đình',
  },
  {
    id: 105,
    category: 'plan',
    title: 'Thực đơn 7 ngày đã cân bằng dinh dưỡng',
    message: 'Thực đơn tuần này đạt 92% mục tiêu cân bằng đạm - rau xanh và giảm mặn cho Ông Nội.',
    time: '2 ngày trước',
    read: true,
    targetPage: 'plan',
    actionLabel: 'Xem thực đơn tuần',
  },
]

/**
 * Đọc danh sách thông báo khởi tạo từ `localStorage`; nếu chưa có thì nạp dữ liệu mẫu `SEED_NOTIFICATIONS`.
 *
 * Đầu vào: Không có.
 * Đầu ra: Array<object> — Danh sách đối tượng thông báo.
 */
function loadInitialNotifications() {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON không hợp lệ
  }
  return SEED_NOTIFICATIONS
}

/**
 * Provider cung cấp dữ liệu và các hàm thao tác nghiệp vụ bữa ăn gia đình cho toàn ứng dụng.
 *
 * Đầu vào:
 *   props ({ children: React.ReactNode }): Cây giao diện con.
 * Đầu ra:
 *   JSX.Element: `AppContext.Provider`.
 */
export function AppProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const [saved, setSaved] = useState(new Set([2, 4]))
  const [ingredients, setIngredients] = useState(initialIngredients)
  const [checked, setChecked] = useState(new Set())
  const [members, setMembers] = useState(familyMembers)
  const [mealProfile, setMealProfile] = useState(initialMealProfile)
  const [history, setHistory] = useState(initialHistory)
  const [notifications, setNotifications] = useState(loadInitialNotifications)

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications))
    } catch {
      // Bỏ qua lỗi đầy bộ nhớ localStorage
    }
  }, [notifications])

  /**
   * Đẩy một thông báo mới vào đầu danh sách thông báo (chỉ hoạt động khi người dùng đã đăng nhập).
   *
   * Đầu vào:
   *   payload ({ category?: string, title: string, message: string, targetPage?: string, actionLabel?: string })
   * Đầu ra:
   *   void
   */
  const pushNotification = useCallback(({ category = 'system', title, message, targetPage = 'home', actionLabel = 'Xem chi tiết' }) => {
    // Ngắt sinh thông báo khi người dùng chưa đăng nhập tài khoản
    if (!isAuthenticated) return
    setNotifications(prev => [
      {
        id: Date.now() + Math.floor(Math.random() * 1000),
        category,
        title,
        message,
        time: 'Vừa xong',
        read: false,
        targetPage,
        actionLabel,
      },
      ...prev,
    ])
  }, [isAuthenticated])

  /** Đánh dấu một thông báo theo `id` sang trạng thái đã đọc (`read = true`). */
  const markNotificationRead = useCallback((id) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)))
  }, [])

  /** Đánh dấu toàn bộ thông báo hiện có sang trạng thái đã đọc. */
  const markAllNotificationsRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  /** Xóa một thông báo cụ thể khỏi danh sách theo `id`. */
  const removeNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  /** Làm trống toàn bộ danh sách thông báo. */
  const clearAllNotifications = useCallback(() => {
    setNotifications([])
  }, [])

  /** Khôi phục lại bộ thông báo nhắc việc mẫu ban đầu. */
  const resetNotifications = useCallback(() => {
    setNotifications(SEED_NOTIFICATIONS)
  }, [])

  /**
   * Thêm hoặc gỡ bỏ một món ăn khỏi Bộ sưu tập yêu thích (`saved`).
   *
   * Đầu vào: id (number) — ID của món ăn cần lưu / bỏ lưu.
   * Đầu ra: void
   */
  const toggleSave = useCallback((id) => {
    setSaved(prev => {
      const next = new Set(prev)
      const isRemoving = next.has(id)
      if (isRemoving) next.delete(id)
      else {
        next.add(id)
        const dish = dishes.find(d => d.id === id)
        if (dish) {
          pushNotification({
            category: 'meal',
            title: `Đã lưu món "${dish.name}"`,
            message: `Món ăn đã được thêm vào Bộ sưu tập yêu thích (${dish.time} • ${dish.cal}).`,
            targetPage: 'saved',
            actionLabel: 'Xem món đã lưu',
          })
        }
      }
      return next
    })
  }, [pushNotification])

  /**
   * Đánh dấu hoặc bỏ đánh dấu trạng thái "Đã mua" cho nguyên liệu tại vị trí `idx` trong giỏ đi chợ.
   *
   * Đầu vào:
   *   idx (number): Chỉ số phần tử trong mảng `ingredients`.
   *   val (boolean): `true` nếu đã mua, `false` nếu chưa mua.
   * Đầu ra: void
   */
  const checkIngredient = useCallback((idx, val) => {
    setChecked(prev => {
      const next = new Set(prev)
      if (val) next.add(idx)
      else next.delete(idx)
      return next
    })
  }, [])

  /**
   * Thêm một nguyên liệu mới vào danh sách đi chợ kèm thông tin quầy chợ từ Backend (nếu có).
   *
   * Đầu vào:
   *   name (string): Tên nguyên liệu.
   *   qty (string, optional): Định lượng cần mua, mặc định `'1 phần'`.
   *   marketStall (string, optional): Tên quầy hàng trả về từ `/api/v1/ingredients`.
   * Đầu ra: void
   */
  const addIngredient = useCallback((name, qty = '1 phần', marketStall) => {
    setIngredients(prev => [...prev, marketStall ? [name, qty, marketStall] : [name, qty]])
    pushNotification({
      category: 'shopping',
      title: 'Đã thêm nguyên liệu vào giỏ đi chợ',
      message: `Đã bổ sung "${name}" (${qty}) vào danh sách cần mua.`,
      targetPage: 'shopping',
      actionLabel: 'Xem giỏ đi chợ',
    })
  }, [pushNotification])

  /**
   * Xóa một nguyên liệu tại vị trí `idx` khỏi giỏ đi chợ và dịch chuyển lại các chỉ mục đã tích chọn.
   *
   * Đầu vào: idx (number) — Chỉ số nguyên liệu cần xóa.
   * Đầu ra: void
   */
  const removeIngredient = useCallback((idx) => {
    setIngredients(prev => prev.filter((_, i) => i !== idx))
    setChecked(prev => {
      const next = new Set()
      prev.forEach(i => { if (i < idx) next.add(i); else if (i > idx) next.add(i - 1) })
      return next
    })
  }, [])

  /** Xóa toàn bộ các nguyên liệu đã được đánh dấu "Đã mua" khỏi danh sách đi chợ. */
  const clearChecked = useCallback(() => {
    setIngredients(prev => prev.filter((_, i) => !checked.has(i)))
    setChecked(new Set())
  }, [checked])

  /**
   * Thêm một thành viên mới vào hồ sơ gia đình và sinh thông báo cập nhật khẩu vị.
   *
   * Đầu vào: data ({ role: string, name: string, age: number, likes: string[], allergies: string[] })
   * Đầu ra: void
   */
  const addMember = useCallback((data) => {
    setMembers(prev => [...prev, { ...data, id: Date.now() }])
    pushNotification({
      category: 'family',
      title: `Đã thêm thành viên ${data.name}`,
      message: 'Hồ sơ khẩu vị và dị ứng của gia đình đã được cập nhật cho thực đơn tuần.',
      targetPage: 'family',
      actionLabel: 'Xem gia đình',
    })
  }, [pushNotification])

  /** Cập nhật thông tin khẩu vị / dị ứng của một thành viên theo `id`. */
  const updateMember = useCallback((id, data) => {
    setMembers(prev => prev.map(m => (m.id === id ? { ...m, ...data } : m)))
  }, [])

  /** Xóa một thành viên khỏi danh sách gia đình theo `id`. */
  const removeMember = useCallback((id) => {
    setMembers(prev => prev.filter(m => m.id !== id))
  }, [])

  /** Cập nhật cấu hình khẩu vị chung của cả nhà (`soft`, `lowSalt`, `noSpicy`, `lowSugar`, `defaultServings`, `excluded`). */
  const updateMealProfile = useCallback((patch) => {
    setMealProfile(prev => ({ ...prev, ...patch }))
  }, [])

  /**
   * Cập nhật trạng thái thực hiện bữa ăn trong lịch sử 7 ngày gần nhất.
   *
   * Đầu vào:
   *   daysAgo (number): Số ngày tính từ hiện tại.
   *   status ('cooked' | 'skipped' | 'swapped'): Trạng thái bữa ăn.
   *   swappedTo (string, optional): Tên món ăn thay thế nếu chọn `'swapped'`.
   * Đầu ra: void
   */
  const setHistoryStatus = useCallback((daysAgo, status, swappedTo) => {
    setHistory(prev =>
      prev.map(h =>
        h.daysAgo === daysAgo
          ? { ...h, status, swappedTo: status === 'swapped' ? swappedTo : undefined }
          : h
      )
    )
  }, [])

  return (
    <AppContext.Provider
      value={{
        saved, toggleSave,
        ingredients, checked, checkIngredient, addIngredient, removeIngredient, clearChecked,
        members, addMember, updateMember, removeMember,
        mealProfile, updateMealProfile,
        history, setHistoryStatus,
        notifications,
        pushNotification,
        markNotificationRead,
        markAllNotificationsRead,
        removeNotification,
        clearAllNotifications,
        resetNotifications,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

/**
 * Hook truy xuất kho dữ liệu nghiệp vụ toàn cục từ `AppContext`.
 *
 * Đầu vào: Không có.
 * Đầu ra: object — Các state và phương thức quản lý món lưu, đi chợ, gia đình và thông báo.
 */
// oxlint-disable-next-line react/only-export-components
export function useApp() {
  return useContext(AppContext)
}
