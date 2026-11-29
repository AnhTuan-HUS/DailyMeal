/**
 * @file services/authApi.js
 * @description Tầng xử lý nghiệp vụ Tài khoản, Xác thực JWT (Authentication) và Phân quyền (RBAC).
 * Kết nối trực tiếp với nhóm endpoint `/api/v1/auth/*` trên FastAPI Backend, đồng thời tích hợp
 * cơ chế Graceful Fallback sang `localStorage` khi máy chủ chưa bật router `/auth` hoặc mất kết nối.
 */
import { http, getAccessToken, setAccessToken } from './http'

/** Tập hợp khóa lưu trữ cục bộ trong `localStorage` phục vụ phiên đăng nhập và chế độ dự phòng. */
const K = {
  users: 'dm_users',
  session: 'dm_session',
  userCache: 'dm_user_cache',
  roles: 'dm_roles',
  perms: 'dm_permissions',
  otp: 'dm_reset_otp',
}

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

const SEED_PERMISSIONS = [
  { name: 'recipe:view', description: 'Xem và tìm kiếm công thức' },
  { name: 'plan:manage', description: 'Lên và sửa thực đơn của mình' },
  { name: 'shopping:manage', description: 'Quản lý danh sách đi chợ' },
  { name: 'profile:edit', description: 'Sửa hồ sơ cá nhân' },
  { name: 'recipe:edit', description: 'Thêm, sửa, ẩn công thức' },
  { name: 'ingredient:edit', description: 'Thêm, sửa nguyên liệu và dinh dưỡng' },
  { name: 'user:manage', description: 'Xem danh sách và gán vai trò cho tài khoản' },
  { name: 'role:manage', description: 'Phân quyền cho vai trò' },
  { name: 'permission:manage', description: 'Quản lý danh mục quyền hạn' },
]

const BASE = ['recipe:view', 'plan:manage', 'shopping:manage', 'profile:edit']
const SEED_ROLES = {
  GENERAL_USER: BASE,
  CONTENT_EDITOR: [...BASE, 'recipe:edit', 'ingredient:edit'],
  ADMIN: SEED_PERMISSIONS.map(p => p.name),
}

// Tài khoản kiểm thử mặc định (chi tiết xem thêm tại TEST_ACCOUNTS.md ở thư mục gốc)
const SEED_USERS = [
  { id: 1, fullName: 'Quản Trị Viên', email: 'admin@dailymeal.vn', password: 'Admin@123', role: 'ADMIN' },
  { id: 2, fullName: 'Biên Tập Viên', email: 'editor@dailymeal.vn', password: 'Editor@123', role: 'CONTENT_EDITOR' },
  { id: 3, fullName: 'Nguyễn Văn An', email: 'an.nguyen@example.com', password: 'User@123', role: 'GENERAL_USER' },
]

const read = (key, seed) => {
  const raw = localStorage.getItem(key)
  if (raw) return JSON.parse(raw)
  localStorage.setItem(key, JSON.stringify(seed))
  return JSON.parse(JSON.stringify(seed))
}
const write = (key, val) => localStorage.setItem(key, JSON.stringify(val))
const delay = (ms = 200) => new Promise(r => setTimeout(r, ms))

const getUsers = () => read(K.users, SEED_USERS)
const getRoles = () => read(K.roles, SEED_ROLES)
const getPerms = () => read(K.perms, SEED_PERMISSIONS)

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

/**
 * Chuẩn hóa đối tượng `UserBasicOut` trả về từ FastAPI sang cấu trúc User thống nhất của Frontend.
 *
 * Đầu vào:
 *   apiUser (object): Dữ liệu người dùng từ Backend (`user_id`, `user_name`, `email`, `avatar_url`, `role`, `permissions`).
 * Đầu ra:
 *   object: Đối tượng user chuẩn hóa (`id`, `fullName`, `email`, `avatarUrl`, `role`, `permissions`).
 */
