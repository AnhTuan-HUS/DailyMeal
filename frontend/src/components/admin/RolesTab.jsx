/**
 * @file components/admin/RolesTab.jsx
 * @description Tab Quản trị Vai trò (RBAC Roles) kết nối đầy đủ các endpoint `/api/v1/roles/*`:
 *   - `GET /api/v1/roles?include_inactive=...` (danh sách + lọc trạng thái + tìm kiếm)
 *   - `GET /api/v1/roles/{role_id}` (xem thông tin chi tiết)
 *   - `POST /api/v1/roles` (tạo vai trò mới)
 *   - `PUT /api/v1/roles/{role_id}` (cập nhật tên/mô tả vai trò đang hoạt động)
 *   - `DELETE /api/v1/roles/{role_id}` (vô hiệu hóa / xóa mềm vai trò không mặc định)
 *   - `PATCH /api/v1/roles/{role_id}/rollback` (khôi phục vai trò đã xóa mềm)
 *   - `GET /api/v1/roles/{role_id}/permissions` & `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}`
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Eye,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import { ROLE_LABELS } from '@/services/authApi'
import { isProtectedRole, rolesApi, validateRoleName } from '@/services/rbacApi'

const EMPTY_FORM = { role_name: '', description: '' }

export default function RolesTab() {
  const toast = useToast()

  const [roles, setRoles] = useState([])
  const [includeInactive, setIncludeInactive] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  // Biểu mẫu tạo mới / cập nhật
  const [editingRole, setEditingRole] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [busyRoleId, setBusyRoleId] = useState(null)

  // Panel chi tiết vai trò + danh sách quyền đang gán
  const [detailRole, setDetailRole] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [revokingPermId, setRevokingPermId] = useState(null)

  const loadRoles = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadTick(t => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    rolesApi
      .list({ includeInactive })
      .then(items => {
        if (!active) return
        setRoles(items)
        setError('')
      })
      .catch(ex => {
        if (!active) return
        setError(ex.message || 'Không thể tải danh sách vai trò.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [includeInactive, reloadTick])

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return roles
    return roles.filter(r =>
      r.role_name.toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      String(r.role_id) === q
    )
  }, [roles, searchQuery])

  const activeCount = useMemo(() => roles.filter(r => r.is_active).length, [roles])
  const inactiveCount = roles.length - activeCount

  function startEdit(role) {
    setEditingRole(role)
    setForm({
      role_name: role.role_name,
      description: role.description || '',
    })
    setFormError('')
  }

  function cancelEdit() {
    setEditingRole(null)
    setForm(EMPTY_FORM)
    setFormError('')
  }

  async function openDetail(role) {
    setDetailLoading(true)
    setDetailError('')
    setDetailRole({
      ...role,
      permissions: [],
      detailMeta: null,
    })

    try {
      const [metaRes, permRes] = await Promise.allSettled([
        rolesApi.get(role.role_id),
        role.is_active ? rolesApi.getPermissions(role.role_id) : Promise.resolve(null),
      ])

      const fetchedMeta = metaRes.status === 'fulfilled' ? metaRes.value : null
      const fetchedWithPerms = permRes.status === 'fulfilled' ? permRes.value : null

      setDetailRole({
        ...role,
        ...(fetchedWithPerms || {}),
        permissions: fetchedWithPerms?.permissions || [],
        detailMeta: fetchedMeta,
      })

      if (role.is_active && permRes.status === 'rejected') {
        setDetailError(permRes.reason?.message || 'Không thể tải danh sách quyền của vai trò.')
      }
    } catch (ex) {
      setDetailError(ex.message || 'Không thể tải thông tin chi tiết vai trò.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError('')

    const protectedEdit = editingRole && isProtectedRole(editingRole.role_name)
    const cleanDesc = form.description.trim()

    if (!protectedEdit) {
      const { error: nameErr } = validateRoleName(form.role_name)
      if (nameErr) {
        setFormError(nameErr)
        return
      }
    }

    setSubmitting(true)
    try {
      if (editingRole) {
        const nextName = protectedEdit ? editingRole.role_name : validateRoleName(form.role_name).value
        const prevDesc = (editingRole.description || '').trim()
        if (nextName === editingRole.role_name && cleanDesc === prevDesc) {
          setFormError('Thông tin cập nhật chưa có thay đổi nào.')
          return
        }

        const payload = protectedEdit
          ? { description: cleanDesc || null }
          : { role_name: nextName, description: cleanDesc || null }

        const updated = await rolesApi.update(editingRole.role_id, payload)
        toast(`Đã cập nhật vai trò ${updated.role_name}`)
        cancelEdit()
        await loadRoles()
        if (detailRole?.role_id === updated.role_id) {
          setDetailRole(prev => (prev ? { ...prev, ...updated } : prev))
        }
      } else {
        const created = await rolesApi.create({
          role_name: form.role_name,
          description: cleanDesc || null,
        })
        toast(`Đã tạo vai trò mới ${created.role_name}`)
        setForm(EMPTY_FORM)
        await loadRoles()
      }
    } catch (ex) {
      setFormError(ex.message || 'Không thể lưu vai trò.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(role) {
    if (isProtectedRole(role.role_name)) return
    const ok = window.confirm(
      `Vô hiệu hóa vai trò "${role.role_name}" (ID #${role.role_id})?\nBạn vẫn có thể khôi phục lại vai trò này sau.`
    )
    if (!ok) return

    setBusyRoleId(role.role_id)
    try {
      await rolesApi.remove(role.role_id)
      toast(`Đã vô hiệu hóa vai trò ${role.role_name}`)
      if (editingRole?.role_id === role.role_id) cancelEdit()
      if (detailRole?.role_id === role.role_id) setDetailRole(null)
      await loadRoles()
    } catch (ex) {
      toast(ex.message || 'Không thể vô hiệu hóa vai trò.')
    } finally {
      setBusyRoleId(null)
    }
  }

  async function handleRollback(role) {
    setBusyRoleId(role.role_id)
    try {
      const restored = await rolesApi.rollback(role.role_id)
      toast(`Đã khôi phục vai trò ${restored.role_name}`)
      await loadRoles()
      if (detailRole?.role_id === role.role_id) {
        await openDetail(restored)
      }
    } catch (ex) {
      toast(ex.message || 'Không thể khôi phục vai trò.')
    } finally {
      setBusyRoleId(null)
    }
  }

  async function handleQuickRevokePermission(roleId, perm) {
    const ok = window.confirm(
      `Gỡ quyền "${perm.permission_name}" khỏi vai trò "${detailRole?.role_name}"?`
    )
    if (!ok) return

    setRevokingPermId(perm.permission_id)
    try {
      await rolesApi.removePermission(roleId, perm.permission_id)
      toast(`Đã gỡ quyền ${perm.permission_name} khỏi ${detailRole?.role_name}`)
      setDetailRole(prev =>
        prev
          ? {
              ...prev,
              permissions: (prev.permissions || []).filter(p => p.permission_id !== perm.permission_id),
            }
          : prev
      )
    } catch (ex) {
      toast(ex.message || 'Không thể gỡ quyền hạn khỏi vai trò.')
    } finally {
      setRevokingPermId(null)
    }
  }

  return (
    <div className="rbac-stack">
      {/* Thanh công cụ lọc & thống kê */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          <div className="rbac-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Tìm theo mã vai trò, mô tả hoặc ID..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label="Tìm kiếm vai trò"
            />
          </div>

          <label className="rbac-toggle-label">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={e => {
                setLoading(true)
                setIncludeInactive(e.target.checked)
              }}
            />
            <span>Hiển thị cả vai trò đã vô hiệu hóa</span>
          </label>
        </div>

        <div className="rbac-toolbar-right">
          <span className="rbac-stat-chip">
            <Shield size={13} aria-hidden="true" />
            {activeCount} hoạt động{includeInactive ? ` · ${inactiveCount} đã ẩn` : ''}
          </span>
          <button
            type="button"
            className="btn-plan-outline rbac-icon-btn"
            onClick={loadRoles}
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

      {/* Bảng danh sách vai trò */}
      <div className="rbac-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: 72 }}>ID</th>
              <th>Mã vai trò</th>
              <th>Mô tả</th>
              <th style={{ width: 155 }}>Trạng thái</th>
              <th style={{ width: 250, textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading && roles.length === 0 ? (
              <tr>
                <td colSpan={5} className="rbac-empty-cell">Đang tải danh sách vai trò...</td>
              </tr>
            ) : filteredRoles.length === 0 ? (
              <tr>
                <td colSpan={5} className="rbac-empty-cell">
                  Không tìm thấy vai trò phù hợp.
                </td>
              </tr>
            ) : (
              filteredRoles.map(role => {
                const locked = isProtectedRole(role.role_name)
                const isBusy = busyRoleId === role.role_id
                return (
                  <tr key={role.role_id} className={!role.is_active ? 'rbac-row-inactive' : ''}>
                    <td><code>#{role.role_id}</code></td>
                    <td>
                      <div className="rbac-code-cell">
                        <code>{role.role_name}</code>
                        {locked && (
                          <span className="rbac-tag rbac-tag--system" title="Vai trò mặc định hệ thống">
                            <Lock size={11} aria-hidden="true" /> Hệ thống
                          </span>
                        )}
                      </div>
                      {ROLE_LABELS[role.role_name] && (
                        <div className="pf-muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                          {ROLE_LABELS[role.role_name]}
                        </div>
                      )}
                    </td>
                    <td>{role.description || <span className="pf-muted">Chưa có mô tả</span>}</td>
                    <td>
                      <span className={`rbac-status ${role.is_active ? 'is-active' : 'is-inactive'}`}>
                        {role.is_active ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}
                      </span>
                    </td>
                    <td>
                      <div className="rbac-actions" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => openDetail(role)}
                          title="Xem chi tiết và quyền hạn của vai trò"
                        >
                          <Eye size={13} aria-hidden="true" /> Chi tiết
                        </button>

                        {role.is_active ? (
                          <>
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => startEdit(role)}
                              disabled={isBusy}
                            >
                              <Pencil size={13} aria-hidden="true" /> Sửa
                            </button>
                            <button
                              type="button"
                              className="mini-btn rbac-btn-danger"
                              onClick={() => handleDelete(role)}
                              disabled={locked || isBusy}
                              title={locked ? 'Không thể xóa vai trò mặc định hệ thống' : 'Vô hiệu hóa vai trò'}
                            >
                              <Trash2 size={13} aria-hidden="true" /> Ẩn
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="mini-btn rbac-btn-restore"
                            onClick={() => handleRollback(role)}
                            disabled={isBusy}
                          >
                            <RotateCcw size={13} aria-hidden="true" /> Khôi phục
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Panel chi tiết vai trò & quyền đang gán */}
      {detailRole && (
        <div className="panel rbac-detail-card">
          <div className="rbac-detail-head">
            <div>
              <h4 style={{ margin: 0 }}>
                Chi tiết vai trò: <code>{detailRole.role_name}</code> (#{detailRole.role_id})
              </h4>
              <p className="pf-muted" style={{ margin: '4px 0 0', fontSize: 12.5 }}>
                {detailRole.description || 'Chưa có mô tả chi tiết cho vai trò này.'}
              </p>
            </div>
            <button
              type="button"
              className="btn-plan-outline rbac-icon-btn"
              onClick={() => setDetailRole(null)}
              aria-label="Đóng chi tiết vai trò"
            >
              <X size={14} aria-hidden="true" /> Đóng
            </button>
          </div>

          {detailLoading ? (
            <p className="pf-muted" style={{ marginTop: 12 }}>Đang tải danh sách quyền hạn...</p>
          ) : detailError ? (
            <div className="auth-error" role="alert" style={{ marginTop: 12 }}>{detailError}</div>
          ) : !detailRole.is_active ? (
            <p className="pf-muted" style={{ marginTop: 12 }}>
              Vai trò đang ở trạng thái vô hiệu hóa. Hãy khôi phục để xem và quản lý danh sách quyền hạn.
            </p>
          ) : (
            <div style={{ marginTop: 14 }}>
              <div className="rbac-sub-label">
                Quyền hạn đang gán ({detailRole.permissions?.length || 0})
              </div>
              {detailRole.permissions?.length > 0 ? (
                <div className="rbac-chip-list">
                  {detailRole.permissions.map(perm => (
                    <span key={perm.permission_id} className="rbac-perm-chip">
                      <code>{perm.permission_name}</code>
                      {perm.description && <small>· {perm.description}</small>}
                      <button
                        type="button"
                        className="rbac-chip-remove"
                        onClick={() => handleQuickRevokePermission(detailRole.role_id, perm)}
                        disabled={revokingPermId === perm.permission_id}
                        aria-label={`Gỡ quyền ${perm.permission_name} khỏi ${detailRole.role_name}`}
                        title="Gỡ quyền này khỏi vai trò"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="pf-muted" style={{ marginTop: 6, fontSize: 13 }}>
                  Vai trò này chưa được gán quyền hạn nào. Bạn có thể gán ở tab “Phân quyền vai trò”.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Biểu mẫu Tạo mới / Cập nhật vai trò cân đối toàn chiều rộng 2 cột */}
      <form className="panel admin-form-card" onSubmit={handleSubmit} noValidate>
        <div className="admin-form-head">
          <div>
            <span className="admin-form-kicker">
              {editingRole ? `CHỈNH SỬA #${editingRole.role_id}` : 'VAI TRÒ MỚI'}
            </span>
            <h4 className="admin-form-title">
              {editingRole
                ? `Cập nhật vai trò ${editingRole.role_name}`
                : 'Thêm vai trò mới'}
            </h4>
          </div>
          {editingRole && (
            <button type="button" className="btn-plan-outline rbac-icon-btn" onClick={cancelEdit}>
              <X size={14} aria-hidden="true" /> Hủy sửa
            </button>
          )}
        </div>

        <div className="admin-grid-2">
          <div className="admin-field">
            <label htmlFor="role-name-input">Mã vai trò *</label>
            <input
              id="role-name-input"
              placeholder="VD: NUTRITION_EXPERT"
              value={form.role_name}
              disabled={Boolean(editingRole && isProtectedRole(editingRole.role_name))}
              onChange={e => {
                setForm(f => ({ ...f, role_name: e.target.value.toUpperCase() }))
                if (formError) setFormError('')
              }}
            />
            {editingRole && isProtectedRole(editingRole.role_name) && (
              <small className="pf-muted">
                Vai trò mặc định hệ thống chỉ cho phép cập nhật mô tả.
              </small>
            )}
          </div>

          <div className="admin-field">
            <label htmlFor="role-desc-input">Mô tả vai trò</label>
            <input
              id="role-desc-input"
              placeholder="Mô tả phạm vi công việc của vai trò này"
              value={form.description}
              onChange={e => {
                setForm(f => ({ ...f, description: e.target.value }))
                if (formError) setFormError('')
              }}
            />
          </div>
        </div>

        {formError && (
          <div className="auth-error" role="alert">
            {formError}
          </div>
        )}

        <div className="admin-form-footer">
          <button
            id="role-submit-btn"
            type="submit"
            className="admin-btn-primary"
            disabled={submitting}
          >
            {editingRole ? <Pencil size={15} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            <span>
              {submitting
                ? 'Đang lưu...'
                : editingRole
                  ? 'Lưu thay đổi'
                  : 'Tạo vai trò'}
            </span>
          </button>
        </div>
      </form>
    </div>
  )
}
