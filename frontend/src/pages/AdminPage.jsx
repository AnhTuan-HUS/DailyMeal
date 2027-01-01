/**
 * @file pages/AdminPage.jsx
 * @description Khu vực Quản trị hệ thống & Nội dung (System & Content Administration Page).
 * Kết nối trực tiếp với toàn bộ Backend API đã triển khai:
 *   1. Quản lý Công thức món ăn (`GET`, `GET/{id}`, `POST`, `PUT/{id}`, `DELETE/{id}` `/api/v1/recipes`).
 *   2. Quản lý Danh mục Nguyên liệu & Dinh dưỡng (`GET`, `GET/{id}`, `POST`, `PUT/{id}`, `DELETE/{id}` `/api/v1/ingredients`).
 *   3. Quản trị phân quyền RBAC (`Roles`, `Permissions`, `Users`).
 */
import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Carrot,
  Check,
  Eye,
  Grid3x3,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Tags,
  Trash2,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { dishTypesApi, ingredientsApi, recipesApi, COOKING_METHODS } from '@/services'
import RolesTab from '@/components/admin/RolesTab'
import PermissionsTab from '@/components/admin/PermissionsTab'
import RolePermissionMatrixTab from '@/components/admin/RolePermissionMatrixTab'
import UsersRoleTab from '@/components/admin/UsersRoleTab'
import DishTypesTab from '@/components/admin/DishTypesTab'

const TABS = [
  ['recipes', 'Công thức món ăn', 'recipe:edit', UtensilsCrossed],
  ['dish-types', 'Loại món ăn', 'recipe:edit', Tags],
  ['ingredients', 'Nguyên liệu & Dinh dưỡng', 'ingredient:edit', Carrot],
  ['roles', 'Vai trò', 'role:manage', Shield],
  ['permissions', 'Quyền hạn', 'permission:manage', KeyRound],
  ['matrix', 'Phân quyền vai trò', 'role:manage', Grid3x3],
  ['users', 'Gán vai trò tài khoản', 'user:manage', Users],
]

// Danh mục chuẩn 14 nhóm thực phẩm (food_group) khớp 100% bảng `ingredient` trong PostgreSQL
const FOOD_GROUPS = [
  'Ngũ cốc và sản phẩm chế biến',
  'Khoai củ và sản phẩm chế biến',
  'Hạt, quả giàu đạm, béo và sản phẩm chế biến',
  'Rau, quả, củ dùng làm rau',
  'Quả chín',
  'Dầu, mỡ, bơ',
  'Thịt và sản phẩm chế biến',
  'Thủy sản và sản phẩm chế biến',
  'Trứng và sản phẩm chế biến',
  'Sữa và sản phẩm chế biến',
  'Đồ hộp',
  'Đồ ngọt (đường, bánh, mứt, kẹo)',
  'Gia vị, nước chấm',
  'Nước giải khát, bia, rượu',
]

// Danh mục chuẩn 4 quầy chợ (market_stall) khớp 100% bảng `ingredient` trong PostgreSQL
const MARKET_STALLS = [
  'Quầy rau củ',
  'Quầy thịt cá',
  'Quầy đậu phụ & chế biến',
  'Quầy gia vị & đồ khô',
]

