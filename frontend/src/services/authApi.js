/**
 * @file services/authApi.js
 * @description Tầng xử lý nghiệp vụ Tài khoản, Xác thực JWT (Authentication), Hồ sơ cá nhân,
 * Khôi phục mật khẩu OTP qua Email và Phân quyền (RBAC).
 *
 * Kết nối 100% trực tiếp với hệ thống Backend FastAPI + PostgreSQL + Redis (`/api/v1/auth/*`,
 * `/api/v1/users/*`, `/api/v1/roles/*`, `/api/v1/permissions/*`). Không lưu tài khoản giả,
 * không lưu mật khẩu hay sinh mã OTP mock ở phía trình duyệt.
 */
import { http, getAccessToken, setAccessToken, setRefreshToken } from './http'

/** Khóa cache thông tin hiển thị cơ bản (công khai, không nhạy cảm) của phiên JWT hiện tại. */
const USER_CACHE_KEY = 'dm_user_cache'

/** Các khóa cũ từ giai đoạn prototype cần dọn sạch để đảm bảo an toàn bảo mật. */
const LEGACY_KEYS = ['dm_users', 'dm_session', 'dm_reset_otp', 'dm_roles', 'dm_permissions']

/** Danh sách các mã vai trò chuẩn trong hệ thống (khớp với bảng `role` trong PostgreSQL). */
export const ROLES = ['GENERAL_USER', 'CONTENT_EDITOR', 'ADMIN']

/** Nhãn hiển thị tiếng Việt cho từng vai trò người dùng. */
export const ROLE_LABELS = {
  GENERAL_USER: 'Thành viên gia đình',
  CONTENT_EDITOR: 'Biên tập nội dung',
  ADMIN: 'Quản trị viên',
}

/** Tập quyền cốt lõi của ADMIN — không cho phép gỡ bỏ để tránh quản trị viên tự khóa quyền của mình. */
export const LOCKED_ADMIN_PERMS = ['user:manage', 'role:manage', 'permission:manage']

const ALL_UI_PERMS = [
  'recipe:view',
  'plan:manage',
  'shopping:manage',
  'profile:edit',
  'recipe:edit',
  'ingredient:edit',
  'user:manage',
  'role:manage',
  'permission:manage',
]

const BASE_PERMS = ['recipe:view', 'plan:manage', 'shopping:manage', 'profile:edit']

/** Quyền mặc định trên giao diện tương ứng với từng `role_name` trả về từ PostgreSQL. */
const DEFAULT_ROLE_PERMS = {
  GENERAL_USER: BASE_PERMS,
  CONTENT_EDITOR: [...BASE_PERMS, 'recipe:edit', 'ingredient:edit'],
  ADMIN: ALL_UI_PERMS,
}

/** Bảng ánh xạ tên quyền trong PostgreSQL (`permission.permission_name`) sang mã quyền của giao diện Frontend. */
const BACKEND_PERM_MAP = {
  manage_users: ['user:manage', 'role:manage', 'permission:manage'],
  manage_recipes: ['recipe:edit', 'ingredient:edit'],
  view_ingredients: ['recipe:view'],
  view_recipes: ['recipe:view', 'plan:manage'],
  manage_favorites: ['profile:edit'],
  manage_fridge: ['shopping:manage'],
  manage_shopping_list: ['shopping:manage'],
}

/** Xóa sạch mọi khóa lưu trữ cục bộ cũ hoặc thông tin phiên khi đăng xuất / hết hạn token. */
function clearClientSession() {
  setAccessToken('')
  setRefreshToken('')
  try {
    localStorage.removeItem(USER_CACHE_KEY)
    LEGACY_KEYS.forEach(k => localStorage.removeItem(k))
  } catch {
    // Bỏ qua lỗi truy cập Storage
  }
}

/** Ghi cache thông tin hiển thị công khai (tuyệt đối không chứa mật khẩu). */
function writeUserCache(pubUser) {
  try {
    LEGACY_KEYS.forEach(k => localStorage.removeItem(k))
    localStorage.setItem(USER_CACHE_KEY, JSON.stringify(pubUser))
  } catch {
    // Bỏ qua lỗi tràn bộ nhớ trình duyệt
  }
}

/**
 * Chuẩn hóa đối tượng `UserBasicOut` / `UserOut` trả về từ FastAPI sang cấu trúc User thống nhất của Frontend.
 *
 * Đầu vào:
 *   apiUser (object): Dữ liệu người dùng từ PostgreSQL (`user_id`, `user_name`, `email`, `avatar_url`, `role`, `permissions`).
 * Đầu ra:
 *   object: Đối tượng user chuẩn hóa (`id`, `fullName`, `email`, `avatarUrl`, `role`, `permissions`).
 */
