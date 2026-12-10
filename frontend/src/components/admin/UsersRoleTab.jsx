/**
 * @file components/admin/UsersRoleTab.jsx
 * @description Tab Gán vai trò cho tài khoản người dùng (`PATCH /api/v1/users/{user_id}/role`).
 *   - Tự động tải danh sách vai trò hoạt động thực từ PostgreSQL (`GET /api/v1/roles`).
 *   - Nếu Backend có sẵn `GET /api/v1/users`, hiển thị bảng toàn bộ người dùng để gán trực tiếp.
 *   - Nếu Backend chưa mở `GET /api/v1/users` (404/405), cung cấp biểu mẫu gán vai trò trực tiếp
 *     theo `user_id` + `role_id` và lưu lại bảng các tài khoản vừa cập nhật trong phiên để thao tác nhanh.
 */
import { useCallback, useEffect, useState } from 'react'
import { Info, RefreshCw, ShieldCheck, UserCog } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { ROLE_LABELS } from '@/services/authApi'
import { rolesApi, userRolesApi } from '@/services/rbacApi'

function formatRoleOption(role) {
  const vi = ROLE_LABELS[role.role_name]
  return vi ? `${role.role_name} — ${vi}` : `${role.role_name} (#${role.role_id})`
}

export default function UsersRoleTab() {
  const toast = useToast()
  const { user: me, refreshUser } = useAuth()

  const [roles, setRoles] = useState([])
  const [directorySupported, setDirectorySupported] = useState(false)
  const [users, setUsers] = useState([])
  const [recentUpdates, setRecentUpdates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  // Form gán vai trò trực tiếp theo user_id (`PATCH /api/v1/users/{user_id}/role`)
  const [userIdInput, setUserIdInput] = useState('')
  const [selectedRoleId, setSelectedRoleId] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [busyUserId, setBusyUserId] = useState(null)

  const loadData = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadTick(t => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      rolesApi.list({ includeInactive: false }),
      userRolesApi.listIfSupported(),
    ])
      .then(([activeRoles, usersRes]) => {
        if (!active) return
        setRoles(activeRoles)
        setSelectedRoleId(prev => {
          if (prev && activeRoles.some(r => String(r.role_id) === String(prev))) return prev
          const defaultRole = activeRoles.find(r => r.role_name === 'CONTENT_EDITOR') || activeRoles[0]
          return defaultRole ? String(defaultRole.role_id) : ''
        })
        setDirectorySupported(usersRes.supported)
        if (usersRes.supported) {
          setUsers(usersRes.items)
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

  function upsertRecentUser(apiUser) {
    if (!apiUser?.user_id) return
    setRecentUpdates(prev => {
      const filtered = prev.filter(u => u.user_id !== apiUser.user_id)
      return [apiUser, ...filtered]
    })
  }

  async function handleDirectAssign(e) {
    e.preventDefault()
    setFormError('')

    const uid = Number(userIdInput.trim())
    const rid = Number(selectedRoleId)
    if (!Number.isInteger(uid) || uid <= 0) {
      setFormError('Vui lòng nhập mã người dùng (user_id) là số nguyên dương.')
      return
    }
    if (me?.id && uid === Number(me.id)) {
      setFormError('Không thể tự thay đổi vai trò của chính tài khoản đang đăng nhập.')
      return
    }
    if (!Number.isInteger(rid) || rid <= 0) {
      setFormError('Vui lòng chọn vai trò hợp lệ.')
      return
    }

    setSubmitting(true)
    try {
      const updatedUser = await userRolesApi.assignRole(uid, rid)
      const roleName = updatedUser?.role?.role_name || roles.find(r => r.role_id === rid)?.role_name || `#${rid}`
      toast(`Đã gán vai trò ${roleName} cho ${updatedUser?.user_name || `người dùng #${uid}`}`)
      upsertRecentUser(updatedUser)
      setUserIdInput('')
      if (directorySupported) {
        await loadData()
      }
      await refreshUser()
    } catch (ex) {
      setFormError(ex.message || 'Không thể gán vai trò cho người dùng này.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleInlineRoleChange(targetUserId, nextRoleId) {
    setBusyUserId(targetUserId)
    try {
      const updatedUser = await userRolesApi.assignRole(targetUserId, Number(nextRoleId))
      const roleName =
        updatedUser?.role?.role_name ||
        roles.find(r => r.role_id === Number(nextRoleId))?.role_name ||
        `#${nextRoleId}`
      toast(`Đã cập nhật vai trò ${roleName} cho ${updatedUser?.user_name || `#${targetUserId}`}`)

      if (directorySupported) {
        setUsers(prev => prev.map(u => (u.user_id === targetUserId ? updatedUser : u)))
      }
      upsertRecentUser(updatedUser)
      await refreshUser()
    } catch (ex) {
      toast(ex.message || 'Không thể cập nhật vai trò người dùng.')
    } finally {
      setBusyUserId(null)
    }
  }

  const displayedUsers = directorySupported ? users : recentUpdates

  return (
    <div className="rbac-stack">
      {/* Thanh trạng thái & tải lại vai trò */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          <span className="rbac-stat-chip">
            <ShieldCheck size={14} aria-hidden="true" />
            {roles.length} vai trò khả dụng từ CSDL
          </span>
          {me && (
            <span className="pf-muted" style={{ fontSize: 12.5 }}>
              Tài khoản hiện tại: <strong>{me.fullName}</strong> (ID #{me.id})
            </span>
          )}
        </div>
        <div className="rbac-toolbar-right">
          <button
            type="button"
            className="btn-plan-outline rbac-icon-btn"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'rbac-spin' : ''} aria-hidden="true" />
            Làm mới
          </button>
        </div>
      </div>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      {/* Biểu mẫu gán vai trò trực tiếp theo user_id (hoạt động ngay cả khi BE chưa có GET /users) */}
      <form className="panel admin-add rbac-form-card" onSubmit={handleDirectAssign} noValidate>
        <div className="rbac-form-head">
          <h4 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <UserCog size={18} aria-hidden="true" />
            Gán vai trò cho tài khoản người dùng
          </h4>
        </div>

        <div className="rbac-inline-form">
          <label className="rbac-field">
            <span>Mã người dùng (user_id)</span>
            <input
              id="assign-user-id"
              type="number"
              min="1"
              step="1"
              placeholder="VD: 2"
              value={userIdInput}
              onChange={e => {
                setUserIdInput(e.target.value)
                if (formError) setFormError('')
              }}
            />
          </label>

          <label className="rbac-field">
            <span>Vai trò mới</span>
            <select
              id="assign-role-id"
              value={selectedRoleId}
              disabled={roles.length === 0}
              onChange={e => {
                setSelectedRoleId(e.target.value)
                if (formError) setFormError('')
              }}
            >
              {roles.map(role => (
                <option key={role.role_id} value={role.role_id}>
                  {formatRoleOption(role)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {formError && (
          <div className="auth-error" role="alert">
            {formError}
          </div>
        )}

        <div className="rbac-form-actions">
          <button
            id="assign-role-submit"
            type="submit"
            className="auth-submit pf-btn"
            disabled={submitting || roles.length === 0}
          >
            {submitting ? 'Đang cập nhật...' : 'Cập nhật vai trò'}
          </button>
        </div>
      </form>

      {!directorySupported && (
        <div className="rbac-info-banner" role="note">
          <Info size={16} aria-hidden="true" />
          <span>
            Máy chủ hiện hỗ trợ gán vai trò trực tiếp theo <code>user_id</code> (
            <code>PATCH /api/v1/users/&#123;user_id&#125;/role</code>). Danh sách đầy đủ tài khoản sẽ tự động hiển thị
            khi Backend bổ sung endpoint <code>GET /api/v1/users</code>.
          </span>
        </div>
      )}

      {/* Bảng người dùng (toàn bộ nếu BE có GET /users, hoặc danh sách vừa cập nhật trong phiên) */}
      {(directorySupported || displayedUsers.length > 0) && (
        <div className="rbac-table-wrap">
          {!directorySupported && (
            <div className="rbac-sub-label" style={{ marginBottom: 8 }}>
              Tài khoản vừa cập nhật trong phiên này ({displayedUsers.length})
            </div>
          )}
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 70 }}>ID</th>
                <th>Họ tên</th>
                <th>Email</th>
                <th style={{ width: 290 }}>Vai trò hiện tại</th>
              </tr>
            </thead>
            <tbody>
              {displayedUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="rbac-empty-cell">Chưa có tài khoản nào.</td>
                </tr>
              ) : (
                displayedUsers.map(u => {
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
      )}
    </div>
  )
}
