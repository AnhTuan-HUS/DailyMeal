/**
 * @file components/admin/PermissionsTab.jsx
 * @description Tab Quản trị Quyền hạn (RBAC Permissions) kết nối trọn bộ 6/6 endpoint `/api/v1/permissions/*`:
 *   - `GET /api/v1/permissions?include_inactive=...`
 *   - `GET /api/v1/permissions/{permission_id}`
 *   - `POST /api/v1/permissions`
 *   - `PUT /api/v1/permissions/{permission_id}`
 *   - `DELETE /api/v1/permissions/{permission_id}` (xóa mềm)
 *   - `PATCH /api/v1/permissions/{permission_id}/rollback` (khôi phục)
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Eye,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import { permissionsApi, validatePermissionName } from '@/services/rbacApi'

const EMPTY_FORM = { permission_name: '', description: '' }

export default function PermissionsTab() {
  const toast = useToast()

  const [permissions, setPermissions] = useState([])
  const [includeInactive, setIncludeInactive] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  // Biểu mẫu thêm / sửa
  const [editingPerm, setEditingPerm] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [busyPermId, setBusyPermId] = useState(null)

  // Panel chi tiết quyền hạn (`GET /api/v1/permissions/{permission_id}`)
  const [detailPerm, setDetailPerm] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadPermissions = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadTick(t => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    permissionsApi
      .list({ includeInactive })
      .then(items => {
        if (!active) return
        setPermissions(items)
        setError('')
      })
      .catch(ex => {
        if (!active) return
        setError(ex.message || 'Không thể tải danh sách quyền hạn.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [includeInactive, reloadTick])

  const filteredPermissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return permissions
    return permissions.filter(p =>
      p.permission_name.toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q) ||
      String(p.permission_id) === q
    )
  }, [permissions, searchQuery])

  const activeCount = useMemo(() => permissions.filter(p => p.is_active).length, [permissions])
  const inactiveCount = permissions.length - activeCount

  function startEdit(perm) {
    setEditingPerm(perm)
    setForm({
      permission_name: perm.permission_name,
      description: perm.description || '',
    })
    setFormError('')
  }

  function cancelEdit() {
    setEditingPerm(null)
    setForm(EMPTY_FORM)
    setFormError('')
  }

  async function openDetail(perm) {
    setDetailLoading(true)
    setDetailPerm(perm)
    try {
      const fresh = await permissionsApi.get(perm.permission_id)
      if (fresh) setDetailPerm(fresh)
    } catch (ex) {
      toast(ex.message || 'Không thể tải chi tiết quyền hạn.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError('')

    const { value: cleanName, error: nameErr } = validatePermissionName(form.permission_name)
    if (nameErr) {
      setFormError(nameErr)
      return
    }
    const cleanDesc = form.description.trim()

    setSubmitting(true)
    try {
      if (editingPerm) {
        const prevDesc = (editingPerm.description || '').trim()
        if (cleanName === editingPerm.permission_name && cleanDesc === prevDesc) {
          setFormError('Thông tin cập nhật chưa có thay đổi nào.')
          return
        }
        const updated = await permissionsApi.update(editingPerm.permission_id, {
          permission_name: cleanName,
          description: cleanDesc || null,
        })
        toast(`Đã cập nhật quyền hạn ${updated.permission_name}`)
        cancelEdit()
        await loadPermissions()
        if (detailPerm?.permission_id === updated.permission_id) {
          setDetailPerm(updated)
        }
      } else {
        const created = await permissionsApi.create({
          permission_name: cleanName,
          description: cleanDesc || null,
        })
        toast(`Đã thêm quyền hạn mới ${created.permission_name}`)
        setForm(EMPTY_FORM)
        await loadPermissions()
      }
    } catch (ex) {
      setFormError(ex.message || 'Không thể lưu quyền hạn.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(perm) {
    const ok = window.confirm(
      `Vô hiệu hóa quyền hạn "${perm.permission_name}" (ID #${perm.permission_id})?\n` +
      'Lưu ý: Quyền đang được gán cho vai trò cần được gỡ trước khi vô hiệu hóa.'
    )
    if (!ok) return

    setBusyPermId(perm.permission_id)
    try {
      await permissionsApi.remove(perm.permission_id)
      toast(`Đã vô hiệu hóa quyền hạn ${perm.permission_name}`)
      if (editingPerm?.permission_id === perm.permission_id) cancelEdit()
      if (detailPerm?.permission_id === perm.permission_id) setDetailPerm(null)
      await loadPermissions()
    } catch (ex) {
      toast(ex.message || 'Không thể vô hiệu hóa quyền hạn.')
    } finally {
      setBusyPermId(null)
    }
  }

  async function handleRollback(perm) {
    setBusyPermId(perm.permission_id)
    try {
      const restored = await permissionsApi.rollback(perm.permission_id)
      toast(`Đã khôi phục quyền hạn ${restored.permission_name}`)
      await loadPermissions()
      if (detailPerm?.permission_id === perm.permission_id) {
        setDetailPerm(restored)
      }
    } catch (ex) {
      toast(ex.message || 'Không thể khôi phục quyền hạn.')
    } finally {
      setBusyPermId(null)
    }
  }

  return (
    <div className="rbac-stack">
      {/* Thanh công cụ tìm kiếm & lọc */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          <div className="rbac-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Tìm theo mã quyền, mô tả hoặc ID..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label="Tìm kiếm quyền hạn"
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
            <span>Hiển thị cả quyền đã vô hiệu hóa</span>
          </label>
        </div>

        <div className="rbac-toolbar-right">
          <span className="rbac-stat-chip">
            <KeyRound size={13} aria-hidden="true" />
            {activeCount} hoạt động{includeInactive ? ` · ${inactiveCount} đã ẩn` : ''}
          </span>
          <button
            type="button"
            className="btn-plan-outline rbac-icon-btn"
            onClick={loadPermissions}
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

      {/* Bảng danh mục quyền hạn */}
      <div className="rbac-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: 72 }}>ID</th>
              <th>Mã quyền hạn</th>
              <th>Mô tả</th>
              <th style={{ width: 155 }}>Trạng thái</th>
              <th style={{ width: 250, textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading && permissions.length === 0 ? (
              <tr>
                <td colSpan={5} className="rbac-empty-cell">Đang tải danh sách quyền hạn...</td>
              </tr>
            ) : filteredPermissions.length === 0 ? (
              <tr>
                <td colSpan={5} className="rbac-empty-cell">Không tìm thấy quyền hạn phù hợp.</td>
              </tr>
            ) : (
              filteredPermissions.map(perm => {
                const isBusy = busyPermId === perm.permission_id
                return (
                  <tr key={perm.permission_id} className={!perm.is_active ? 'rbac-row-inactive' : ''}>
                    <td><code>#{perm.permission_id}</code></td>
                    <td><code>{perm.permission_name}</code></td>
                    <td>{perm.description || <span className="pf-muted">Chưa có mô tả</span>}</td>
                    <td>
                      <span className={`rbac-status ${perm.is_active ? 'is-active' : 'is-inactive'}`}>
                        {perm.is_active ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}
                      </span>
                    </td>
                    <td>
                      <div className="rbac-actions" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => openDetail(perm)}
                        >
                          <Eye size={13} aria-hidden="true" /> Chi tiết
                        </button>

                        {perm.is_active ? (
                          <>
                            <button
                              type="button"
                              className="mini-btn"
                              onClick={() => startEdit(perm)}
                              disabled={isBusy}
                            >
                              <Pencil size={13} aria-hidden="true" /> Sửa
                            </button>
                            <button
                              type="button"
                              className="mini-btn rbac-btn-danger"
                              onClick={() => handleDelete(perm)}
                              disabled={isBusy}
                            >
                              <Trash2 size={13} aria-hidden="true" /> Ẩn
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="mini-btn rbac-btn-restore"
                            onClick={() => handleRollback(perm)}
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

      {/* Panel chi tiết quyền hạn */}
      {detailPerm && (
        <div className="panel rbac-detail-card">
          <div className="rbac-detail-head">
            <div>
              <h4 style={{ margin: 0 }}>
                Chi tiết quyền hạn: <code>{detailPerm.permission_name}</code> (#{detailPerm.permission_id})
              </h4>
              {detailLoading && (
                <p className="pf-muted" style={{ margin: '4px 0 0', fontSize: 12.5 }}>
                  Đang tải thông tin chi tiết...
                </p>
              )}
            </div>
            <button
              type="button"
              className="btn-plan-outline rbac-icon-btn"
              onClick={() => setDetailPerm(null)}
              aria-label="Đóng chi tiết quyền hạn"
            >
              <X size={14} aria-hidden="true" /> Đóng
            </button>
          </div>

          <div className="rbac-meta-grid">
            <div>
              <span className="pf-muted">ID quyền hạn</span>
              <strong>#{detailPerm.permission_id}</strong>
            </div>
            <div>
              <span className="pf-muted">Mã quyền</span>
              <strong><code>{detailPerm.permission_name}</code></strong>
            </div>
            <div>
              <span className="pf-muted">Trạng thái</span>
              <strong>{detailPerm.is_active ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</strong>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <span className="pf-muted">Mô tả</span>
              <strong>{detailPerm.description || 'Chưa có mô tả'}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Biểu mẫu Tạo mới / Cập nhật quyền hạn cân đối toàn chiều rộng 2 cột */}
      <form className="panel admin-form-card" onSubmit={handleSubmit} noValidate>
        <div className="admin-form-head">
          <div>
            <span className="admin-form-kicker">
              {editingPerm ? `CHỈNH SỬA #${editingPerm.permission_id}` : 'QUYỀN HẠN MỚI'}
            </span>
            <h4 className="admin-form-title">
              {editingPerm
                ? `Cập nhật quyền hạn #${editingPerm.permission_id}`
                : 'Thêm quyền hạn mới'}
            </h4>
          </div>
          {editingPerm && (
            <button type="button" className="btn-plan-outline rbac-icon-btn" onClick={cancelEdit}>
              <X size={14} aria-hidden="true" /> Hủy sửa
            </button>
          )}
        </div>

        <div className="admin-grid-2">
          <div className="admin-field">
            <label htmlFor="perm-name">Mã quyền hạn *</label>
            <input
              id="perm-name"
              placeholder="VD: view_reports, manage_menus"
              value={form.permission_name}
              onChange={e => {
                setForm(f => ({ ...f, permission_name: e.target.value.toLowerCase() }))
                if (formError) setFormError('')
              }}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="perm-desc">Mô tả quyền hạn</label>
            <input
              id="perm-desc"
              placeholder="Mô tả chức năng được phép thực hiện"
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
            id="perm-add"
            type="submit"
            className="admin-btn-primary"
            disabled={submitting}
          >
            {editingPerm ? <Pencil size={15} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            <span>
              {submitting
                ? 'Đang lưu...'
                : editingPerm
                  ? 'Lưu thay đổi'
                  : 'Thêm quyền hạn'}
            </span>
          </button>
        </div>
      </form>
    </div>
  )
}
