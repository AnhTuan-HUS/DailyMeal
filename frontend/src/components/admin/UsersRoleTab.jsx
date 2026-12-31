/**
 * @file components/admin/UsersRoleTab.jsx
 * @description Tab Quản lý & Gán vai trò tài khoản người dùng (`GET /api/v1/users`, `PATCH /api/v1/users/{user_id}/role`).
 *   - Tải danh sách vai trò hoạt động từ PostgreSQL (`GET /api/v1/roles`) và danh sách tài khoản (`GET /api/v1/users`).
 *   - Cung cấp ô "Tìm kiếm tài khoản" gọn gàng lọc trực tiếp bảng người dùng theo ID, họ tên (không phân biệt dấu)
 *     hoặc email; mặc định sắp xếp bảng theo ID tăng dần và cho phép đổi vai trò trực tiếp trên từng dòng.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Search, Users, X } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { ROLE_LABELS } from '@/services/authApi'
import { rolesApi, userRolesApi } from '@/services/rbacApi'

/**
 * Định dạng nhãn vai trò kèm mô tả tiếng Việt thân thiện cho `<select>`.
 *
 * @param {{ role_id: number, role_name: string }} role - Đối tượng vai trò từ Backend.
 * @returns {string}
 */
function formatRoleOption(role) {
  const vi = ROLE_LABELS[role.role_name]
  return vi ? `${role.role_name} — ${vi}` : `${role.role_name} (#${role.role_id})`
}

/**
 * Chuẩn hóa chuỗi tiếng Việt về chữ thường không dấu để tìm kiếm họ tên/email linh hoạt.
 *
 * @param {string} raw - Chuỗi cần chuẩn hóa.
 * @returns {string}
 */
function normalizeSearchText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
}

/**
 * Kiểm tra một bản ghi người dùng có khớp từ khóa tìm kiếm (ID, họ tên hoặc email) hay không.
 *
 * @param {object} user - Bản ghi người dùng từ bảng.
 * @param {string} query - Từ khóa người quản trị nhập vào.
 * @returns {boolean}
 */