export default function AdminPage({ onShowRecipe }) {
  const { hasPermission } = useAuth()
  const visible = TABS.filter(t => hasPermission(t[2]))
  const [tab, setTab] = useState(visible[0]?.[0])

  if (!visible.length) {
    return <div className="panel">Bạn không có quyền truy cập khu vực quản trị.</div>
  }

  return (
    <section id="page-admin">
      <div className="admin-page-head">
        <p className="page-intro" style={{ margin: 0 }}>
          Quản trị kho công thức món ăn, nguyên liệu dinh dưỡng, phân quyền và tài khoản người dùng.
        </p>
      </div>

      <div className="tabs" role="tablist" aria-label="Danh mục quản trị">
        {visible.map(([k, label, , TabIcon]) => (
          <button
            key={k}
            id={'tab-' + k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'active' : ''}
            onClick={() => setTab(k)}
          >
            {TabIcon && <TabIcon size={15} aria-hidden="true" />}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'recipes' && <RecipesApiTab onShowRecipe={onShowRecipe} />}
      {tab === 'dish-types' && <DishTypesTab onShowRecipe={onShowRecipe} />}
      {tab === 'ingredients' && <IngredientsApiTab />}
      {tab === 'roles' && <RolesTab />}
      {tab === 'permissions' && <PermissionsTab />}
      {tab === 'matrix' && <RolePermissionMatrixTab />}
      {tab === 'users' && <UsersRoleTab />}
    </section>
  )
}

/**
 * Tab Quản lý Công thức Món ăn kết nối trọn bộ 5 API `/api/v1/recipes` (`GET`, `GET/{id}`, `POST`, `PUT/{id}`, `DELETE/{id}`).
 */
function RecipesApiTab({ onShowRecipe }) {
  const toast = useToast()
  const { reloadCatalog } = useApp()

  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({ page: 1, limit: 10, total_items: 0, total_pages: 1 })
  const [dishTypes, setDishTypes] = useState([])
  const [q, setQ] = useState('')
  const [dishTypeId, setDishTypeId] = useState('all')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')

  // State biểu mẫu Thêm mới / Cập nhật công thức
  const emptyForm = {
    recipe_name: '',
    dish_type_id: 1,
    cooking_method_id: 1,
    cooking_time: 25,
    servings: 4,
    image_url: '',
    description: '',
    instructions: '',
    ingredients: [],
    steps: [{ step_number: 1, instruction_text: '' }],
  }
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [refreshingCache, setRefreshingCache] = useState(false)

  // Ô tìm nguyên liệu để gắn định lượng vào công thức
  const [ingQuery, setIngQuery] = useState('')
  const [ingResults, setIngResults] = useState([])
  const [newIngQty, setNewIngQty] = useState('200')
  const [newIngUnit, setNewIngUnit] = useState('g')

  useEffect(() => {
    dishTypesApi.list().then(setDishTypes).catch(() => {})
  }, [])

  const loadRecipes = useCallback(
    (targetPage = page, keyword = q, typeFilter = dishTypeId) => {
      setLoading(true)
      setErr('')
      return recipesApi
        .list({
          q: keyword.trim() || undefined,
          dish_type_id: typeFilter !== 'all' ? Number(typeFilter) : undefined,
          page: targetPage,
          limit: 10,
        })
        .then(res => {
          setItems(res.items)
          setMeta(res.meta)
        })
        .catch(ex => {
          setErr(ex.message || 'Không thể tải danh sách công thức món ăn')
        })
        .finally(() => {
          setLoading(false)
        })
    },
    [page, q, dishTypeId]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRecipes(page, q, dishTypeId)
    }, 220)
    return () => clearTimeout(timer)
  }, [page, q, dishTypeId, loadRecipes])

  // Tìm kiếm nguyên liệu từ `/api/v1/ingredients` khi soạn công thức
  useEffect(() => {
    const kw = ingQuery.trim()
    if (!kw) return
    let active = true
    const timer = setTimeout(() => {
      ingredientsApi
        .list({ q: kw, limit: 6 })
        .then(res => {
          if (active) setIngResults(res.items || [])
        })
        .catch(() => {
          if (active) setIngResults([])
        })
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [ingQuery])

  async function startEdit(recipeId) {
    setErr('')
    try {
      const detail = await recipesApi.get(recipeId)
      setEditingId(detail.id)
      setForm({
        recipe_name: detail.name || '',
        dish_type_id: detail.dish_type_id || 1,
        cooking_method_id: detail.cooking_method_id || 1,
        cooking_time: detail.time || 20,
        servings: detail.servings || 2,
        image_url: detail.image_url || '',
        description: detail.desc || '',
        instructions: detail.instructions || detail.steps.join('\n'),
        ingredients: (detail.rawIngredients || []).map(i => ({
          ingredient_id: i.ingredient_id,
          ingredient_name: i.ingredient_name,
          quantity: Number(i.quantity) || 100,
          unit: i.unit || 'g',
        })),
        steps:
          detail.steps.length > 0
            ? detail.steps.map((txt, idx) => ({ step_number: idx + 1, instruction_text: txt }))
            : [{ step_number: 1, instruction_text: '' }],
      })
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })
    } catch (ex) {
      toast(ex.message || 'Không thể tải chi tiết công thức để chỉnh sửa')
    }
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(emptyForm)
    setErr('')
  }

  function addIngredientToForm(ing) {
    if (form.ingredients.some(x => x.ingredient_id === ing.ingredient_id)) {
      toast(`"${ing.ingredient_name}" đã có trong công thức`)
      return
    }
    const qty = Math.max(0.1, Number(newIngQty) || 100)
    const unit = newIngUnit.trim() || 'g'
    setForm(f => ({
      ...f,
      ingredients: [
        ...f.ingredients,
        {
          ingredient_id: ing.ingredient_id,
          ingredient_name: ing.ingredient_name,
          quantity: qty,
          unit,
        },
      ],
    }))
    setIngQuery('')
    setIngResults([])
  }

  function removeIngredientFromForm(ingId) {
    setForm(f => ({
      ...f,
      ingredients: f.ingredients.filter(x => x.ingredient_id !== ingId),
    }))
  }

  function updateStepText(idx, text) {
    setForm(f => {
      const next = f.steps.map((s, i) => (i === idx ? { ...s, instruction_text: text } : s))
      return { ...f, steps: next }
    })
  }

  function addStepRow() {
    setForm(f => ({
      ...f,
      steps: [...f.steps, { step_number: f.steps.length + 1, instruction_text: '' }],
    }))
  }

  function removeStepRow(idx) {
    setForm(f => {
      const filtered = f.steps.filter((_, i) => i !== idx)
      const renumbered = (filtered.length > 0 ? filtered : [{ instruction_text: '' }]).map((s, i) => ({
        step_number: i + 1,
        instruction_text: s.instruction_text,
      }))
      return { ...f, steps: renumbered }
    })
  }

  async function handleSubmitRecipe(e) {
    e.preventDefault()
    const cleanName = form.recipe_name.trim()
    if (!cleanName) {
      setErr('Vui lòng nhập tên công thức món ăn')
      return
    }

    const validSteps = form.steps
      .map(s => s.instruction_text.trim())
      .filter(Boolean)
      .map((txt, idx) => ({
        step_number: idx + 1,
        instruction_text: txt,
        image_url: null,
      }))

    const computedInstructions =
      form.instructions.trim() ||
      validSteps.map(s => `Bước ${s.step_number}: ${s.instruction_text}`).join('\n') ||
      cleanName

    const payload = {
      recipe_name: cleanName,
      description: form.description.trim() || null,
      instructions: computedInstructions,
      cooking_time: Math.max(0, Number(form.cooking_time) || 20),
      servings: Math.max(1, Number(form.servings) || 2),
      image_url: form.image_url.trim() || null,
      dish_type_id: Number(form.dish_type_id) || 1,
      cooking_method_id: Number(form.cooking_method_id) || 1,
      ingredients: form.ingredients.map(i => ({
        ingredient_id: Number(i.ingredient_id),
        quantity: Math.max(0.1, Number(i.quantity) || 1),
        unit: (i.unit || 'g').trim(),
      })),
      steps: validSteps,
    }

    setSaving(true)
    setErr('')
    try {
      if (editingId) {
        await recipesApi.update(editingId, payload)
        toast(`Đã cập nhật công thức "${cleanName}"!`)
      } else {
        await recipesApi.create(payload)
        toast(`Đã thêm công thức mới "${cleanName}"!`)
      }
      cancelEdit()
      loadRecipes(editingId ? page : 1, q, dishTypeId)
      reloadCatalog()
    } catch (ex) {
      setErr(ex.message || 'Không thể lưu công thức món ăn')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteRecipe(id, name) {
    if (!window.confirm(`Bạn có chắc muốn xóa công thức "${name}" khỏi hệ thống?`)) return
    try {
      await recipesApi.remove(id)
      toast(`Đã xóa công thức "${name}"`)
      if (editingId === id) cancelEdit()
      loadRecipes(page, q, dishTypeId)
      reloadCatalog()
    } catch (ex) {
      toast(ex.message || 'Không thể xóa công thức')
    }
  }

  async function handleRefreshRedisCache() {
    if (refreshingCache) return
    setRefreshingCache(true)
    try {
      const res = await recipesApi.refreshCache()
      const count = res?.cached_recipes_count
      toast(
        Number.isFinite(count)
          ? `Đã đồng bộ bộ nhớ đệm cho ${count.toLocaleString('vi-VN')} công thức!`
          : 'Đã làm mới bộ nhớ đệm gợi ý món ăn!'
      )
    } catch (ex) {
      toast(ex?.message || 'Không thể làm mới bộ nhớ đệm')
    } finally {
      setRefreshingCache(false)
    }
  }

  return (
    <div className="rbac-stack">
      {/* Thanh công cụ tìm kiếm, lọc loại món & thống kê */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          <div className="rbac-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={e => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm công thức món ăn theo tên..."
              aria-label="Tìm kiếm công thức món ăn"
            />
          </div>

          <select
            className="admin-filter-select"
            value={dishTypeId}
            onChange={e => {
              setDishTypeId(e.target.value)
              setPage(1)
            }}
            aria-label="Lọc theo loại món ăn"
          >
            <option value="all">Tất cả loại món</option>
            {dishTypes.map(dt => (
              <option key={dt.dish_type_id} value={String(dt.dish_type_id)}>
                {dt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="rbac-toolbar-right">
          <span className="rbac-stat-chip">
            <UtensilsCrossed size={13} aria-hidden="true" />
            {meta.total_items.toLocaleString('vi-VN')} món
          </span>
          <button
            type="button"
            className="btn-plan-outline rbac-icon-btn"
            disabled={refreshingCache}
            onClick={handleRefreshRedisCache}
            title="Cập nhật lại bộ nhớ đệm phục vụ gợi ý món ăn"
          >
            <RefreshCw size={14} className={refreshingCache ? 'rbac-spin' : ''} aria-hidden="true" />
            {refreshingCache ? 'Đang đồng bộ...' : 'Đồng bộ gợi ý'}
          </button>
        </div>
      </div>

      {err && <div className="auth-error" role="alert">{err}</div>}

      {/* Bảng danh sách công thức */}
      <div className="rbac-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: 76 }}>ID</th>
              <th>Tên món ăn</th>
              <th style={{ width: 170 }}>Loại món</th>
              <th style={{ width: 160 }}>Cách nấu</th>
              <th style={{ width: 110 }}>Thời gian</th>
              <th style={{ width: 225, textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="rbac-empty-cell">Đang tải danh sách công thức...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={6} className="rbac-empty-cell">Không tìm thấy công thức phù hợp.</td></tr>
            ) : (
              items.map(r => (
                <tr key={r.id}>
                  <td><code>#{r.id}</code></td>
                  <td>
                    <strong>{r.name}</strong>
                    <div className="pf-muted" style={{ fontSize: 12, marginTop: 2 }}>
                      {r.rawIngredients?.length || 0} nguyên liệu · {r.steps?.length || 0} bước
                    </div>
                  </td>
                  <td>{r.dishTypeLabel}</td>
                  <td>{r.cookingMethodName || '—'}</td>
                  <td>{r.time} phút</td>
                  <td>
                    <div className="rbac-actions" style={{ justifyContent: 'flex-end' }}>
                      {onShowRecipe && (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => onShowRecipe(r.id)}
                        >
                          <Eye size={13} aria-hidden="true" /> Xem
                        </button>
                      )}
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => startEdit(r.id)}
                      >
                        <Pencil size={13} aria-hidden="true" /> Sửa
                      </button>
                      <button
                        type="button"
                        className="mini-btn rbac-btn-danger"
                        onClick={() => handleDeleteRecipe(r.id, r.name)}
                      >
                        <Trash2 size={13} aria-hidden="true" /> Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {meta.total_pages > 1 && (
        <div className="admin-pagination">
          <span className="pf-muted" style={{ fontSize: 13 }}>
            Trang <strong>{meta.page}</strong> / {meta.total_pages}
          </span>
          <div className="admin-pagination-btns">
            <button
              type="button"
              className="btn-plan-outline"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              ← Trang trước
            </button>
            <button
              type="button"
              className="btn-plan-outline"
              disabled={page >= meta.total_pages}
              onClick={() => setPage(p => p + 1)}
            >
              Trang sau →
            </button>
          </div>
        </div>
      )}

      {/* Biểu mẫu Thêm mới / Cập nhật Công thức với bố cục 3 cột cân đối */}
      <form className="panel admin-form-card" onSubmit={handleSubmitRecipe}>
        <div className="admin-form-head">
          <div>
            <span className="admin-form-kicker">
              {editingId ? `CHỈNH SỬA #${editingId}` : 'CÔNG THỨC MỚI'}
            </span>
            <h4 className="admin-form-title">
              {editingId ? `Chỉnh sửa công thức #${editingId}` : 'Thêm công thức món ăn mới'}
            </h4>
          </div>
          {editingId && (
            <button type="button" className="btn-plan-outline rbac-icon-btn" onClick={cancelEdit}>
              <X size={14} aria-hidden="true" /> Hủy chỉnh sửa
            </button>
          )}
        </div>

        {/* Lưới 3 cột × 2 hàng cân đối cho 6 thông tin cơ bản */}
        <div className="admin-grid-3">
          <div className="admin-field">
            <label htmlFor="recipe-name-input">Tên món ăn *</label>
            <input
              id="recipe-name-input"
              placeholder="VD: Cá lóc kho tộ"
              value={form.recipe_name}
              onChange={e => setForm(f => ({ ...f, recipe_name: e.target.value }))}
              required
            />
          </div>

          <div className="admin-field">
            <label htmlFor="recipe-type-select">Loại món ăn *</label>
            <select
              id="recipe-type-select"
              value={form.dish_type_id}
              onChange={e => setForm(f => ({ ...f, dish_type_id: Number(e.target.value) }))}
            >
              {(dishTypes.length > 0
                ? dishTypes
                : [
                    { dish_type_id: 1, label: 'Món mặn chính' },
                    { dish_type_id: 2, label: 'Món canh' },
                    { dish_type_id: 3, label: 'Món ăn kèm / Xào' },
                  ]
              ).map(dt => (
                <option key={dt.dish_type_id} value={dt.dish_type_id}>
                  {dt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="recipe-method-select">Phương pháp chế biến *</label>
            <select
              id="recipe-method-select"
              value={form.cooking_method_id}
              onChange={e => setForm(f => ({ ...f, cooking_method_id: Number(e.target.value) }))}
            >
              {COOKING_METHODS.map(cm => (
                <option key={cm.cooking_method_id} value={cm.cooking_method_id}>
                  {cm.method_name}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="recipe-time-input">Thời gian nấu (phút)</label>
            <input
              id="recipe-time-input"
              type="number"
              min="0"
              value={form.cooking_time}
              onChange={e => setForm(f => ({ ...f, cooking_time: e.target.value }))}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="recipe-servings-input">Khẩu phần (người)</label>
            <input
              id="recipe-servings-input"
              type="number"
              min="1"
              value={form.servings}
              onChange={e => setForm(f => ({ ...f, servings: e.target.value }))}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="recipe-img-input">Đường dẫn ảnh minh họa</label>
            <input
              id="recipe-img-input"
              type="url"
              placeholder="https://..."
              value={form.image_url}
              onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))}
            />
          </div>
        </div>

        <div className="admin-field">
          <label htmlFor="recipe-desc-input">Mô tả ngắn gọn</label>
          <input
            id="recipe-desc-input"
            placeholder="Hương vị đặc trưng của món ăn..."
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          />
        </div>

        {/* Khối gắn nguyên liệu định lượng từ danh mục */}
        <div className="admin-field">
          <label htmlFor="recipe-ing-search">
            Nguyên liệu định lượng ({form.ingredients.length} nguyên liệu)
          </label>
          <div className="admin-ing-composer">
            <input
              id="recipe-ing-search"
              placeholder="Gõ tên nguyên liệu để tìm và thêm (VD: thịt, cá, cà chua)..."
              value={ingQuery}
              onChange={e => {
                const v = e.target.value
                setIngQuery(v)
                if (!v.trim()) setIngResults([])
              }}
            />
            <input
              type="number"
              min="0.1"
              step="any"
              placeholder="Số lượng"
              aria-label="Số lượng nguyên liệu"
              value={newIngQty}
              onChange={e => setNewIngQty(e.target.value)}
            />
            <input
              placeholder="Đơn vị (g, quả)"
              aria-label="Đơn vị tính"
              value={newIngUnit}
              onChange={e => setNewIngUnit(e.target.value)}
            />
          </div>

          {ingResults.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              {ingResults.map(ing => (
                <button
                  key={ing.ingredient_id}
                  type="button"
                  className="mini-btn"
                  onClick={() => addIngredientToForm(ing)}
                >
                  + {ing.ingredient_name} ({newIngQty} {newIngUnit})
                </button>
              ))}
            </div>
          )}

          {form.ingredients.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              {form.ingredients.map(i => (
                <span key={i.ingredient_id} className="rbac-perm-chip">
                  <span>{i.quantity} {i.unit} <strong>{i.ingredient_name}</strong></span>
                  <button
                    type="button"
                    className="rbac-chip-remove"
                    aria-label={`Bỏ nguyên liệu ${i.ingredient_name}`}
                    onClick={() => removeIngredientFromForm(i.ingredient_id)}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Khối các bước chế biến chi tiết */}
        <div className="admin-field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span className="admin-field-label">Các bước chế biến chi tiết</span>
            <button type="button" className="mini-btn rbac-icon-btn" onClick={addStepRow}>
              <Plus size={13} aria-hidden="true" /> Thêm bước
            </button>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {form.steps.map((s, idx) => (
              <div key={idx} className="admin-step-row">
                <span className="admin-step-badge">Bước {idx + 1}</span>
                <input
                  placeholder={`Mô tả thao tác bước ${idx + 1}...`}
                  value={s.instruction_text}
                  onChange={e => updateStepText(idx, e.target.value)}
                />
                {form.steps.length > 1 ? (
                  <button
                    type="button"
                    className="mini-btn rbac-btn-danger"
                    onClick={() => removeStepRow(idx)}
                    aria-label={`Xóa bước ${idx + 1}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="admin-form-footer">
          <button type="submit" className="admin-btn-primary" disabled={saving}>
            {editingId ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            <span>{saving ? 'Đang lưu...' : editingId ? 'Lưu cập nhật công thức' : 'Tạo công thức mới'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}

/**
 * Tab quản lý danh mục Nguyên liệu kết nối đầy đủ 5 API `/api/v1/ingredients`:
 *   - `GET /api/v1/ingredients` (danh sách, tìm kiếm `q`, lọc `food_group`, phân trang)
 *   - `GET /api/v1/ingredients/{id}` (xem bảng chi tiết dinh dưỡng 100g)
 *   - `POST /api/v1/ingredients` (thêm nguyên liệu mới)
 *   - `PUT /api/v1/ingredients/{id}` (chỉnh sửa thông tin nguyên liệu)
 *   - `DELETE /api/v1/ingredients/{id}` (xóa nguyên liệu)
 */
function IngredientsApiTab() {
  const toast = useToast()
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({ page: 1, limit: 10, total_items: 0, total_pages: 1 })
  const [q, setQ] = useState('')
  const [foodGroup, setFoodGroup] = useState('all')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')

  const emptyIngForm = {
    code: '',
    ingredient_name: '',
    food_group: 'Rau, quả, củ dùng làm rau',
    market_stall: 'Quầy rau củ',
    waste_rate_percent: 0,
    description: '',
  }
  const [editingIngId, setEditingIngId] = useState(null)
  const [form, setForm] = useState(emptyIngForm)

  // Chi tiết dinh dưỡng từ `GET /api/v1/ingredients/{id}`
  const [detailIng, setDetailIng] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const load = useCallback(
    (targetPage = page, keyword = q, group = foodGroup) => {
      setLoading(true)
      setErr('')
      return ingredientsApi
        .list({
          q: keyword.trim() || undefined,
          food_group: group !== 'all' ? group : undefined,
          page: targetPage,
          limit: 10,
        })
        .then(res => {
          setItems(res.items)
          setMeta(res.meta)
        })
        .catch(ex => {
          setErr(ex.message || 'Không thể tải danh sách nguyên liệu từ Backend')
        })
        .finally(() => {
          setLoading(false)
        })
    },
    [page, q, foodGroup]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      load(page, q, foodGroup)
    }, 220)
    return () => clearTimeout(timer)
  }, [page, q, foodGroup, load])

  async function openNutrientDetail(id) {
    setLoadingDetail(true)
    try {
      const full = await ingredientsApi.get(id)
      setDetailIng(full)
    } catch (ex) {
      toast(ex.message || 'Không thể tải thành phần dinh dưỡng')
    } finally {
      setLoadingDetail(false)
    }
  }

  function startEditIng(it) {
    setEditingIngId(it.ingredient_id)
    setForm({
      code: it.code || '',
      ingredient_name: it.ingredient_name || '',
      food_group: it.food_group || FOOD_GROUPS[0],
      market_stall: it.market_stall || 'Quầy rau củ',
      waste_rate_percent: it.waste_rate_percent ?? 0,
      description: it.description || '',
    })
    setErr('')
  }

  function cancelEditIng() {
    setEditingIngId(null)
    setForm(emptyIngForm)
    setErr('')
  }

  async function handleSaveIngredient(e) {
    e.preventDefault()
    if (!form.code.trim() || !form.ingredient_name.trim()) {
      setErr('Vui lòng nhập mã và tên nguyên liệu')
      return
    }
    const payload = {
      code: form.code.trim().toUpperCase(),
      ingredient_name: form.ingredient_name.trim(),
      food_group: form.food_group.trim(),
      market_stall: form.market_stall,
      waste_rate_percent: Math.min(100, Math.max(0, Number(form.waste_rate_percent) || 0)),
      description: form.description.trim() || null,
    }
    try {
      if (editingIngId) {
        await ingredientsApi.update(editingIngId, payload)
        toast(`Đã cập nhật nguyên liệu "${payload.ingredient_name}"!`)
        cancelEditIng()
        load(page, q, foodGroup)
      } else {
        await ingredientsApi.create(payload)
        toast(`Đã thêm nguyên liệu mới "${payload.ingredient_name}"!`)
        setForm(emptyIngForm)
        load(1, q, foodGroup)
      }
    } catch (ex) {
      setErr(ex.message)
    }
  }

  async function handleDelete(id, name) {
    if (!window.confirm(`Xóa nguyên liệu "${name}" khỏi danh mục?`)) return
    try {
      await ingredientsApi.remove(id)
      toast(`Đã xóa "${name}"`)
      if (editingIngId === id) cancelEditIng()
      load(page, q, foodGroup)
    } catch (ex) {
      toast(ex.message)
    }
  }

  return (
    <div className="rbac-stack">
      {/* Thanh công cụ tìm kiếm & lọc nhóm thực phẩm */}
      <div className="panel rbac-toolbar">
        <div className="rbac-toolbar-left">
          <div className="rbac-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={e => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm nguyên liệu theo tên hoặc mã..."
              aria-label="Tìm kiếm nguyên liệu"
            />
          </div>

          <select
            className="admin-filter-select"
            value={foodGroup}
            onChange={e => {
              setFoodGroup(e.target.value)
              setPage(1)
            }}
            aria-label="Lọc theo nhóm thực phẩm"
          >
            <option value="all">Tất cả nhóm thực phẩm</option>
            {FOOD_GROUPS.map(fg => (
              <option key={fg} value={fg}>{fg}</option>
            ))}
          </select>
        </div>

        <div className="rbac-toolbar-right">
          <span className="rbac-stat-chip">
            <Carrot size={13} aria-hidden="true" />
            {meta.total_items.toLocaleString('vi-VN')} nguyên liệu
          </span>
        </div>
      </div>

      {err && <div className="auth-error" role="alert">{err}</div>}

      {/* Bảng danh sách nguyên liệu */}
      <div className="rbac-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: 120 }}>Mã</th>
              <th>Tên nguyên liệu</th>
              <th>Nhóm thực phẩm</th>
              <th style={{ width: 185 }}>Quầy chợ</th>
              <th style={{ width: 95 }}>Thải bỏ</th>
              <th style={{ width: 255, textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="rbac-empty-cell">Đang tải danh sách nguyên liệu...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={6} className="rbac-empty-cell">Không tìm thấy nguyên liệu phù hợp.</td></tr>
            ) : (
              items.map(it => (
                <tr key={it.ingredient_id}>
                  <td><code>{it.code}</code></td>
                  <td><strong>{it.ingredient_name}</strong></td>
                  <td>{it.food_group}</td>
                  <td>{it.market_stall}</td>
                  <td>{it.waste_rate_percent}%</td>
                  <td>
                    <div className="rbac-actions" style={{ justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => openNutrientDetail(it.ingredient_id)}
                      >
                        <Activity size={13} aria-hidden="true" /> Dinh dưỡng
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => startEditIng(it)}
                      >
                        <Pencil size={13} aria-hidden="true" /> Sửa
                      </button>
                      <button
                        type="button"
                        className="mini-btn rbac-btn-danger"
                        onClick={() => handleDelete(it.ingredient_id, it.ingredient_name)}
                      >
                        <Trash2 size={13} aria-hidden="true" /> Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {meta.total_pages > 1 && (
        <div className="admin-pagination">
          <span className="pf-muted" style={{ fontSize: 13 }}>
            Trang <strong>{meta.page}</strong> / {meta.total_pages}
          </span>
          <div className="admin-pagination-btns">
            <button
              type="button"
              className="btn-plan-outline"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              ← Trang trước
            </button>
            <button
              type="button"
              className="btn-plan-outline"
              disabled={page >= meta.total_pages}
              onClick={() => setPage(p => p + 1)}
            >
              Trang sau →
            </button>
          </div>
        </div>
      )}

      {/* Bảng chi tiết dinh dưỡng trên 100g */}
      {(loadingDetail || detailIng) && (
        <div className="panel rbac-detail-card" style={{ padding: 20 }}>
          <div className="rbac-detail-head" style={{ marginBottom: 12 }}>
            <h4 style={{ margin: 0 }}>
              {loadingDetail
                ? 'Đang tải chỉ số dinh dưỡng...'
                : `Thành phần dinh dưỡng / 100g: ${detailIng.ingredient_name} (${detailIng.code})`}
            </h4>
            <button type="button" className="btn-plan-outline rbac-icon-btn" onClick={() => setDetailIng(null)}>
              <X size={14} aria-hidden="true" /> Đóng
            </button>
          </div>
          {!loadingDetail && detailIng && (
            detailIng.nutrients?.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10, maxHeight: 260, overflowY: 'auto' }}>
                {detailIng.nutrients.map(n => (
                  <div key={n.nutrient_id} style={{ padding: '10px 12px', borderRadius: 10, background: '#ffffff', border: '1px solid var(--line)', fontSize: 13 }}>
                    <div className="pf-muted">{n.nutrient_name}</div>
                    <strong>{n.nutrient_amount} {n.unit}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pf-muted" style={{ margin: 0 }}>Nguyên liệu này chưa có dữ liệu chi tiết chất dinh dưỡng.</p>
            )
          )}
        </div>
      )}

      {/* Biểu mẫu Thêm mới / Cập nhật nguyên liệu cân đối toàn chiều rộng 3 cột × 2 hàng */}
      <form className="panel admin-form-card" onSubmit={handleSaveIngredient}>
        <div className="admin-form-head">
          <div>
            <span className="admin-form-kicker">
              {editingIngId ? `CHỈNH SỬA #${editingIngId}` : 'NGUYÊN LIỆU MỚI'}
            </span>
            <h4 className="admin-form-title">
              {editingIngId ? `Cập nhật nguyên liệu #${editingIngId}` : 'Thêm nguyên liệu mới'}
            </h4>
          </div>
          {editingIngId && (
            <button type="button" className="btn-plan-outline rbac-icon-btn" onClick={cancelEditIng}>
              <X size={14} aria-hidden="true" /> Hủy sửa
            </button>
          )}
        </div>

        <div className="admin-grid-3">
          <div className="admin-field">
            <label htmlFor="ing-code-input">Mã nguyên liệu *</label>
            <input
              id="ing-code-input"
              placeholder="VD: RAU_CAI_NGOT"
              value={form.code}
              onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
              required
            />
          </div>

          <div className="admin-field">
            <label htmlFor="ing-name-input">Tên nguyên liệu *</label>
            <input
              id="ing-name-input"
              placeholder="VD: Rau cải ngọt"
              value={form.ingredient_name}
              onChange={e => setForm(f => ({ ...f, ingredient_name: e.target.value }))}
              required
            />
          </div>

          <div className="admin-field">
            <label htmlFor="ing-waste-input">Tỷ lệ thải bỏ (%)</label>
            <input
              id="ing-waste-input"
              type="number"
              min="0"
              max="100"
              step="0.1"
              placeholder="0"
              value={form.waste_rate_percent}
              onChange={e => setForm(f => ({ ...f, waste_rate_percent: e.target.value }))}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="ing-group-select">Nhóm thực phẩm *</label>
            <select
              id="ing-group-select"
              value={form.food_group}
              onChange={e => setForm(f => ({ ...f, food_group: e.target.value }))}
            >
              {FOOD_GROUPS.map(fg => (
                <option key={fg} value={fg}>{fg}</option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="ing-stall-select">Quầy chợ *</label>
            <select
              id="ing-stall-select"
              value={form.market_stall}
              onChange={e => setForm(f => ({ ...f, market_stall: e.target.value }))}
            >
              {MARKET_STALLS.map(stall => (
                <option key={stall} value={stall}>{stall}</option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="ing-desc-input">Mô tả ngắn</label>
            <input
              id="ing-desc-input"
              placeholder="Ghi chú đặc tính hoặc bảo quản..."
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            />
          </div>
        </div>

        <div className="admin-form-footer">
          <button type="submit" className="admin-btn-primary">
            {editingIngId ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            <span>{editingIngId ? 'Lưu cập nhật' : 'Thêm nguyên liệu'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