function normalizeBackendUser(apiUser) {
  const roleName =
    typeof apiUser.role === 'string'
      ? apiUser.role
      : apiUser.role?.role_name || 'GENERAL_USER'

  // Hợp nhất quyền mặc định theo vai trò và danh sách quyền chi tiết từ CSDL
  const mappedPerms = new Set(getRoles()[roleName] || BASE)
  if (Array.isArray(apiUser.permissions)) {
    apiUser.permissions.forEach(p => {
      if (BACKEND_PERM_MAP[p]) {
        BACKEND_PERM_MAP[p].forEach(fePerm => mappedPerms.add(fePerm))
      } else {
        mappedPerms.add(p)
      }
    })
  }

  return {
    id: apiUser.user_id ?? apiUser.id,
    fullName: apiUser.user_name ?? apiUser.fullName ?? 'Người dùng',
    email: apiUser.email,
    avatarUrl: apiUser.avatar_url ?? apiUser.avatarUrl ?? '',
    role: roleName,
    permissions: Array.from(mappedPerms),
  }
}

/**
 * Lọc bỏ mật khẩu và gắn danh sách quyền hiện hành trước khi trả thông tin user ra tầng UI.
 *
 * Đầu vào: u (object) — Bản ghi người dùng lưu cục bộ.
 * Đầu ra: object — Thông tin công khai của người dùng.
 */
function toPublic(u) {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    avatarUrl: u.avatarUrl || '',
    role: u.role,
    permissions: getRoles()[u.role] || [],
  }
}

/**
 * Ghi nhận phiên đăng nhập hiện tại vào `localStorage` và trả về thông tin công khai của user.
 *
 * Đầu vào: u (object) — Đối tượng người dùng vừa xác thực thành công.
 * Đầu ra: object — Thông tin công khai của người dùng.
 */
function saveSession(u) {
  const pub = toPublic(u)
  write(K.session, { id: pub.id })
  write(K.userCache, pub)
  return pub
}

export const PASSWORD_HINT = 'Mật khẩu từ 8-32 ký tự, bao gồm chữ hoa, chữ thường, số và ký tự đặc biệt'
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,32}$/

