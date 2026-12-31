/**
 * @file components/admin/RolePermissionMatrixTab.jsx
 * @description Ma trận phân quyền Vai trò × Quyền hạn đồng bộ trực tiếp với CSDL PostgreSQL:
 *   - Tải danh sách vai trò hoạt động (`GET /api/v1/roles`)
 *   - Tải danh mục quyền hạn hoạt động (`GET /api/v1/permissions`)
 *   - Tải quyền thực tế của từng vai trò (`GET /api/v1/roles/{role_id}/permissions`)
 *   - Lưu hàng loạt theo vai trò đúng schema `{ permission_ids: number[] }` (`PUT /api/v1/roles/{role_id}/permissions`)
 *   - Gỡ từng quyền riêng lẻ (`DELETE /api/v1/roles/{role_id}/permissions/{permission_id}`)
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Grid3x3, Lock, RefreshCw, RotateCcw, Save, Search } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { ROLE_LABELS } from '@/services/authApi'
import { permissionsApi, rolesApi } from '@/services/rbacApi'

/** Quyền cốt lõi của ADMIN không nên gỡ để tránh tự khóa quyền quản trị. */
const PROTECTED_ADMIN_PERM_NAMES = new Set(['manage_users'])

function setsEqual(a, b) {
  if (a.size !== b.size) return false
  for (const v of a) {
    if (!b.has(v)) return false
  }
  return true
}

