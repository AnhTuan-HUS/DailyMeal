/**
 * @file services/rbacApi.js
 * @description Tầng giao tiếp API chuyên biệt cho phân hệ Phân quyền (RBAC):
 *   - Vai trò (`rolesApi`): 9/9 endpoint của `backend/app/api/v1/endpoints/roles.py`
 *   - Quyền hạn (`permissionsApi`): 6/6 endpoint của `backend/app/api/v1/endpoints/permissions.py`
 *   - Gán vai trò tài khoản (`userRolesApi`): `PATCH /api/v1/users/{user_id}/role`
 *
 * Mọi quy tắc kiểm tra dữ liệu đầu vào (regex, giới hạn độ dài, vai trò hệ thống bảo vệ)
 * được đồng bộ trực tiếp với `role_service.py`, `permission_service.py` và `schemas/role_permission.py`.
 */
import { http } from './http'

/** Các vai trò mặc định của hệ thống không được phép đổi tên hoặc vô hiệu hóa. */
export const SYSTEM_PROTECTED_ROLES = ['ADMIN', 'GENERAL_USER']

const ROLE_NAME_RE = /^[A-Z][A-Z0-9_]*$/
const PERMISSION_NAME_RE = /^[a-z][a-z0-9_]*$/

/**
 * Chuẩn hóa và kiểm tra hợp lệ mã vai trò theo đúng schema `RoleCreate` / `RoleUpdate`.
 *
 * @param {string} rawName - Tên vai trò người dùng nhập.
 * @returns {{ value: string, error: string }}
 */
export function validateRoleName(rawName) {
  const value = String(rawName ?? '').trim().toUpperCase()
  if (!value) {
    return { value: '', error: 'Tên vai trò không được để trống.' }
  }
  if (value.length > 50) {
    return { value, error: 'Tên vai trò không được vượt quá 50 ký tự.' }
  }
  if (!ROLE_NAME_RE.test(value)) {
    return {
      value,
      error: 'Tên vai trò chỉ gồm chữ cái in hoa không dấu, số, dấu "_" và phải bắt đầu bằng chữ cái (VD: NUTRITION_EXPERT).',
    }
  }
  return { value, error: '' }
}

/**
 * Chuẩn hóa và kiểm tra hợp lệ mã quyền hạn theo đúng `validate_permission_name` ở Backend.
 *
 * @param {string} rawName - Mã quyền hạn người dùng nhập.
 * @returns {{ value: string, error: string }}
 */
export function validatePermissionName(rawName) {
  const value = String(rawName ?? '').trim().toLowerCase()
  if (!value) {
    return { value: '', error: 'Mã quyền hạn không được để trống.' }
  }
  if (value.length > 100) {
    return { value, error: 'Mã quyền hạn không được vượt quá 100 ký tự.' }
  }
  if (!PERMISSION_NAME_RE.test(value)) {
    return {
      value,
      error: 'Mã quyền hạn chỉ gồm chữ thường không dấu, số, dấu "_" và phải bắt đầu bằng chữ cái (VD: view_reports).',
    }
  }
  return { value, error: '' }
}

/**
 * Kiểm tra xem một vai trò có thuộc nhóm mặc định hệ thống được bảo vệ hay không.
 *
 * @param {string} roleName
 * @returns {boolean}
 */
export function isProtectedRole(roleName) {
  return SYSTEM_PROTECTED_ROLES.includes(String(roleName || '').trim().toUpperCase())
}

/** Chuẩn hóa bản ghi `RoleOut` trả về từ FastAPI. */
function normalizeRole(raw) {
  if (!raw) return null
  return {
    role_id: Number(raw.role_id ?? raw.id),
    role_name: String(raw.role_name ?? '').trim(),
    description: raw.description ?? '',
    is_active: raw.is_active !== false,
    permissions: Array.isArray(raw.permissions) ? raw.permissions.map(normalizePermission).filter(Boolean) : undefined,
  }
}

