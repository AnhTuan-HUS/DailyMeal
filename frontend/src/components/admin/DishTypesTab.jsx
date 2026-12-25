/**
 * @file components/admin/DishTypesTab.jsx
 * @description Tab Quản trị Danh mục Loại món ăn kết nối trọn bộ 5/5 endpoint `/api/v1/dish-types`:
 *   - `GET /api/v1/dish-types?q=...` (danh sách & tìm kiếm trực tiếp theo tên)
 *   - `GET /api/v1/dish-types/{dish_type_id}` (xem chi tiết loại món ăn kèm số lượng công thức liên quan)
 *   - `POST /api/v1/dish-types` (thêm loại món ăn mới — ADMIN, CONTENT_EDITOR)
 *   - `PUT /api/v1/dish-types/{dish_type_id}` (cập nhật tên loại món ăn — ADMIN, CONTENT_EDITOR)
 *   - `DELETE /api/v1/dish-types/{dish_type_id}` (xóa loại món ăn nếu chưa bị ràng buộc bởi công thức)
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Check,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tags,
  Trash2,
  X,
} from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import { dishTypesApi, recipesApi, validateDishTypeName } from '@/services/recipesApi'

const QUICK_SUGGESTIONS = ['Món chay', 'Món xào', 'Món kho', 'Món nướng', 'Tráng miệng', 'Đồ uống']

/**
 * Giao diện quản trị danh mục Loại món ăn với thanh tìm kiếm máy chủ, bảng thao tác nhanh,
 * xác nhận xóa ngay trong hàng, thẻ xem chi tiết kèm công thức liên quan và biểu mẫu thêm/sửa.
 *
 * @param {{ onShowRecipe?: (recipeId: number) => void }} props
 * @returns {JSX.Element}
 */