function matchesUserQuery(user, query) {
  const cleanRaw = String(query || '').trim()
  if (!cleanRaw) return true

  const uid = String(user?.user_id ?? user?.id ?? '').trim()
  const hashUid = `#${uid}`
  const cleanNoHash = cleanRaw.replace(/^#/, '').trim()

  // 1. Khớp theo mã ID (hỗ trợ nhập cả dạng số lẫn dạng có dấu `#`)
  if (cleanNoHash && /^\d+$/.test(cleanNoHash)) {
    if (uid === cleanNoHash || uid.includes(cleanNoHash) || hashUid.includes(cleanRaw)) {
      return true
    }
  }

  // 2. Khớp theo họ tên (bỏ dấu tiếng Việt) hoặc email
  const needle = normalizeSearchText(cleanRaw)
  if (!needle) return true
  const normName = normalizeSearchText(user?.user_name ?? user?.fullName ?? '')
  const normEmail = normalizeSearchText(user?.email ?? '')
  return (
    normName.includes(needle) ||
    normEmail.includes(needle) ||
    uid.includes(cleanNoHash || needle) ||
    hashUid.includes(cleanRaw.toLowerCase())
  )
}

export default function UsersRoleTab() {
  const toast = useToast()
  const { user: me, refreshUser } = useAuth()

  const [roles, setRoles] = useState([])
  const [users, setUsers] = useState([])
  const [totalUsersCount, setTotalUsersCount] = useState(0)
  const [remoteSearchState, setRemoteSearchState] = useState({ query: '', items: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [busyUserId, setBusyUserId] = useState(null)

  // Từ khóa tìm kiếm tài khoản theo ID, họ tên hoặc email để lọc bảng bên dưới
  const [searchQuery, setSearchQuery] = useState('')

  const loadData = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadTick(t => t + 1)
  }, [])

  // Nạp danh sách vai trò và tối đa 100 tài khoản đầu tiên từ Backend
  useEffect(() => {
    let active = true
    Promise.all([
      rolesApi.list({ includeInactive: false }),
      userRolesApi.listIfSupported({ page: 1, limit: 100 }),
    ])
      .then(([activeRoles, usersRes]) => {
        if (!active) return
        setRoles(activeRoles)
        if (usersRes.supported) {
          setUsers(usersRes.items)
          setTotalUsersCount(Number(usersRes.meta?.total_items) || usersRes.items.length)
        }
        setError('')
      })
      .catch(ex => {
        if (!active) return
        setError(ex.message || 'Không thể tải dữ liệu phân quyền người dùng.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

  const trimmedQuery = searchQuery.trim()
  const needsRemoteQuery =
    totalUsersCount > users.length &&
    trimmedQuery.length >= 2 &&
    !/^#?\d+$/.test(trimmedQuery)

  // Khi hệ thống có >100 tài khoản và Admin tìm theo tên/email, gọi thêm `GET /api/v1/users?q=...`
  useEffect(() => {
    if (!needsRemoteQuery) return undefined
    let active = true
    const kw = trimmedQuery
    const timer = setTimeout(() => {
      userRolesApi
        .listIfSupported({ q: kw, page: 1, limit: 100 })
        .then(res => {
          if (!active) return
          if (res.supported) {
            setRemoteSearchState({ query: kw, items: res.items })
          }
        })
        .catch(() => {
          if (active) setRemoteSearchState({ query: kw, items: [] })
        })
    }, 240)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [needsRemoteQuery, trimmedQuery])

  /** Cập nhật vai trò trực tiếp cho một tài khoản trên dòng bảng (`PATCH /api/v1/users/{id}/role`). */
  async function handleInlineRoleChange(targetUserId, nextRoleId) {
    setBusyUserId(targetUserId)
    try {
      const updatedUser = await userRolesApi.assignRole(targetUserId, Number(nextRoleId))
      const roleName =
        updatedUser?.role?.role_name ||
        roles.find(r => r.role_id === Number(nextRoleId))?.role_name ||
        `#${nextRoleId}`
      toast(`Đã cập nhật vai trò ${roleName} cho ${updatedUser?.user_name || `#${targetUserId}`}`)

      setUsers(prev => prev.map(u => (u.user_id === targetUserId ? updatedUser : u)))
      setRemoteSearchState(prev => ({
        ...prev,
        items: prev.items.map(u => (u.user_id === targetUserId ? updatedUser : u)),
      }))
      await refreshUser()
    } catch (ex) {
      toast(ex.message || 'Không thể cập nhật vai trò người dùng.')
    } finally {
      setBusyUserId(null)
    }
  }

  // Nguồn danh sách gốc và danh sách đã lọc tức thì + sắp xếp mặc định theo ID tăng dần
  const baseUsers = useMemo(() => {
    if (needsRemoteQuery && remoteSearchState.query === trimmedQuery) {
      return remoteSearchState.items
    }
    return users
  }, [needsRemoteQuery, remoteSearchState, trimmedQuery, users])

  const filteredUsers = useMemo(() => {
    const matched = trimmedQuery
      ? baseUsers.filter(u => matchesUserQuery(u, trimmedQuery))
      : baseUsers
    return [...matched].sort(
      (a, b) => (Number(a?.user_id ?? a?.id) || 0) - (Number(b?.user_id ?? b?.id) || 0)
    )
  }, [baseUsers, trimmedQuery])

  const searchingRemote = Boolean(needsRemoteQuery && remoteSearchState.query !== trimmedQuery)
  const totalBaseCount = Math.max(totalUsersCount, users.length)

  return (
    <div className="rbac-stack">
      {/* Thanh trạng thái & tải lại dữ liệu */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          {me && (
            <span className="pf-muted" style={{ fontSize: 13 }}>
              Tài khoản hiện tại: <strong style={{ color: 'var(--ink)' }}>{me.fullName}</strong> (ID #{me.id})
            </span>
          )}
        </div>
        <div className="rbac-toolbar-right">
          <span className="rbac-stat-chip">
            <Users size={13} aria-hidden="true" />
            {totalBaseCount} tài khoản
          </span>
          <button
            type="button"
            className="btn-plan-outline rbac-icon-btn"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'rbac-spin' : ''} aria-hidden="true" />
            Tải lại
          </button>
        </div>
      </div>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      {/* Khối Tìm kiếm tài khoản gọn gàng để lọc trực tiếp bảng bên dưới */}
      <div className="panel rbac-user-search-card">
        <div className="rbac-user-search-head">
          <label htmlFor="admin-user-search" className="rbac-user-search-label">
            Tìm kiếm tài khoản
          </label>
          <span className="rbac-search-count">
            {searchingRemote
              ? 'Đang tìm trên máy chủ…'
              : trimmedQuery
                ? `Khớp ${filteredUsers.length} / ${totalBaseCount} tài khoản`
                : `${totalBaseCount} tài khoản`}
          </span>
        </div>

        <div className="rbac-user-search-input">
          <Search size={17} strokeWidth={2} className="rbac-user-search-ico" aria-hidden="true" />
          <input
            id="admin-user-search"
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Nhập ID, họ tên hoặc email..."
            aria-label="Tìm kiếm tài khoản"
          />
          {searchQuery && (
            <button
              type="button"
              className="rbac-user-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Xóa từ khóa tìm kiếm tài khoản"
              title="Xóa từ khóa"
            >
              <X size={14} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>

      {/* Bảng tài khoản sắp xếp mặc định theo ID tăng dần */}
      <div className="rbac-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: 78 }}>ID</th>
              <th>Họ tên</th>
              <th>Email</th>
              <th style={{ width: 290 }}>Vai trò hiện tại</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={4} className="rbac-empty-cell">
                  {trimmedQuery ? (
                    <div className="rbac-empty-search">
                      <span>
                        Không tìm thấy tài khoản nào khớp với &ldquo;<strong>{trimmedQuery}</strong>&rdquo;.
                      </span>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => setSearchQuery('')}
                      >
                        Xóa bộ lọc tìm kiếm
                      </button>
                    </div>
                  ) : (
                    'Chưa có tài khoản nào.'
                  )}
                </td>
              </tr>
            ) : (
              filteredUsers.map(u => {
                const uid = u.user_id ?? u.id
                const isMe = me?.id && Number(uid) === Number(me.id)
                const currentRoleId = u.role_id ?? u.role?.role_id ?? ''
                return (
                  <tr key={uid}>
                    <td><code>#{uid}</code></td>
                    <td>
                      {u.user_name ?? u.fullName}
                      {isMe && <span className="chip"> bạn</span>}
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        id={`role-user-${uid}`}
                        value={String(currentRoleId)}
                        disabled={isMe || busyUserId === uid || roles.length === 0}
                        onChange={e => handleInlineRoleChange(uid, e.target.value)}
                      >
                        {roles.map(role => (
                          <option key={role.role_id} value={role.role_id}>
                            {formatRoleOption(role)}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