function normalizeBackendUser(apiUser) {
  const roleName =
    typeof apiUser?.role === 'string'
      ? apiUser.role
      : apiUser?.role?.role_name || 'GENERAL_USER'

  const mappedPerms = new Set(DEFAULT_ROLE_PERMS[roleName] || BASE_PERMS)
  if (Array.isArray(apiUser?.permissions)) {
    apiUser.permissions.forEach(p => {
      const permCode = typeof p === 'string' ? p : p?.permission_name || p?.name
      if (!permCode) return
      if (BACKEND_PERM_MAP[permCode]) {
        BACKEND_PERM_MAP[permCode].forEach(fePerm => mappedPerms.add(fePerm))
      } else {
        mappedPerms.add(permCode)
      }
    })
  }

  return {
    id: apiUser?.user_id ?? apiUser?.id,
    fullName: apiUser?.user_name ?? apiUser?.fullName ?? 'Người dùng',
    email: apiUser?.email || '',
    avatarUrl: apiUser?.avatar_url ?? apiUser?.avatarUrl ?? '',
    role: roleName,
    permissions: Array.from(mappedPerms),
  }
}

/** Chuyển tập tin ảnh thành chuỗi Data URL phục vụ endpoint JSON `PATCH /users/me` khi cần. */
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh đại diện'))
    reader.readAsDataURL(file)
  })
}

export const PASSWORD_HINT = 'Mật khẩu từ 8-32 ký tự, bao gồm chữ hoa, chữ thường, số và ký tự đặc biệt'
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,32}$/

/**
 * Kiểm tra độ mạnh mật khẩu theo tiêu chuẩn bảo mật (8–32 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt).
 *
 * Đầu vào: rawPassword (string)
 * Đầu ra: string — Chuỗi rỗng `""` nếu hợp lệ, hoặc thông báo lỗi tiếng Việt.
 */
