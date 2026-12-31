/**
 * @file context/AuthContext.jsx
 * @description Quản lý trạng thái Xác thực người dùng (Authentication) và Phân quyền (RBAC) toàn cục.
 * Kết nối trực tiếp với `services/authApi.js` để duy trì thông tin người dùng hiện tại (`user`),
 * kiểm soát đóng/mở hộp thoại Đăng nhập - Đăng ký (`authModal`) và kiểm tra quyền hạn (`hasPermission`).
 */
import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { authApi } from '@/services/authApi'
import { TOKEN_KEY, getAccessToken, getJwtExpirationMs, isJwtExpired } from '@/services/http'
import { useToast } from '@/context/ToastContext'
import { clearUserScopedStorage } from '@/utils/userStorage'

/** Giới hạn tối đa của `setTimeout` 32-bit trên trình duyệt (~24,8 ngày). */
const MAX_TIMEOUT_MS = 2147483647

const AuthContext = createContext(null)

/** Ánh xạ hai chiều giữa chế độ màn hình xác thực và đường dẫn URL để giữ nguyên trang khi tải lại (F5). */
const AUTH_MODE_TO_PATH = {
  login: '/login',
  register: '/register',
  forgot: '/forgot-password',
}
const AUTH_PATH_TO_MODE = {
  '/login': 'login',
  '/register': 'register',
  '/forgot-password': 'forgot',
}

/** Đọc chế độ màn hình xác thực từ đường dẫn hiện tại của trình duyệt. */
function getAuthModeFromLocation() {
  const cleanPath = (window.location.pathname.replace(/\/+$/, '') || '/').toLowerCase()
  return AUTH_PATH_TO_MODE[cleanPath] || null
}

/**
 * Provider quản lý phiên đăng nhập và phân phối các hàm xác thực cho toàn bộ cây Component.
 *
 * Đầu vào:
 *   props ({ children: React.ReactNode }): Các thành phần giao diện con.
 * Đầu ra:
 *   JSX.Element: `AuthContext.Provider`.
 */