/** Chuẩn hóa bản ghi `PermissionOut` trả về từ FastAPI. */
function normalizePermission(raw) {
  if (!raw) return null
  return {
    permission_id: Number(raw.permission_id ?? raw.id),
    permission_name: String(raw.permission_name ?? raw.name ?? '').trim(),
    description: raw.description ?? '',
    is_active: raw.is_active !== false,
  }
}

/**
 * Nhóm API Quản trị Vai trò — Kết nối đầy đủ 9/9 endpoint `/api/v1/roles/*`.
 */
export const rolesApi = {
  /** `GET /api/v1/roles?include_inactive=...` */
  async list({ includeInactive = false } = {}) {
    const data = await http('/roles', {
      params: includeInactive ? { include_inactive: true } : undefined,
    })
    const items = Array.isArray(data) ? data : data?.items || []
    return items.map(normalizeRole).filter(Boolean)
  },

  /** `GET /api/v1/roles/{role_id}` */
  async get(roleId) {
    const data = await http(`/roles/${roleId}`)
    return normalizeRole(data)
  },

  /** `POST /api/v1/roles` */
  async create({ role_name, description }) {
    const { value, error } = validateRoleName(role_name)
    if (error) throw new Error(error)
    const cleanDesc = description === undefined || description === null ? null : String(description).trim() || null
    const data = await http('/roles', {
      method: 'POST',
      body: { role_name: value, description: cleanDesc },
    })
    return normalizeRole(data)
  },

  /** `PUT /api/v1/roles/{role_id}` */
  async update(roleId, { role_name, description }) {
    const body = {}
    if (role_name !== undefined) {
      const { value, error } = validateRoleName(role_name)
      if (error) throw new Error(error)
      body.role_name = value
    }
    if (description !== undefined) {
      body.description = description === null ? null : String(description).trim() || null
    }
    const data = await http(`/roles/${roleId}`, {
      method: 'PUT',
      body,
    })
    return normalizeRole(data)
  },

  /** `DELETE /api/v1/roles/{role_id}` (xóa mềm / vô hiệu hóa) */
  remove(roleId) {
    return http(`/roles/${roleId}`, { method: 'DELETE' })
  },

  /** `PATCH /api/v1/roles/{role_id}/rollback` (khôi phục vai trò đã xóa mềm) */
  async rollback(roleId) {
    const data = await http(`/roles/${roleId}/rollback`, { method: 'PATCH' })
    return normalizeRole(data)
  },

  /** `GET /api/v1/roles/{role_id}/permissions` */
  async getPermissions(roleId) {
    const data = await http(`/roles/${roleId}/permissions`)
    return normalizeRole(data)
  },

  /** `PUT /api/v1/roles/{role_id}/permissions` với đúng schema `{ permission_ids: int[] }` */
  async assignPermissions(roleId, permissionIds) {
    const uniqueIds = Array.from(
      new Set(
        (Array.isArray(permissionIds) ? permissionIds : [])
          .map(id => Number(id))
          .filter(id => Number.isInteger(id) && id > 0)
      )
    )
    if (uniqueIds.length === 0) {
      throw new Error('Vui lòng chọn ít nhất 1 quyền hạn để gán cho vai trò.')
    }
    const data = await http(`/roles/${roleId}/permissions`, {
      method: 'PUT',
      body: { permission_ids: uniqueIds },
    })
    return normalizeRole(data)
  },

  /** `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}` */
  removePermission(roleId, permissionId) {
    return http(`/roles/${roleId}/permissions/${permissionId}`, { method: 'DELETE' })
  },
}

/**
 * Nhóm API Quản trị Quyền hạn — Kết nối đầy đủ 6/6 endpoint `/api/v1/permissions/*`.
 */