export default function RolePermissionMatrixTab() {
  const toast = useToast()
  const { refreshUser } = useAuth()

  const [roles, setRoles] = useState([])
  const [permissions, setPermissions] = useState([])
  const [savedMap, setSavedMap] = useState({})
  const [draftMap, setDraftMap] = useState({})
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingRoleId, setSavingRoleId] = useState(null)
  const [savingAll, setSavingAll] = useState(false)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const loadMatrix = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadTick(t => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      rolesApi.list({ includeInactive: false }),
      permissionsApi.list({ includeInactive: false }),
    ])
      .then(async ([activeRoles, activePerms]) => {
        const rolePermResults = await Promise.allSettled(
          activeRoles.map(role => rolesApi.getPermissions(role.role_id))
        )
        if (!active) return

        const nextSaved = {}
        const nextDraft = {}
        activeRoles.forEach((role, idx) => {
          const res = rolePermResults[idx]
          const ids =
            res.status === 'fulfilled' && Array.isArray(res.value?.permissions)
              ? res.value.permissions.map(p => p.permission_id)
              : []
          nextSaved[role.role_id] = new Set(ids)
          nextDraft[role.role_id] = new Set(ids)
        })

        setRoles(activeRoles)
        setPermissions(activePerms)
        setSavedMap(nextSaved)
        setDraftMap(nextDraft)
        setError('')
      })
      .catch(ex => {
        if (!active) return
        setError(ex.message || 'Không thể tải ma trận phân quyền từ máy chủ.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

  const filteredPermissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return permissions
    return permissions.filter(p =>
      p.permission_name.toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q)
    )
  }, [permissions, searchQuery])

  const dirtyRoleIds = useMemo(() => {
    return roles
      .filter(r => {
        const s = savedMap[r.role_id] || new Set()
        const d = draftMap[r.role_id] || new Set()
        return !setsEqual(s, d)
      })
      .map(r => r.role_id)
  }, [roles, savedMap, draftMap])

  function isLockedCell(role, perm) {
    return (
      role.role_name.toUpperCase() === 'ADMIN' &&
      PROTECTED_ADMIN_PERM_NAMES.has(perm.permission_name.toLowerCase())
    )
  }

  function handleToggle(role, perm) {
    if (isLockedCell(role, perm)) return
    setDraftMap(prev => {
      const nextSet = new Set(prev[role.role_id] || [])
      if (nextSet.has(perm.permission_id)) {
        nextSet.delete(perm.permission_id)
      } else {
        nextSet.add(perm.permission_id)
      }
      return { ...prev, [role.role_id]: nextSet }
    })
  }

  function resetRoleDraft(roleId) {
    setDraftMap(prev => ({
      ...prev,
      [roleId]: new Set(savedMap[roleId] || []),
    }))
  }

  function resetAllDrafts() {
    const reset = {}
    roles.forEach(r => {
      reset[r.role_id] = new Set(savedMap[r.role_id] || [])
    })
    setDraftMap(reset)
  }

  /**
   * Đồng bộ phân quyền cho 1 vai trò lên Backend:
   * - Nếu còn >= 1 quyền: gọi `PUT /api/v1/roles/{role_id}/permissions` với `{ permission_ids }`.
   * - Nếu chỉ gỡ 1 quyền duy nhất (chênh lệch = -1): gọi `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}`.
   * - Nếu bỏ hết mọi quyền: gọi lần lượt `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}`.
   */
  async function persistRole(role) {
    const savedSet = savedMap[role.role_id] || new Set()
    const draftSet = draftMap[role.role_id] || new Set()
    if (setsEqual(savedSet, draftSet)) return

    const nextIds = Array.from(draftSet)
    const removedIds = Array.from(savedSet).filter(id => !draftSet.has(id))
    const addedIds = nextIds.filter(id => !savedSet.has(id))

    if (nextIds.length === 0) {
      // Backend PUT yêu cầu danh sách permission_ids không rỗng -> dùng DELETE từng quyền
      for (const pid of removedIds) {
        await rolesApi.removePermission(role.role_id, pid)
      }
    } else if (addedIds.length === 0 && removedIds.length === 1) {
      // Tối ưu: chỉ gỡ đúng 1 quyền -> gọi trực tiếp endpoint DELETE chuyên biệt
      await rolesApi.removePermission(role.role_id, removedIds[0])
    } else {
      await rolesApi.assignPermissions(role.role_id, nextIds)
    }

    const committed = new Set(nextIds)
    setSavedMap(prev => ({ ...prev, [role.role_id]: committed }))
    setDraftMap(prev => ({ ...prev, [role.role_id]: new Set(committed) }))
  }

  async function handleSaveRole(role) {
    setSavingRoleId(role.role_id)
    try {
      await persistRole(role)
      await refreshUser()
      toast(`Đã lưu phân quyền cho vai trò ${role.role_name}`)
    } catch (ex) {
      toast(ex.message || `Không thể lưu phân quyền cho ${role.role_name}.`)
    } finally {
      setSavingRoleId(null)
    }
  }

  async function handleSaveAll() {
    if (dirtyRoleIds.length === 0) return
    setSavingAll(true)
    try {
      const targetRoles = roles.filter(r => dirtyRoleIds.includes(r.role_id))
      for (const role of targetRoles) {
        await persistRole(role)
      }
      await refreshUser()
      toast(`Đã lưu phân quyền cho ${targetRoles.length} vai trò`)
    } catch (ex) {
      toast(ex.message || 'Không thể lưu thay đổi phân quyền.')
    } finally {
      setSavingAll(false)
    }
  }

  return (
    <div className="rbac-stack">
      {/* Thanh điều khiển ma trận */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          <div className="rbac-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Tìm quyền hạn trong ma trận..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label="Lọc quyền hạn trong ma trận"
            />
          </div>
          {dirtyRoleIds.length > 0 && (
            <span className="rbac-dirty-badge">
              {dirtyRoleIds.length} vai trò có thay đổi chưa lưu
            </span>
          )}
        </div>

        <div className="rbac-toolbar-right">
          <span className="rbac-stat-chip">
            <Grid3x3 size={13} aria-hidden="true" />
            {roles.length} vai trò · {permissions.length} quyền
          </span>
          {dirtyRoleIds.length > 0 && (
            <>
              <button
                type="button"
                className="btn-plan-outline rbac-icon-btn"
                onClick={resetAllDrafts}
                disabled={savingAll}
              >
                <RotateCcw size={14} aria-hidden="true" /> Hoàn tác
              </button>
              <button
                type="button"
                className="btn-plan-primary rbac-icon-btn"
                onClick={handleSaveAll}
                disabled={savingAll}
              >
                <Save size={14} aria-hidden="true" />
                {savingAll ? 'Đang lưu...' : 'Lưu tất cả'}
              </button>
            </>
          )}
          <button
            type="button"
            className="btn-plan-outline rbac-icon-btn"
            onClick={loadMatrix}
            disabled={loading || savingAll}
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

      {/* Bảng ma trận Vai trò x Quyền hạn */}
      <div className="rbac-table-wrap">
        <table className="admin-table rbac-matrix-table">
          <thead>
            <tr>
              <th style={{ minWidth: 250 }}>Quyền hạn</th>
              {roles.map(role => {
                const isDirty = dirtyRoleIds.includes(role.role_id)
                const isSaving = savingRoleId === role.role_id
                const count = (draftMap[role.role_id] || new Set()).size
                return (
                  <th key={role.role_id} className="rbac-matrix-col">
                    <div className="rbac-matrix-role-head">
                      <code>{role.role_name}</code>
                      <small className="pf-muted">
                        {ROLE_LABELS[role.role_name] || `#${role.role_id}`} · {count} quyền
                      </small>
                      {isDirty ? (
                        <div className="rbac-matrix-col-actions">
                          <button
                            type="button"
                            className="mini-btn rbac-btn-save"
                            onClick={() => handleSaveRole(role)}
                            disabled={isSaving || savingAll}
                          >
                            <Check size={12} aria-hidden="true" /> {isSaving ? 'Lưu...' : 'Lưu'}
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() => resetRoleDraft(role.role_id)}
                            disabled={isSaving || savingAll}
                            title="Hoàn tác thay đổi của vai trò này"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <span className="rbac-synced-label">Đã đồng bộ</span>
                      )}
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading && roles.length === 0 ? (
              <tr>
                <td colSpan={Math.max(2, roles.length + 1)} className="rbac-empty-cell">
                  Đang tải ma trận phân quyền...
                </td>
              </tr>
            ) : roles.length === 0 || filteredPermissions.length === 0 ? (
              <tr>
                <td colSpan={Math.max(2, roles.length + 1)} className="rbac-empty-cell">
                  {roles.length === 0
                    ? 'Chưa có vai trò nào đang hoạt động.'
                    : 'Không tìm thấy quyền hạn phù hợp.'}
                </td>
              </tr>
            ) : (
              filteredPermissions.map(perm => (
                <tr key={perm.permission_id}>
                  <td>
                    <code>{perm.permission_name}</code>
                    {perm.description && (
                      <div className="pf-muted" style={{ fontSize: 12, marginTop: 2 }}>
                        {perm.description}
                      </div>
                    )}
                  </td>
                  {roles.map(role => {
                    const checked = (draftMap[role.role_id] || new Set()).has(perm.permission_id)
                    const locked = isLockedCell(role, perm)
                    return (
                      <td key={role.role_id} className="rbac-matrix-cell">
                        <label
                          className={`rbac-check-wrap ${locked ? 'is-locked' : ''}`}
                          title={
                            locked
                              ? 'ADMIN bắt buộc giữ quyền quản trị người dùng cốt lõi'
                              : `${checked ? 'Bỏ chọn' : 'Chọn'} quyền ${perm.permission_name} cho ${role.role_name}`
                          }
                        >
                          <input
                            type="checkbox"
                            id={`chk-${role.role_id}-${perm.permission_id}`}
                            checked={checked}
                            disabled={locked || savingRoleId === role.role_id || savingAll}
                            onChange={() => handleToggle(role, perm)}
                          />
                          {locked && <Lock size={11} aria-hidden="true" />}
                        </label>
                      </td>
                    )
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