export function AuthProvider({ children }) {
  const toast = useToast()
  const [user, setUser] = useState(() => authApi.getSession())
  const [authModal, setAuthModalState] = useState(() =>
    authApi.getSession() ? null : getAuthModeFromLocation()
  ) // null | 'login' | 'register' | 'forgot'

  // Lưu tham chiếu user hiện tại & cờ chống gọi đăng xuất hết hạn trùng lặp khi nhiều request cùng trả 401
  const userRef = useRef(user)
  const expiringRef = useRef(false)
  useEffect(() => {
    userRef.current = user
    if (user) expiringRef.current = false
  }, [user])

  /** Mở màn hình Đăng nhập / Đăng ký / Quên mật khẩu và đồng bộ đường dẫn URL tương ứng. */
  const openAuth = useCallback(mode => {
    const resolved = AUTH_MODE_TO_PATH[mode] ? mode : null
    setAuthModalState(resolved)
    if (resolved) {
      const targetPath = AUTH_MODE_TO_PATH[resolved]
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath)
      }
    }
  }, [])

  /** Đóng màn hình xác thực và trả đường dẫn URL về `/` nếu đang đứng ở route xác thực. */
  const closeAuth = useCallback(() => {
    setAuthModalState(null)
    if (getAuthModeFromLocation()) {
      window.history.pushState({}, '', '/')
    }
  }, [])

  /**
   * Tự động đăng xuất sạch sẽ khi JWT Access Token hết hạn (đồng bộ mốc `exp` 24h của Backend)
   * hoặc bị server thu hồi (HTTP 401).
   *
   * @param {string} [noticeMessage] - Thông báo hiển thị cho người dùng biết lý do đăng xuất.
   * @param {{ openLogin?: boolean, showToast?: boolean }} [options] - Tùy chọn mở form đăng nhập và hiện toast.
   */
  const forceExpireSession = useCallback(
    (
      noticeMessage = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      { openLogin = true, showToast = true } = {}
    ) => {
      if (expiringRef.current) return
      expiringRef.current = true
      // Chỉ xóa token & cache phiên (giữ nguyên dữ liệu đã cô lập theo user_id để khi đăng nhập lại không mất thực đơn tuần)
      authApi.clearLocalSession()
      setUser(null)
      if (openLogin) openAuth('login')
      if (showToast && noticeMessage) toast(noticeMessage)
    },
    [openAuth, toast]
  )

  // Đồng bộ trạng thái màn hình xác thực khi người dùng bấm nút Back / Forward trên trình duyệt
  useEffect(() => {
    function handlePopState() {
      if (!authApi.getSession()) {
        setAuthModalState(getAuthModeFromLocation())
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // 1. Xác thực lại phiên JWT với Backend lúc khởi động & lắng nghe sự kiện hết hạn toàn cục (HTTP 401 / đa tab)
  useEffect(() => {
    let active = true
    if (authApi.getSession()) {
      authApi
        .fetchCurrentUser()
        .then(fresh => {
          if (!active) return
          if (!fresh) {
            forceExpireSession('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', {
              openLogin: false,
              showToast: true,
            })
            return
          }
          setUser(fresh)
        })
        .catch(() => {
          // Giữ nguyên trạng thái hiện tại nếu mất mạng tạm thời
        })
    }

    function handleSessionExpired() {
      forceExpireSession('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', {
        openLogin: true,
        showToast: true,
      })
    }

    // Đồng bộ tự đăng xuất ngay sang các tab DailyMeal khác khi token bị xóa ở 1 tab
    function handleStorageChange(e) {
      if (e.key === TOKEN_KEY && !e.newValue && userRef.current) {
        authApi.clearLocalSession()
        setUser(null)
      }
    }

    window.addEventListener('dm:session-expired', handleSessionExpired)
    window.addEventListener('storage', handleStorageChange)
    return () => {
      active = false
      window.removeEventListener('dm:session-expired', handleSessionExpired)
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [forceExpireSession])

  // 2. Hẹn giờ tự động đăng xuất đúng thời điểm `exp` của JWT (24h theo Backend) & kiểm tra ngay khi quay lại tab
  useEffect(() => {
    if (!user) return undefined

    let timerId = null

    const checkOrScheduleExpiry = () => {
      const token = getAccessToken()
      if (!token || isJwtExpired(token)) {
        forceExpireSession('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', {
          openLogin: true,
          showToast: true,
        })
        return
      }

      const expMs = getJwtExpirationMs(token)
      if (expMs === null) return

      const remainingMs = expMs - Date.now()
      if (remainingMs <= 0) {
        forceExpireSession('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', {
          openLogin: true,
          showToast: true,
        })
        return
      }

      if (timerId) clearTimeout(timerId)
      timerId = setTimeout(checkOrScheduleExpiry, Math.min(remainingMs, MAX_TIMEOUT_MS))
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkOrScheduleExpiry()
      }
    }

    checkOrScheduleExpiry()
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)

    return () => {
      if (timerId) clearTimeout(timerId)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
    }
  }, [user, forceExpireSession])

  /**
   * Thực hiện đăng nhập người dùng, lưu thông tin vào state toàn cục và đóng hộp thoại Auth.
   *
   * Đầu vào: creds ({ email: string, password: string }) — Thông tin đăng nhập.
   * Đầu ra: Promise<object> — Thông tin người dùng vừa đăng nhập.
   */
  const login = useCallback(async creds => {
    const u = await authApi.login(creds)
    setUser(u)
    setAuthModalState(null)
    if (getAuthModeFromLocation()) {
      window.history.replaceState({}, '', '/')
    }
    return u
  }, [])

  /**
   * Đăng ký tài khoản mới, tự động đăng nhập và đóng hộp thoại Auth.
   *
   * Đầu vào: data ({ fullName: string, email: string, password: string }) — Dữ liệu đăng ký.
   * Đầu ra: Promise<object> — Thông tin người dùng mới tạo.
   */
  const register = useCallback(async data => {
    const u = await authApi.register(data)
    setUser(u)
    setAuthModalState(null)
    // Thông báo cho AppContext làm trống kế hoạch thực đơn cũ khi vừa đăng ký tài khoản mới
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dm:new-account-registered'))
    }
    if (getAuthModeFromLocation()) {
      window.history.replaceState({}, '', '/')
    }
    return u
  }, [])

  /**
   * Đăng xuất tài khoản hiện tại, thu hồi phiên trên `authApi` và đặt lại `user = null`.
   *
   * Đầu vào: Không có.
   * Đầu ra: Promise<void>
   */
  const logout = useCallback(async () => {
    const prevUser = user
    try {
      await authApi.logout()
    } finally {
      clearUserScopedStorage(prevUser)
      setUser(null)
    }
  }, [user])

  /**
   * Đồng bộ lại thông tin người dùng mới nhất từ Server (`GET /api/v1/users/me`) hoặc phiên lưu trữ.
   *
   * Đầu vào: Không có.
   * Đầu ra: Promise<void>
   */
  const refreshUser = useCallback(async () => {
    const fresh = await authApi.fetchCurrentUser()
    setUser(fresh)
  }, [])

  /**
   * Kiểm tra người dùng hiện tại có sở hữu mã quyền `p` hay không.
   *
   * Đầu vào: p (string) — Mã quyền cần kiểm tra (VD: `'ingredient:edit'`, `'user:manage'`).
   * Đầu ra: boolean — `true` nếu có quyền, ngược lại `false`.
   */
  const hasPermission = useCallback(p => !!user?.permissions?.includes(p), [user])

  const value = useMemo(() => ({
    user, isAuthenticated: !!user, login, register, logout, refreshUser, hasPermission,
    authModal, openAuth, closeAuth,
  }), [user, login, register, logout, refreshUser, hasPermission, authModal, openAuth, closeAuth])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/**
 * Hook truy xuất trạng thái đăng nhập và các phương thức xác thực từ `AuthContext`.
 *
 * Đầu vào: Không có.
 * Đầu ra: object — `{ user, isAuthenticated, login, register, logout, refreshUser, hasPermission, authModal, openAuth, closeAuth }`.
 */
// oxlint-disable-next-line react/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