export const permissionsApi = {
  /** `GET /api/v1/permissions?include_inactive=...` */
  async list({ includeInactive = false } = {}) {
    const data = await http('/permissions', {
      params: includeInactive ? { include_inactive: true } : undefined,
    })
    const items = Array.isArray(data) ? data : data?.items || []
    return items.map(normalizePermission).filter(Boolean)
  },

  /** `GET /api/v1/permissions/{permission_id}` */
  async get(permissionId) {
    const data = await http(`/permissions/${permissionId}`)
    return normalizePermission(data)
  },

  /** `POST /api/v1/permissions` */
  async create({ permission_name, description }) {
    const { value, error } = validatePermissionName(permission_name)
    if (error) throw new Error(error)
    const cleanDesc = description === undefined || description === null ? null : String(description).trim() || null
    const data = await http('/permissions', {
      method: 'POST',
      body: { permission_name: value, description: cleanDesc },
    })
    return normalizePermission(data)
  },

  /** `PUT /api/v1/permissions/{permission_id}` */
  async update(permissionId, { permission_name, description }) {
    const body = {}
    if (permission_name !== undefined) {
      const { value, error } = validatePermissionName(permission_name)
      if (error) throw new Error(error)
      body.permission_name = value
    }
    if (description !== undefined) {
      body.description = description === null ? null : String(description).trim() || null
    }
    const data = await http(`/permissions/${permissionId}`, {
      method: 'PUT',
      body,
    })
    return normalizePermission(data)
  },

  /** `DELETE /api/v1/permissions/{permission_id}` (xóa mềm / vô hiệu hóa) */
  remove(permissionId) {
    return http(`/permissions/${permissionId}`, { method: 'DELETE' })
  },

  /** `PATCH /api/v1/permissions/{permission_id}/rollback` (khôi phục quyền hạn đã xóa mềm) */
  async rollback(permissionId) {
    const data = await http(`/permissions/${permissionId}/rollback`, { method: 'PATCH' })
    return normalizePermission(data)
  },
}

/**
 * Nhóm API Gán vai trò cho tài khoản người dùng (`PATCH /api/v1/users/{user_id}/role`).
 */
export const userRolesApi = {
  /**
   * Tải danh sách tài khoản người dùng (`GET /api/v1/users`) kèm hỗ trợ tìm kiếm `q`, lọc `role_id`
   * và phân trang (`page`, `limit`). Trả về `{ supported: false, items: [], meta: null }`
   * nếu Backend trả 404/405 để giao diện tự chuyển sang chế độ gán trực tiếp theo mã người dùng.
   *
   * @param {{ q?: string, role_id?: number, page?: number, limit?: number }} [params]
   * @returns {Promise<{ supported: boolean, items: Array, meta: object | null }>}
   */
  async listIfSupported(params = {}) {
    const query = {
      page: Math.max(1, Number(params.page) || 1),
      limit: Math.min(100, Math.max(1, Number(params.limit) || 100)),
    }
    if (params.q && String(params.q).trim()) {
      query.q = String(params.q).trim()
    }
    if (Number.isInteger(Number(params.role_id)) && Number(params.role_id) > 0) {
      query.role_id = Number(params.role_id)
    }

    try {
      const envelope = await http('/users', {
        params: query,
        rawEnvelope: true,
      })
      const rawData = envelope?.data ?? envelope
      const items = Array.isArray(rawData) ? rawData : rawData?.items || []
      return {
        supported: true,
        items,
        meta: envelope?.meta || null,
      }
    } catch (err) {
      if (err?.status === 404 || err?.status === 405) {
        return { supported: false, items: [], meta: null }
      }
      throw err
    }
  },

  /** `PATCH /api/v1/users/{user_id}/role` với `{ role_id }` thực từ CSDL. */
  async assignRole(userId, roleId) {
    const uid = Number(userId)
    const rid = Number(roleId)
    if (!Number.isInteger(uid) || uid <= 0) {
      throw new Error('Mã người dùng (user_id) phải là số nguyên dương.')
    }
    if (!Number.isInteger(rid) || rid <= 0) {
      throw new Error('Vui lòng chọn vai trò hợp lệ.')
    }
    return http(`/users/${uid}/role`, {
      method: 'PATCH',
      body: { role_id: rid },
    })
  },
}