export default function DishTypesTab({ onShowRecipe }) {
  const toast = useToast()

  // Trạng thái danh sách & tìm kiếm theo query `q` từ Backend
  const [dishTypes, setDishTypes] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [settledKey, setSettledKey] = useState('')
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const currentFetchKey = `${debouncedQuery}:${reloadTick}`
  const loading = settledKey !== currentFetchKey

  // Trạng thái biểu mẫu Thêm mới / Chỉnh sửa
  const [editingItem, setEditingItem] = useState(null)
  const [nameInput, setNameInput] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Trạng thái xác nhận xóa ngay trong hàng & xóa đang xử lý
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  // Thẻ chi tiết loại món ăn (`GET /api/v1/dish-types/{id}`) + thống kê công thức liên quan
  const [detailItem, setDetailItem] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailRecipes, setDetailRecipes] = useState({ total: 0, samples: [] })

  // Trì hoãn từ khóa tìm kiếm 220ms để tránh gọi API liên tục khi gõ
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim())
    }, 220)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const triggerReload = useCallback(() => {
    setError('')
    setReloadTick(t => t + 1)
  }, [])

  // Tải danh sách loại món ăn từ `GET /api/v1/dish-types?q=...`
  useEffect(() => {
    let active = true
    dishTypesApi
      .list({ q: debouncedQuery })
      .then(items => {
        if (!active) return
        setDishTypes(items)
        setError('')
      })
      .catch(ex => {
        if (!active) return
        setError(ex.message || 'Không thể tải danh mục loại món ăn.')
      })
      .finally(() => {
        if (active) setSettledKey(currentFetchKey)
      })
    return () => {
      active = false
    }
  }, [debouncedQuery, currentFetchKey])

  // Danh sách gợi ý nhanh loại bỏ các tên đã tồn tại trong CSDL
  const availableSuggestions = useMemo(() => {
    const existing = new Set(dishTypes.map(dt => dt.dish_type_name.toLowerCase()))
    return QUICK_SUGGESTIONS.filter(s => !existing.has(s.toLowerCase()))
  }, [dishTypes])

  /** Mở chế độ chỉnh sửa cho một loại món ăn có sẵn. */
  function startEdit(item) {
    setEditingItem(item)
    setNameInput(item.dish_type_name)
    setFormError('')
    setActionError('')
    setConfirmDeleteId(null)
  }

  /** Thoát chế độ chỉnh sửa và đưa biểu mẫu về trạng thái thêm mới. */
  function cancelEdit() {
    setEditingItem(null)
    setNameInput('')
    setFormError('')
  }

  /**
   * Tra cứu chi tiết loại món ăn trực tiếp qua `GET /api/v1/dish-types/{id}`
   * đồng thời lấy số lượng và một vài công thức mẫu đang thuộc loại món này.
   */
  async function openDetail(item) {
    setDetailLoading(true)
    setDetailItem(item)
    setDetailRecipes({ total: 0, samples: [] })
    setActionError('')

    try {
      const [freshType, recipeRes] = await Promise.all([
        dishTypesApi.get(item.dish_type_id),
        recipesApi
          .list({ dish_type_id: item.dish_type_id, page: 1, limit: 4 })
          .catch(() => ({ items: [], meta: { total_items: 0 } })),
      ])
      if (freshType) setDetailItem(freshType)
      setDetailRecipes({
        total: Number(recipeRes?.meta?.total_items ?? recipeRes?.items?.length ?? 0),
        samples: Array.isArray(recipeRes?.items) ? recipeRes.items : [],
      })
    } catch (ex) {
      toast(ex.message || 'Không thể tải chi tiết loại món ăn.')
    } finally {
      setDetailLoading(false)
    }
  }

  /** Xử lý gửi biểu mẫu Thêm mới (`POST`) hoặc Cập nhật (`PUT`). */
  async function handleSubmit(e) {
    e.preventDefault()
    setFormError('')
    setActionError('')

    const { value: cleanName, error: validationErr } = validateDishTypeName(nameInput)
    if (validationErr) {
      setFormError(validationErr)
      return
    }

    if (editingItem && cleanName === editingItem.dish_type_name) {
      setFormError('Tên loại món ăn chưa có thay đổi nào.')
      return
    }

    setSubmitting(true)
    try {
      if (editingItem) {
        const updated = await dishTypesApi.update(editingItem.dish_type_id, {
          dish_type_name: cleanName,
        })
        toast(`Đã cập nhật loại món ăn thành “${updated.label}”`)
        if (detailItem?.dish_type_id === updated.dish_type_id) {
          setDetailItem(updated)
        }
        cancelEdit()
        triggerReload()
      } else {
        const created = await dishTypesApi.create({ dish_type_name: cleanName })
        toast(`Đã thêm loại món ăn mới “${created.label}”`)
        setNameInput('')
        triggerReload()
      }
    } catch (ex) {
      setFormError(ex.message || 'Không thể lưu loại món ăn.')
    } finally {
      setSubmitting(false)
    }
  }

  /** Xử lý xóa loại món ăn qua `DELETE /api/v1/dish-types/{id}` sau khi người dùng xác nhận. */
  async function handleConfirmDelete(item) {
    setBusyId(item.dish_type_id)
    setActionError('')
    try {
      await dishTypesApi.remove(item.dish_type_id)
      toast(`Đã xóa loại món ăn “${item.label}” (#${item.dish_type_id})`)
      setConfirmDeleteId(null)
      if (editingItem?.dish_type_id === item.dish_type_id) cancelEdit()
      if (detailItem?.dish_type_id === item.dish_type_id) setDetailItem(null)
      triggerReload()
    } catch (ex) {
      setActionError(
        ex.message ||
          `Không thể xóa loại món ăn “${item.label}” (có thể đang được công thức sử dụng).`
      )
      setConfirmDeleteId(null)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="rbac-stack">
      {/* Thanh công cụ tìm kiếm & thống kê danh mục loại món ăn */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          <div className="rbac-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Tìm loại món ăn theo tên (VD: main, soup, Món chay)..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label="Tìm kiếm loại món ăn"
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              className="mini-btn"
              onClick={() => setSearchQuery('')}
            >
              <X size={13} aria-hidden="true" /> Xóa lọc
            </button>
          )}
        </div>

        <div className="rbac-toolbar-right">
          <span className="rbac-stat-chip">
            <Tags size={13} aria-hidden="true" />
            {dishTypes.length} loại món ăn
          </span>
          <button
            type="button"
            className="btn-plan-outline rbac-icon-btn"
            onClick={triggerReload}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'rbac-spin' : ''} aria-hidden="true" />
            Tải lại
          </button>
        </div>
      </div>

      {/* Thông báo lỗi tải danh sách hoặc lỗi ràng buộc khi xóa */}
      {(error || actionError) && (
        <div className="auth-error dt-error-banner" role="alert">
          <AlertTriangle size={15} strokeWidth={2.2} aria-hidden="true" />
          <span>{error || actionError}</span>
        </div>
      )}

      {/* Bố cục 2 cột: Bảng danh mục (trái) + Biểu mẫu thêm/sửa gọn gàng (phải) */}
      <div className="dt-workspace">
        <div className="dt-table-col">
          <div className="rbac-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 76 }}>ID</th>
                  <th>Tên loại món (`dish_type_name`)</th>
                  <th>Nhãn hiển thị</th>
                  <th style={{ width: 250 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading && dishTypes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="rbac-empty-cell">
                      Đang tải danh mục loại món ăn...
                    </td>
                  </tr>
                ) : dishTypes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="rbac-empty-cell">
                      {debouncedQuery
                        ? `Không tìm thấy loại món ăn nào khớp “${debouncedQuery}”.`
                        : 'Chưa có loại món ăn nào trong hệ thống.'}
                    </td>
                  </tr>
                ) : (
                  dishTypes.map(item => {
                    const isBusy = busyId === item.dish_type_id
                    const isEditing = editingItem?.dish_type_id === item.dish_type_id
                    const isConfirming = confirmDeleteId === item.dish_type_id
                    return (
                      <tr
                        key={item.dish_type_id}
                        className={isEditing ? 'dt-row-editing' : ''}
                      >
                        <td>
                          <code>#{item.dish_type_id}</code>
                        </td>
                        <td>
                          <code className="dt-code-pill">{item.dish_type_name}</code>
                        </td>
                        <td>
                          <strong>{item.label}</strong>
                        </td>
                        <td>
                          {isConfirming ? (
                            <div className="dt-inline-confirm">
                              <span>Xóa #{item.dish_type_id}?</span>
                              <button
                                type="button"
                                className="mini-btn dt-btn-confirm-del"
                                onClick={() => handleConfirmDelete(item)}
                                disabled={isBusy}
                              >
                                <Check size={12} strokeWidth={2.4} aria-hidden="true" />
                                {isBusy ? 'Đang xóa...' : 'Xác nhận'}
                              </button>
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={isBusy}
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <div className="rbac-actions">
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() => openDetail(item)}
                                disabled={isBusy}
                              >
                                <Eye size={13} aria-hidden="true" /> Chi tiết
                              </button>
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() => startEdit(item)}
                                disabled={isBusy}
                              >
                                <Pencil size={13} aria-hidden="true" /> Sửa
                              </button>
                              <button
                                type="button"
                                className="mini-btn rbac-btn-danger"
                                onClick={() => {
                                  setActionError('')
                                  setConfirmDeleteId(item.dish_type_id)
                                }}
                                disabled={isBusy}
                              >
                                <Trash2 size={13} aria-hidden="true" /> Xóa
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Thẻ xem chi tiết loại món ăn (`GET /api/v1/dish-types/{id}`) + danh sách món mẫu */}
          {detailItem && (
            <div className="panel rbac-detail-card dt-detail-card">
              <div className="rbac-detail-head">
                <div>
                  <h4 style={{ margin: 0 }}>
                    Chi tiết loại món ăn: <strong>{detailItem.label}</strong>{' '}
                    <code>#{detailItem.dish_type_id}</code>
                  </h4>
                  <p className="pf-muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                    Mã lưu CSDL: <code>{detailItem.dish_type_name}</code> · Hiện có{' '}
                    <strong>{detailLoading ? '...' : detailRecipes.total}</strong> công thức đang gắn loại này
                  </p>
                </div>
                <div className="rbac-actions">
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => startEdit(detailItem)}
                  >
                    <Pencil size={13} aria-hidden="true" /> Chỉnh sửa
                  </button>
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => setDetailItem(null)}
                    aria-label="Đóng chi tiết"
                  >
                    <X size={13} aria-hidden="true" /> Đóng
                  </button>
                </div>
              </div>

              {detailLoading ? (
                <p className="pf-muted" style={{ marginTop: 12, fontSize: 13 }}>
                  Đang tải dữ liệu chi tiết từ máy chủ...
                </p>
              ) : (
                <div className="dt-detail-recipes">
                  <div className="dt-detail-recipes-head">
                    <BookOpen size={14} aria-hidden="true" />
                    <span>
                      {detailRecipes.total > 0
                        ? `Một số công thức thuộc nhóm “${detailItem.label}”:`
                        : 'Chưa có công thức nào tham chiếu loại món này (có thể xóa an toàn).'}
                    </span>
                  </div>
                  {detailRecipes.samples.length > 0 && (
                    <div className="dt-recipe-chips">
                      {detailRecipes.samples.map(recipe => (
                        <button
                          key={recipe.id}
                          type="button"
                          className="dt-recipe-chip"
                          onClick={() => onShowRecipe && onShowRecipe(recipe.id)}
                          disabled={!onShowRecipe}
                        >
                          <span>{recipe.name}</span>
                          <small>#{recipe.id}</small>
                        </button>
                      ))}
                      {detailRecipes.total > detailRecipes.samples.length && (
                        <span className="dt-recipe-more">
                          +{detailRecipes.total - detailRecipes.samples.length} món khác
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cột phải: Biểu mẫu Thêm mới / Cập nhật loại món ăn */}
        <form className="panel dt-form-card" onSubmit={handleSubmit}>
          <div className="dt-form-head">
            <div>
              <span className="dt-form-kicker">
                {editingItem ? `CHỈNH SỬA #${editingItem.dish_type_id}` : 'DANH MỤC MỚI'}
              </span>
              <h4>{editingItem ? 'Cập nhật loại món ăn' : 'Thêm loại món ăn mới'}</h4>
            </div>
            {editingItem && (
              <button
                type="button"
                className="mini-btn"
                onClick={cancelEdit}
              >
                <X size={13} aria-hidden="true" /> Hủy
              </button>
            )}
          </div>

          <div className="dt-field">
            <div className="dt-field-label-row">
              <label htmlFor="dt-name-input">Tên loại món ăn *</label>
              <span className="dt-char-count">{nameInput.trim().length}/100</span>
            </div>
            <input
              id="dt-name-input"
              type="text"
              maxLength={100}
              value={nameInput}
              onChange={e => {
                setNameInput(e.target.value)
                if (formError) setFormError('')
              }}
              placeholder="VD: Món chay, Món xào, Tráng miệng..."
              autoComplete="off"
            />
            <small className="pf-muted">
              Tên không phân biệt hoa/thường khi kiểm tra trùng lặp. Hỗ trợ 1–100 ký tự.
            </small>
          </div>

          {/* Gợi ý nhanh khi tạo loại món mới */}
          {!editingItem && availableSuggestions.length > 0 && (
            <div className="dt-suggestions">
              <span>Gợi ý nhanh:</span>
              <div className="dt-suggestion-chips">
                {availableSuggestions.map(label => (
                  <button
                    key={label}
                    type="button"
                    className="dt-suggestion-chip"
                    onClick={() => {
                      setNameInput(label)
                      setFormError('')
                    }}
                  >
                    + {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {formError && (
            <div className="auth-error" role="alert" style={{ marginTop: 10 }}>
              {formError}
            </div>
          )}

          <div className="dt-form-actions">
            <button
              type="submit"
              className="primary dt-submit-btn"
              disabled={submitting}
            >
              {editingItem ? (
                <>
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>{submitting ? 'Đang lưu...' : 'Lưu cập nhật'}</span>
                </>
              ) : (
                <>
                  <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>{submitting ? 'Đang tạo...' : 'Thêm loại món ăn'}</span>
                </>
              )}
            </button>
          </div>

          <p className="dt-permission-note">
            Thao tác thêm, sửa, xóa yêu cầu vai trò <strong>ADMIN</strong> hoặc{' '}
            <strong>CONTENT_EDITOR</strong>. Loại món đang có công thức sử dụng sẽ được hệ thống
            bảo vệ không cho xóa để tránh lỗi dữ liệu.
          </p>
        </form>
      </div>
    </div>
  )
}