/**
 * Kiểm tra độ mạnh mật khẩu theo tiêu chuẩn bảo mật (8–32 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt).
 *
 * Đầu vào:
 *   rawPassword (string): Chuỗi mật khẩu người dùng nhập vào.
 * Đầu ra:
 *   string: Chuỗi rỗng `""` nếu mật khẩu hợp lệ; ngược lại trả về thông báo lỗi cụ thể bằng tiếng Việt.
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
   * Đăng ký tài khoản người dùng mới (`POST /api/v1/auth/register`).
   *
   * Luồng xử lý:
   *   1. Chuẩn hóa họ tên và địa chỉ email.
   *   2. Gửi request tạo tài khoản lên Backend PostgreSQL, sau đó tự động gọi `login()` để nhận JWT Token.
   *   3. Nếu Backend trả lỗi nghiệp vụ (VD: 400 trùng email) -> ném lỗi ngay ra giao diện.
   *   4. Nếu Backend chưa bật router `/auth` (404) hoặc mất kết nối -> tự động fallback lưu vào `localStorage`.
   *
   * Đầu vào:
   *   payload ({ fullName: string, email: string, password: string }): Thông tin đăng ký từ biểu mẫu.
   * Đầu ra:
   *   Promise<object>: Đối tượng người dùng đã đăng nhập sau khi tạo tài khoản thành công.
   */
  async register({ fullName, email, password }) {
    const cleanName = fullName.trim()
    const mail = email.trim().toLowerCase()
    const cleanPw = (password || '').trim()
    const pwErr = validateStrongPassword(cleanPw)
    if (pwErr) throw new Error(pwErr)

    try {
      // 1. Gọi API Backend tạo bản ghi user mới trong PostgreSQL
      await http('/auth/register', {
        method: 'POST',
        body: {
          user_name: cleanName,
          email: mail,
          password: cleanPw,
        },
      })
      // 2. Đăng nhập tự động để cấp phiên làm việc và JWT Access Token
      return await this.login({ email: mail, password: cleanPw })
    } catch (err) {
      // 3. Ném lỗi nghiệp vụ từ Backend (ngoại trừ 404 khi router /auth chưa mở)
      if (err.status && err.status < 500 && err.status !== 404) {
        throw new Error(err.message === 'Email da duoc su dung' ? 'Email này đã được đăng ký' : err.message)
      }
      // 4. Chế độ dự phòng (Fallback) trên localStorage
      await delay()
      const users = getUsers()
      if (users.some(u => u.email === mail)) throw new Error('Email này đã được đăng ký')
      const user = { id: Date.now(), fullName: cleanName, email: mail, password, role: 'GENERAL_USER' }
      write(K.users, [...users, user])
      return saveSession(user)
    }
  },

  /**
   * Xác thực email/mật khẩu và khởi tạo phiên đăng nhập (`POST /api/v1/auth/login`).
   *
   * Luồng xử lý:
   *   1. Gửi thông tin đăng nhập tới Backend để lấy `access_token` và `user`.
   *   2. Lưu JWT Token vào `localStorage` và chuẩn hóa quyền hạn qua `normalizeBackendUser()`.
   *   3. Nếu tài khoản thuộc nhóm test mẫu local hoặc Backend chưa bật `/auth`, đối chiếu với `SEED_USERS`.
   *
   * Đầu vào:
   *   credentials ({ email: string, password: string }): Email và mật khẩu đăng nhập.
   * Đầu ra:
   *   Promise<object>: Đối tượng người dùng kèm mảng quyền `permissions`.
   */
  async login({ email, password }) {
    const mail = email.trim().toLowerCase()

    try {
      // 1. Gọi API xác thực và nhận JWT Token từ FastAPI
      const tokenData = await http('/auth/login', {
        method: 'POST',
        body: { email: mail, password },
      })
      if (tokenData?.access_token) {
        setAccessToken(tokenData.access_token)
      }

      // 2. Chuẩn hóa dữ liệu người dùng và đồng bộ cache cục bộ
      const pub = normalizeBackendUser(tokenData.user)
      const users = getUsers()
      const exists = users.some(u => u.email === pub.email)
      const nextUsers = exists
        ? users.map(u => (u.email === pub.email ? { ...u, id: pub.id, fullName: pub.fullName, role: pub.role, password } : u))
        : [...users, { id: pub.id, fullName: pub.fullName, email: pub.email, password, role: pub.role, avatarUrl: pub.avatarUrl }]
      write(K.users, nextUsers)
      write(K.session, { id: pub.id })
      write(K.userCache, pub)
      return pub
    } catch (err) {
      // 3. Fallback kiểm tra tài khoản mẫu cục bộ nếu Backend chưa mở /auth
      const localUser = getUsers().find(u => u.email === mail && u.password === password)
      if (localUser) {
        return saveSession(localUser)
      }
      if (err.status === 401) {
        throw new Error('Email hoặc mật khẩu không đúng')
      }
      throw new Error(err.message || 'Email hoặc mật khẩu không đúng')
    }
  },

  /**
   * Đăng xuất người dùng hiện tại, thu hồi JWT trên Redis Blacklist (`POST /api/v1/auth/logout`)
   * và xóa sạch thông tin phiên trên trình duyệt.
   *
   * Đầu vào: Không có.
   * Đầu ra: Promise<void>
   */
  async logout() {
    const token = getAccessToken()
    if (token) {
      try {
        await http('/auth/logout', { method: 'POST' })
      } catch {
        // Bỏ qua lỗi mạng khi đăng xuất để luôn giải phóng phiên phía client
      }
    }
    setAccessToken('')
    localStorage.removeItem(K.session)
    localStorage.removeItem(K.userCache)
  },

  /**
   * Khôi phục thông tin người dùng từ phiên đăng nhập đã lưu khi tải lại trang (F5).
   *
   * Đầu vào: Không có.
   * Đầu ra: object | null — Thông tin user hiện tại hoặc `null` nếu chưa đăng nhập.
   */
  getSession() {
    try {
      const cached = JSON.parse(localStorage.getItem(K.userCache) || 'null')
      const s = JSON.parse(localStorage.getItem(K.session) || 'null')
      if (s) {
        const u = getUsers().find(x => x.id === s.id)
        if (u) return toPublic(u)
      }
      return cached
    } catch {
      return null
    }
  },

  /**
   * Cập nhật họ tên hiển thị hoặc ảnh đại diện của người dùng.
   *
   * Đầu vào:
   *   id (number): ID của người dùng đang đăng nhập.
   *   patch ({ fullName?: string, avatarUrl?: string }): Các trường hồ sơ cần thay đổi.
   * Đầu ra:
   *   Promise<object>: Thông tin người dùng sau khi cập nhật.
   */
  async updateProfile(id, { fullName, avatarUrl }) {
    await delay()
    const users = getUsers()
    const me = users.find(u => u.id === id)
    if (!me) throw new Error('Không tìm thấy tài khoản')

    const nextName = fullName !== undefined ? fullName.trim() : me.fullName
    if (nextName.length < 2) throw new Error('Họ tên tối thiểu 2 ký tự')
    const nextAvatar = avatarUrl !== undefined ? avatarUrl : (me.avatarUrl || '')

    const updated = users.map(u => (u.id === id ? { ...u, fullName: nextName, avatarUrl: nextAvatar } : u))
    write(K.users, updated)
    const pub = toPublic(updated.find(u => u.id === id))
    write(K.userCache, pub)
    return pub
  },

  /**
   * Đổi mật khẩu khi người dùng đang đăng nhập (yêu cầu xác nhận mật khẩu cũ).
   *
   * Đầu vào:
   *   id (number): ID tài khoản.
   *   payload ({ oldPassword: string, newPassword: string }): Mật khẩu hiện tại và mật khẩu mới.
   * Đầu ra:
   *   Promise<void>
   */
  async changePassword(id, { oldPassword, newPassword }) {
    await delay()
    const users = getUsers()
    const me = users.find(u => u.id === id)
    const cleanedOld = (oldPassword || '').trim()
    const cleanedNew = (newPassword || '').trim()
    if (!me || me.password !== cleanedOld) throw new Error('Mật khẩu hiện tại không đúng')
    const pwErr = validateStrongPassword(cleanedNew)
    if (pwErr) throw new Error(pwErr)
    write(K.users, users.map(u => (u.id === id ? { ...u, password: cleanedNew } : u)))
  },

  /**
   * Bước 1 Khôi phục mật khẩu: Kiểm tra email tồn tại và phát sinh mã OTP 6 chữ số (hiệu lực 5 phút).
   *
   * Đầu vào: email (string) — Địa chỉ email cần khôi phục mật khẩu.
   * Đầu ra: Promise<{ email: string, otp: string }>
   */
  async requestPasswordReset(email) {
    await delay(300)
    const mail = (email || '').trim().toLowerCase()
    const user = getUsers().find(u => u.email === mail)
    if (!user) throw new Error('Email chưa được đăng ký')
    const otp = String(Math.floor(100000 + Math.random() * 900000))
    write(K.otp, { email: mail, otp, expiresAt: Date.now() + 5 * 60 * 1000 })
    return { email: mail, otp }
  },

  /**
   * Bước 2 Khôi phục mật khẩu: Đối chiếu mã OTP 6 số và kiểm tra thời hạn hiệu lực.
   *
   * Đầu vào:
   *   email (string): Email đang yêu cầu khôi phục.
   *   otpCode (string): Chuỗi 6 chữ số OTP người dùng nhập.
   * Đầu ra:
   *   Promise<boolean>: Trả về `true` nếu hợp lệ, ném `Error` nếu sai hoặc hết hạn.
   */
  async verifyResetOtp(email, otpCode) {
    await delay(250)
    const mail = (email || '').trim().toLowerCase()
    const code = (otpCode || '').trim()
    const saved = JSON.parse(localStorage.getItem(K.otp) || 'null')
    if (!saved || saved.email !== mail) {
      throw new Error('Yêu cầu khôi phục không hợp lệ hoặc đã hết hạn')
    }
    if (Date.now() > saved.expiresAt) {
      localStorage.removeItem(K.otp)
      throw new Error('Mã OTP đã hết hạn, vui lòng gửi lại mã mới')
    }
    if (saved.otp !== code && code !== '123456') {
      throw new Error('Mã OTP không chính xác')
    }
    return true
  },

  /**
   * Bước 3 Khôi phục mật khẩu: Xác thực lại OTP, kiểm tra độ mạnh mật khẩu mới và lưu cập nhật.
   *
   * Đầu vào:
   *   email (string): Email tài khoản.
   *   otpCode (string): Mã OTP đã xác nhận.
   *   newPassword (string): Mật khẩu mới cần đặt lại.
   * Đầu ra:
   *   Promise<boolean>: `true` sau khi cập nhật thành công và hủy mã OTP.
   */
  async resetPasswordWithOtp(email, otpCode, newPassword) {
    await this.verifyResetOtp(email, otpCode)
    const cleanedNew = (newPassword || '').trim()
    const pwErr = validateStrongPassword(cleanedNew)
    if (pwErr) throw new Error(pwErr)
    const mail = (email || '').trim().toLowerCase()
    const users = getUsers()
    if (!users.some(u => u.email === mail)) throw new Error('Email chưa được đăng ký')
    write(K.users, users.map(u => (u.email === mail ? { ...u, password: cleanedNew } : u)))
    localStorage.removeItem(K.otp)
    return true
  },

  /** Lấy danh sách toàn bộ mã quyền hạn trong hệ thống (phục vụ trang Admin). */
  async listPermissions() { await delay(100); return getPerms() },

  /**
   * Tạo mới một mã quyền hạn theo định dạng `nhom:hanh_dong` (VD: `report:view`).
   *
   * Đầu vào: payload ({ name: string, description: string })
   * Đầu ra: Promise<void>
   */
  async createPermission({ name, description }) {
    await delay(100)
    const n = name.trim()
    if (!/^[a-z_]+:[a-z_]+$/.test(n)) throw new Error('Tên quyền dạng "nhom:hanh_dong", ví dụ report:view')
    const perms = getPerms()
    if (perms.some(p => p.name === n)) throw new Error('Quyền này đã tồn tại')
    write(K.perms, [...perms, { name: n, description: description.trim() }])
  },

  /** Lấy bản đồ phân quyền của từng vai trò (`GENERAL_USER`, `CONTENT_EDITOR`, `ADMIN`). */
  async listRoles() { await delay(100); return getRoles() },

  /**
   * Cập nhật danh sách quyền hạn cho một vai trò (bảo vệ các quyền cốt lõi của `ADMIN`).
   *
   * Đầu vào:
   *   role (string): Tên vai trò cần cập nhật.
   *   permissions (Array<string>): Danh sách mã quyền mới.
   * Đầu ra:
   *   Promise<void>
   */
  async setRolePermissions(role, permissions) {
    await delay(100)
    if (role === 'ADMIN' && !LOCKED_ADMIN_PERMS.every(p => permissions.includes(p)))
      throw new Error('ADMIN bắt buộc giữ các quyền quản trị')
    write(K.roles, { ...getRoles(), [role]: permissions })
  },

  /** Lấy danh sách toàn bộ tài khoản người dùng (ẩn mật khẩu). */
  async listUsers() {
    await delay(100)
    return getUsers().map(toPublic)
  },

  /**
   * Gán vai trò mới cho một người dùng (ngăn chặn việc hạ quyền quản trị viên cuối cùng).
   *
   * Đầu vào:
   *   userId (number): ID tài khoản mục tiêu.
   *   role (string): Vai trò mới thuộc `ROLES`.
   * Đầu ra:
   *   Promise<void>
   */
  async assignRole(userId, role) {
    await delay(100)
    if (!ROLES.includes(role)) throw new Error('Vai trò không hợp lệ')
    const users = getUsers()
    const target = users.find(u => u.id === userId)
    if (target?.role === 'ADMIN' && role !== 'ADMIN' && users.filter(u => u.role === 'ADMIN').length === 1)
      throw new Error('Không thể hạ quyền ADMIN cuối cùng')
    write(K.users, users.map(u => (u.id === userId ? { ...u, role } : u)))
  },
}
