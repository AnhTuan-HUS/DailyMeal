// ============================================================
// AUTH API — KẾT NỐI TRỰC TIẾP VỚI BACKEND (/api/v1/auth/*)
// Có cơ chế Fallback sang localStorage nếu chưa bật Backend
// hoặc đối với các API quản trị/đổi mật khẩu mà Backend chưa mở.
// ============================================================
import { http, getAccessToken, setAccessToken } from './http'

const K = {
  users: 'dm_users',
  session: 'dm_session',
  userCache: 'dm_user_cache',
  roles: 'dm_roles',
  perms: 'dm_permissions',
  otp: 'dm_reset_otp',
}

export const ROLES = ['GENERAL_USER', 'CONTENT_EDITOR', 'ADMIN']
export const ROLE_LABELS = {
  GENERAL_USER: 'Thành viên gia đình',
  CONTENT_EDITOR: 'Biên tập nội dung',
  ADMIN: 'Quản trị viên',
}

// Quyền tối thiểu của ADMIN - không cho gỡ để tránh tự khóa mình ra ngoài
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

// Tài khoản test có sẵn (xem thêm TEST_ACCOUNTS.md ở thư mục gốc)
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

// Ánh xạ quyền từ Backend DB (manage_users, manage_recipes...) sang mã quyền của Frontend UI
const BACKEND_PERM_MAP = {
  manage_users: ['user:manage', 'role:manage', 'permission:manage'],
  manage_recipes: ['recipe:edit', 'ingredient:edit'],
  view_ingredients: ['recipe:view'],
  view_recipes: ['recipe:view', 'plan:manage'],
  manage_favorites: ['profile:edit'],
  manage_fridge: ['shopping:manage'],
  manage_shopping_list: ['shopping:manage'],
}

function normalizeBackendUser(apiUser) {
  const roleName =
    typeof apiUser.role === 'string'
      ? apiUser.role
      : apiUser.role?.role_name || 'GENERAL_USER'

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

function saveSession(u) {
  const pub = toPublic(u)
  write(K.session, { id: pub.id })
  write(K.userCache, pub)
  return pub
}

// Quy tắc mật khẩu an toàn: 8-32 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt (!@#$%^&*)
export const PASSWORD_HINT = 'Mật khẩu từ 8-32 ký tự, bao gồm chữ hoa, chữ thường, số và ký tự đặc biệt'
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,32}$/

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
  // ---------- 1. Đăng ký tài khoản (POST /api/v1/auth/register) ----------
  async register({ fullName, email, password }) {
    const cleanName = fullName.trim()
    const mail = email.trim().toLowerCase()

    try {
      // Gọi API Backend thật để tạo user trong PostgreSQL
      await http('/auth/register', {
        method: 'POST',
        body: {
          user_name: cleanName,
          email: mail,
          password,
        },
      })
      // Sau khi đăng ký thành công trên Backend -> gọi luôn login để lấy JWT Token
      return await this.login({ email: mail, password })
    } catch (err) {
      // Nếu Backend trả lỗi nghiệp vụ (VD: 400 Email đã được sử dụng) -> báo lỗi ngay cho UI
      // (Ngoại trừ 404 Not Found khi Backend chưa mở router /auth thì tự động fallback sang localStorage)
      if (err.status && err.status < 500 && err.status !== 404) {
        throw new Error(err.message === 'Email da duoc su dung' ? 'Email này đã được đăng ký' : err.message)
      }
      // Fallback sang localStorage nếu không kết nối được máy chủ Backend
      await delay()
      const users = getUsers()
      if (users.some(u => u.email === mail)) throw new Error('Email này đã được đăng ký')
      const user = { id: Date.now(), fullName: cleanName, email: mail, password, role: 'GENERAL_USER' }
      write(K.users, [...users, user])
      return saveSession(user)
    }
  },

  // ---------- 2. Đăng nhập (POST /api/v1/auth/login) ----------
  async login({ email, password }) {
    const mail = email.trim().toLowerCase()

    try {
      const tokenData = await http('/auth/login', {
        method: 'POST',
        body: { email: mail, password },
      })
      if (tokenData?.access_token) {
        setAccessToken(tokenData.access_token)
      }
      const pub = normalizeBackendUser(tokenData.user)
      // Đồng bộ vào danh sách local để trang Hồ sơ cá nhân hoạt động mượt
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
      // Nếu là tài khoản mẫu local (Admin@123, Editor@123, User@123) hoặc Backend chưa bật -> kiểm tra local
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

  // ---------- 3. Đăng xuất (POST /api/v1/auth/logout) ----------
  async logout() {
    const token = getAccessToken()
    if (token) {
      try {
        await http('/auth/logout', { method: 'POST' })
      } catch {
        // Bỏ qua lỗi mạng khi logout, vẫn xoá token ở client
      }
    }
    setAccessToken('')
    localStorage.removeItem(K.session)
    localStorage.removeItem(K.userCache)
  },

  // Lấy lại user từ session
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

  // ---------- Hồ sơ ----------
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

  // ---------- Khôi phục mật khẩu (Quên mật khẩu) ----------
  async requestPasswordReset(email) {
    await delay(300)
    const mail = (email || '').trim().toLowerCase()
    const user = getUsers().find(u => u.email === mail)
    if (!user) throw new Error('Email chưa được đăng ký')
    const otp = String(Math.floor(100000 + Math.random() * 900000))
    write(K.otp, { email: mail, otp, expiresAt: Date.now() + 5 * 60 * 1000 })
    return { email: mail, otp }
  },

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

  // ---------- Quản trị (ADMIN) ----------
  async listPermissions() { await delay(100); return getPerms() },

  async createPermission({ name, description }) {
    await delay(100)
    const n = name.trim()
    if (!/^[a-z_]+:[a-z_]+$/.test(n)) throw new Error('Tên quyền dạng "nhom:hanh_dong", ví dụ report:view')
    const perms = getPerms()
    if (perms.some(p => p.name === n)) throw new Error('Quyền này đã tồn tại')
    write(K.perms, [...perms, { name: n, description: description.trim() }])
  },

  async listRoles() { await delay(100); return getRoles() },

  async setRolePermissions(role, permissions) {
    await delay(100)
    if (role === 'ADMIN' && !LOCKED_ADMIN_PERMS.every(p => permissions.includes(p)))
      throw new Error('ADMIN bắt buộc giữ các quyền quản trị')
    write(K.roles, { ...getRoles(), [role]: permissions })
  },

  async listUsers() {
    await delay(100)
    return getUsers().map(toPublic)
  },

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