export function validateStrongPassword(rawPassword) {
  const cleaned = (rawPassword || '').trim()
  if (cleaned.length < 8 || cleaned.length > 32) {
    return 'Mật khẩu phải từ 8 đến 32 ký tự (không tính khoảng trắng 2 đầu)'
  }
  if (!/[A-Z]/.test(cleaned)) {
    return 'Mật khẩu phải chứa ít nhất 1 chữ cái in hoa (A-Z)'
  }
  if (!/[a-z]/.test(cleaned)) {
    return 'Mật khẩu phải chứa ít nhất 1 chữ cái thường (a-z)'
  }
  if (!/\d/.test(cleaned)) {
    return 'Mật khẩu phải chứa ít nhất 1 chữ số (0-9)'
  }
  if (!/[!@#$%^&*]/.test(cleaned)) {
    return 'Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt (!@#$%^&*)'
  }
  if (!PASSWORD_REGEX.test(cleaned)) {
    return PASSWORD_HINT
  }
  return ''
}

export const authApi = {
  /**
   * 1. Đăng ký tài khoản mới trực tiếp vào PostgreSQL (`POST /api/v1/auth/register`),
   * sau đó tự động gọi `login()` để nhận JWT Access Token.
   */
  async register({ fullName, email, password }) {
    const cleanName = (fullName || '').trim()
    const mail = (email || '').trim().toLowerCase()
    const cleanPw = (password || '').trim()
    if (cleanName.length < 2) throw new Error('Họ tên phải có ít nhất 2 ký tự')
    const pwErr = validateStrongPassword(cleanPw)
    if (pwErr) throw new Error(pwErr)

    try {
      await http('/auth/register', {
        method: 'POST',
        body: {
          user_name: cleanName,
          email: mail,
          password: cleanPw,
        },
      })
      return await this.login({ email: mail, password: cleanPw })
    } catch (err) {
      if (err?.message === 'Email da duoc su dung') {
        throw new Error('Email này đã được đăng ký')
      }
      throw new Error(err?.message || 'Không thể đăng ký tài khoản')
    }
  },

  /**
   * 2. Đăng nhập xác thực với PostgreSQL và nhận JWT Access Token (`POST /api/v1/auth/login`).
   */
  async login({ email, password }) {
    const mail = (email || '').trim().toLowerCase()
    try {
      const tokenData = await http('/auth/login', {
        method: 'POST',
        body: { email: mail, password },
      })

      if (!tokenData?.access_token) {
        throw new Error('Máy chủ không trả về mã phiên đăng nhập hợp lệ')
      }

      setAccessToken(tokenData.access_token)
      if (tokenData.refresh_token) {
        setRefreshToken(tokenData.refresh_token)
      }

      const pub = normalizeBackendUser(tokenData.user)
      writeUserCache(pub)
      return pub
    } catch (err) {
      if (err?.status === 401) {
        throw new Error('Email hoặc mật khẩu không đúng')
      }
      throw new Error(err?.message || 'Đăng nhập thất bại')
    }
  },

  /**
   * 3. Đăng xuất tài khoản và đưa `jti` của JWT vào Redis Blacklist (`POST /api/v1/auth/logout`).
   */
  async logout() {
    try {
      await http('/auth/logout', { method: 'POST' })
    } catch {
      // Vẫn xóa phiên phía client ngay cả khi token đã hết hạn trên server
    } finally {
      clearClientSession()
    }
  },

  /**
   * 4. Đồng bộ hồ sơ người dùng đang đăng nhập từ PostgreSQL (`GET /api/v1/users/me`).
   */
  async fetchCurrentUser() {
    if (!getAccessToken()) {
      clearClientSession()
      return null
    }
    try {
      const apiUser = await http('/users/me')
      if (apiUser) {
        const pub = normalizeBackendUser(apiUser)
        writeUserCache(pub)
        return pub
      }
      return this.getSession()
    } catch (err) {
      if (err?.status === 401) {
        clearClientSession()
        return null
      }
      return this.getSession()
    }
  },

  /**
   * Khôi phục nhanh thông tin hiển thị người dùng khi F5 trang (bắt buộc phải kèm JWT `dm_access_token`).
   */
  getSession() {
    try {
      LEGACY_KEYS.forEach(k => localStorage.removeItem(k))
      if (!getAccessToken()) {
        localStorage.removeItem(USER_CACHE_KEY)
        return null
      }
      return JSON.parse(localStorage.getItem(USER_CACHE_KEY) || 'null')
    } catch {
      return null
    }
  },

  /**
   * 5. Cập nhật thông tin hồ sơ cá nhân lên PostgreSQL (`PATCH /api/v1/users/me`).
   * Khớp với schema `UserProfileUpdate { user_name, avatar_url }` ở `backend/app/schemas/user.py`.
   */
  async updateProfile(_id, { fullName, avatarUrl }) {
    const payload = {}
    if (fullName !== undefined) {
      const trimmed = fullName.trim()
      if (trimmed.length < 2) throw new Error('Họ tên tối thiểu 2 ký tự')
      payload.user_name = trimmed
    }
    if (avatarUrl !== undefined) {
      payload.avatar_url = avatarUrl
    }

    const apiUser = await http('/users/me', {
      method: 'PATCH',
      body: payload,
    })
    const pub = normalizeBackendUser(apiUser)
    writeUserCache(pub)
    return pub
  },

  /**
   * 6. Tải ảnh đại diện lên máy chủ (`POST /api/v1/users/me/avatar` dạng `multipart/form-data`).
   * Nếu Backend xử lý cập nhật ảnh trực tiếp qua `PATCH /api/v1/users/me` (`UserProfileUpdate.avatar_url`)
   * và chưa tách endpoint `/avatar` riêng (`404`/`405`), tự động chuyển tiếp qua `PATCH /api/v1/users/me`.
   */
  async uploadAvatar(file) {
    const formData = new FormData()
    formData.append('file', file)

    try {
      const res = await http('/users/me/avatar', {
        method: 'POST',
        body: formData,
      })
      if (res && (res.user_id || res.email)) {
        const pub = normalizeBackendUser(res)
        writeUserCache(pub)
        return pub
      }
      if (res?.avatar_url) {
        const current = this.getSession()
        if (current) {
          const next = { ...current, avatarUrl: res.avatar_url }
          writeUserCache(next)
          return next
        }
      }
      return await this.fetchCurrentUser()
    } catch (err) {
      if (err?.status === 404 || err?.status === 405) {
        const dataUrl = await readFileAsDataUrl(file)
        return await this.updateProfile(null, { avatarUrl: dataUrl })
      }
      throw new Error(err?.message || 'Không thể tải ảnh đại diện lên máy chủ')
    }
  },

  /**
   * 7. Đổi mật khẩu tài khoản hiện tại trên PostgreSQL (`PUT /api/v1/users/me/password`).
   * Khớp với schema `ChangePasswordRequest { current_password, new_password }` ở `backend/app/schemas/auth.py`.
   */
  async changePassword(_id, { oldPassword, newPassword }) {
    const cleanedOld = (oldPassword || '').trim()
    const cleanedNew = (newPassword || '').trim()
    if (!cleanedOld) throw new Error('Vui lòng nhập mật khẩu hiện tại')
    const pwErr = validateStrongPassword(cleanedNew)
    if (pwErr) throw new Error(pwErr)

    await http('/users/me/password', {
      method: 'PUT',
      body: {
        current_password: cleanedOld,
        new_password: cleanedNew,
      },
    })
    return true
  },

  /**
   * 8. Bước 1 Khôi phục mật khẩu: Yêu cầu Backend sinh OTP và gửi qua Email (`POST /api/v1/auth/forgot-password`).
   * Khớp với schema `ForgotPasswordRequest { email }` ở `backend/app/schemas/auth.py`.
   */
  async requestPasswordReset(email) {
    const mail = (email || '').trim().toLowerCase()
    await http('/auth/forgot-password', {
      method: 'POST',
      body: { email: mail },
    })
    return { email: mail }
  },

  /**
   * 9. Bước 2 Khôi phục mật khẩu: Xác thực mã OTP 6 chữ số với Backend (`POST /api/v1/auth/verify-otp`).
   */
  async verifyResetOtp(email, otpCode) {
    const mail = (email || '').trim().toLowerCase()
    const code = (otpCode || '').trim()
    await http('/auth/verify-otp', {
      method: 'POST',
      body: { email: mail, reset_code: code },
    })
    return true
  },

  /**
   * 10. Bước 3 Khôi phục mật khẩu: Đặt lại mật khẩu mới trên PostgreSQL (`POST /api/v1/auth/reset-password`).
   * Khớp với schema `ResetPasswordRequest { email, reset_code, new_password }` ở `backend/app/schemas/auth.py`.
   */
  async resetPasswordWithOtp(email, otpCode, newPassword) {
    const mail = (email || '').trim().toLowerCase()
    const code = (otpCode || '').trim()
    const cleanedNew = (newPassword || '').trim()
    const pwErr = validateStrongPassword(cleanedNew)
    if (pwErr) throw new Error(pwErr)

    await http('/auth/reset-password', {
      method: 'POST',
      body: {
        email: mail,
        reset_code: code,
        new_password: cleanedNew,
      },
    })
    return true
  },

  // ---------- Quản trị RBAC (Kết nối trực tiếp /api/v1/permissions, /roles, /users) ----------

  async listPermissions() {
    const data = await http('/permissions')
    const list = Array.isArray(data) ? data : data?.items || []
    return list.map(p => ({
      id: p.permission_id ?? p.id,
      name: p.permission_name || p.name,
      description: p.description || '',
    }))
  },

  async createPermission({ name, description }) {
    const n = (name || '').trim()
    if (!n) throw new Error('Vui lòng nhập mã quyền hạn')
    await http('/permissions', {
      method: 'POST',
      body: { permission_name: n, description: (description || '').trim() },
    })
  },

  async listRoles() {
    const data = await http('/roles')
    const list = Array.isArray(data) ? data : data?.items || []
    const map = { GENERAL_USER: [], CONTENT_EDITOR: [], ADMIN: [] }
    list.forEach(r => {
      if (r?.role_name) {
        map[r.role_name] = Array.isArray(r.permissions)
          ? r.permissions.map(p => (typeof p === 'string' ? p : p.permission_name || p.name))
          : DEFAULT_ROLE_PERMS[r.role_name] || []
      }
    })
    return map
  },

  async setRolePermissions(role, permissions) {
    if (role === 'ADMIN' && !LOCKED_ADMIN_PERMS.every(p => permissions.includes(p))) {
      throw new Error('ADMIN bắt buộc giữ các quyền quản trị cốt lõi')
    }
    const roleIdMap = { ADMIN: 1, CONTENT_EDITOR: 2, GENERAL_USER: 3 }
    await http(`/roles/${roleIdMap[role] || role}/permissions`, {
      method: 'PUT',
      body: { permissions },
    })
  },

  async listUsers() {
    const data = await http('/users')
    const list = Array.isArray(data) ? data : data?.items || []
    return list.map(normalizeBackendUser)
  },

  async assignRole(userId, role) {
    if (!ROLES.includes(role)) throw new Error('Vai trò không hợp lệ')
    const roleIdMap = { ADMIN: 1, CONTENT_EDITOR: 2, GENERAL_USER: 3 }
    await http(`/users/${userId}/role`, {
      method: 'PATCH',
      body: { role_id: roleIdMap[role] },
    })
  },
}
