/**
 * @file context/AuthContext.jsx
 * @description Quản lý trạng thái Xác thực người dùng (Authentication) và Phân quyền (RBAC) toàn cục.
 * Kết nối trực tiếp với `services/authApi.js` để duy trì thông tin người dùng hiện tại (`user`),
 * kiểm soát đóng/mở hộp thoại Đăng nhập - Đăng ký (`authModal`) và kiểm tra quyền hạn (`hasPermission`).
 */
import { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react'
import { authApi } from '@/services/authApi'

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
  const [user, setUser] = useState(() => authApi.getSession())
  const [authModal, setAuthModalState] = useState(() =>
    authApi.getSession() ? null : getAuthModeFromLocation()
  ) // null | 'login' | 'register' | 'forgot'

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
    await authApi.logout()
    setUser(null)
  }, [])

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
