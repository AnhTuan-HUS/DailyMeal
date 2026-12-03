/**
 * @file context/AuthContext.jsx
 * @description Quản lý trạng thái Xác thực người dùng (Authentication) và Phân quyền (RBAC) toàn cục.
 * Kết nối trực tiếp với `services/authApi.js` để duy trì thông tin người dùng hiện tại (`user`),
 * kiểm soát đóng/mở hộp thoại Đăng nhập - Đăng ký (`authModal`) và kiểm tra quyền hạn (`hasPermission`).
 */
import { createContext, useContext, useState, useCallback, useMemo } from 'react'
import { authApi } from '@/services/authApi'

const AuthContext = createContext(null)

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
  const [authModal, setAuthModal] = useState(null) // null | 'login' | 'register'

  /**
   * Thực hiện đăng nhập người dùng, lưu thông tin vào state toàn cục và đóng hộp thoại Auth.
   *
   * Đầu vào: creds ({ email: string, password: string }) — Thông tin đăng nhập.
   * Đầu ra: Promise<object> — Thông tin người dùng vừa đăng nhập.
   */
  const login = useCallback(async creds => {
    const u = await authApi.login(creds)
    setUser(u)
    setAuthModal(null)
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
    setAuthModal(null)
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
    authModal, openAuth: setAuthModal, closeAuth: () => setAuthModal(null),
  }), [user, login, register, logout, refreshUser, hasPermission, authModal])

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
