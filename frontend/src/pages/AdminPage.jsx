/**
 * @file pages/AdminPage.jsx
 * @description Khu vực Quản trị hệ thống & Nội dung (System & Content Administration Page).
 * Kết nối trực tiếp với toàn bộ Backend API đã triển khai:
 *   1. Quản lý Công thức món ăn (`GET`, `GET/{id}`, `POST`, `PUT/{id}`, `DELETE/{id}` `/api/v1/recipes`).
 *   2. Quản lý Danh mục Nguyên liệu & Dinh dưỡng (`GET`, `GET/{id}`, `POST`, `PUT/{id}`, `DELETE/{id}` `/api/v1/ingredients`).
 *   3. Kiểm tra trạng thái máy chủ (`GET /health`) & Quản trị RBAC (`Roles`, `Permissions`, `Users`).
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useApp } from '@/context/AppContext'
import { useToast } from '@/context/ToastContext'
import { authApi, ROLES, ROLE_LABELS, LOCKED_ADMIN_PERMS } from '@/services/authApi'
import { dishTypesApi, healthApi, ingredientsApi, recipesApi, COOKING_METHODS } from '@/services'

const TABS = [
  ['recipes', 'Công thức món ăn (API)', 'recipe:edit'],
  ['ingredients', 'Nguyên liệu & Dinh dưỡng (API)', 'ingredient:edit'],
  ['permissions', 'Quyền hạn', 'permission:manage'],
  ['matrix', 'Phân quyền cho vai trò', 'role:manage'],
  ['users', 'Gán vai trò cho tài khoản', 'user:manage'],
]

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
]

export default function AdminPage({ onShowRecipe }) {
  const { hasPermission } = useAuth()
  const visible = TABS.filter(t => hasPermission(t[2]))
  const [tab, setTab] = useState(visible[0]?.[0])
  const [health, setHealth] = useState(null)

  useEffect(() => {
    let active = true
    healthApi
      .ping()
      .then(info => {
        if (active) setHealth(info)
      })
      .catch(() => {
        if (active) setHealth({ status: 'offline' })
      })
    return () => {
      active = false
    }
  }, [])

  if (!visible.length) {
    return <div className="panel">Bạn không có quyền truy cập khu vực quản trị.</div>
  }

  return (
    <section id="page-admin">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
        <p className="page-intro" style={{ margin: 0 }}>
          Quản trị kho công thức món ăn, nguyên liệu dinh dưỡng, phân quyền và tài khoản người dùng.
        </p>
        {health && (
          <span
            className="badge-verified"
            style={
              health.status === 'healthy'
                ? undefined
                : { background: '#fde8e8', color: '#9b1c1c' }
            }
          >
            ● API {health.status === 'healthy' ? `Trực tuyến (${health.api_version || 'v1'})` : 'Mất kết nối'}
          </span>
        )}
      </div>

      <div className="tabs">
        {visible.map(([k, label]) => (
          <button
            key={k}
            id={'tab-' + k}
            className={tab === k ? 'active' : ''}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'recipes' && <RecipesApiTab onShowRecipe={onShowRecipe} />}
      {tab === 'ingredients' && <IngredientsApiTab />}
      {tab === 'permissions' && <PermissionsTab />}
      {tab === 'matrix' && <MatrixTab />}
      {tab === 'users' && <UsersTab />}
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
        toast(`Đã thêm công thức mới "${cleanName}" vào PostgreSQL!`)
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

  return (
    <>
      <div className="catalog-toolbar" style={{ marginBottom: 14 }}>
        <input
          value={q}
          onChange={e => {
            setQ(e.target.value)
            setPage(1)
          }}
          placeholder="⌕ Tìm công thức món ăn trong PostgreSQL..."
        />
        <select
          value={dishTypeId}
          onChange={e => {
            setDishTypeId(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">Tất cả loại món</option>
          {dishTypes.map(dt => (
            <option key={dt.dish_type_id} value={String(dt.dish_type_id)}>
              {dt.label}
            </option>
          ))}
        </select>
        <span className="pf-muted" style={{ alignSelf: 'center', whiteSpace: 'nowrap' }}>
          Tổng: <strong>{meta.total_items.toLocaleString('vi-VN')}</strong> món • Trang {meta.page}/{meta.total_pages || 1}
        </span>
      </div>

      {err && <div className="auth-error" style={{ marginBottom: 12 }}>{err}</div>}

      <table className="admin-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Tên món ăn</th>
            <th>Loại món</th>
            <th>Cách nấu</th>
            <th>Thời gian</th>
            <th style={{ textAlign: 'right' }}>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 18 }}>Đang tải công thức từ Backend API...</td></tr>
          ) : items.length === 0 ? (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 18 }}>Không tìm thấy công thức phù hợp.</td></tr>
          ) : (
            items.map(r => (
              <tr key={r.id}>
                <td><code>#{r.id}</code></td>
                <td>
                  <strong>{r.name}</strong>
                  <div className="pf-muted" style={{ fontSize: 12 }}>
                    {r.rawIngredients?.length || 0} nguyên liệu • {r.steps?.length || 0} bước
                  </div>
                </td>
                <td>{r.dishTypeLabel}</td>
                <td>{r.cookingMethodName || '—'}</td>
                <td>{r.time} phút</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {onShowRecipe && (
                    <button
                      type="button"
                      className="link-btn"
                      style={{ marginRight: 10 }}
                      onClick={() => onShowRecipe(r.id)}
                    >
                      Xem
                    </button>
                  )}
                  <button
                    type="button"
                    className="link-btn"
                    style={{ marginRight: 10 }}
                    onClick={() => startEdit(r.id)}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ color: '#b84729' }}
                    onClick={() => handleDeleteRecipe(r.id, r.name)}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {meta.total_pages > 1 && (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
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
      )}

      {/* Biểu mẫu Thêm mới / Cập nhật Công thức (`POST` & `PUT /api/v1/recipes`) */}
      <form className="panel" onSubmit={handleSubmitRecipe} style={{ marginTop: 18, padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h4 style={{ margin: 0 }}>
            {editingId
              ? `Chỉnh sửa công thức #${editingId} (PUT /api/v1/recipes/${editingId})`
              : 'Thêm công thức món ăn mới (POST /api/v1/recipes)'}
          </h4>
          {editingId && (
            <button type="button" className="btn-plan-outline" onClick={cancelEdit}>
              Hủy chỉnh sửa
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, marginBottom: 12 }}>
          <div className="pf-field">
            <label>Tên món ăn *</label>
            <input
              placeholder="VD: Cá lóc kho tộ"
              value={form.recipe_name}
              onChange={e => setForm(f => ({ ...f, recipe_name: e.target.value }))}
              required
            />
          </div>

          <div className="pf-field">
            <label>Loại món ăn *</label>
            <select
              value={form.dish_type_id}
              onChange={e => setForm(f => ({ ...f, dish_type_id: Number(e.target.value) }))}
            >
              {(dishTypes.length > 0
                ? dishTypes
                : [{ dish_type_id: 1, label: 'Món mặn chính' }, { dish_type_id: 2, label: 'Món canh' }, { dish_type_id: 3, label: 'Món ăn kèm / Xào' }]
              ).map(dt => (
                <option key={dt.dish_type_id} value={dt.dish_type_id}>
                  {dt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="pf-field">
            <label>Phương pháp chế biến *</label>
            <select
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

          <div className="pf-field">
            <label>Thời gian nấu (phút)</label>
            <input
              type="number"
              min="0"
              value={form.cooking_time}
              onChange={e => setForm(f => ({ ...f, cooking_time: e.target.value }))}
            />
          </div>

          <div className="pf-field">
            <label>Khẩu phần (người)</label>
            <input
              type="number"
              min="1"
              value={form.servings}
              onChange={e => setForm(f => ({ ...f, servings: e.target.value }))}
            />
          </div>

          <div className="pf-field">
            <label>URL ảnh minh họa</label>
            <input
              type="url"
              placeholder="https://..."
              value={form.image_url}
              onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))}
            />
          </div>
        </div>

        <div className="pf-field" style={{ marginBottom: 12 }}>
          <label>Mô tả ngắn gọn</label>
          <input
            placeholder="Hương vị đặc trưng của món ăn..."
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          />
        </div>

        {/* Khối gắn nguyên liệu định lượng từ CSDL */}
        <div className="pf-field" style={{ marginBottom: 14 }}>
          <label>Nguyên liệu định lượng ({form.ingredients.length} nguyên liệu)</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <input
              style={{ flex: '2 1 220px' }}
              placeholder="Gõ tên nguyên liệu để tìm & thêm (VD: thịt, cá, cà chua)..."
              value={ingQuery}
              onChange={e => {
                const v = e.target.value
                setIngQuery(v)
                if (!v.trim()) setIngResults([])
              }}
            />
            <input
              style={{ width: 95 }}
              type="number"
              min="0.1"
              step="any"
              placeholder="Số lượng"
              value={newIngQty}
              onChange={e => setNewIngQty(e.target.value)}
            />
            <input
              style={{ width: 95 }}
              placeholder="Đơn vị (g, quả)"
              value={newIngUnit}
              onChange={e => setNewIngUnit(e.target.value)}
            />
          </div>

          {ingResults.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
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
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {form.ingredients.map(i => (
                <span key={i.ingredient_id} className="saved-ing-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {i.quantity} {i.unit} {i.ingredient_name}
                  <button
                    type="button"
                    className="link-btn"
                    style={{ color: '#b84729', fontWeight: 700 }}
                    onClick={() => removeIngredientFromForm(i.ingredient_id)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Khối các bước chế biến (`steps`) */}
        <div className="pf-field" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <label style={{ margin: 0 }}>Các bước chế biến chi tiết</label>
            <button type="button" className="mini-btn" onClick={addStepRow}>
              + Thêm bước
            </button>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {form.steps.map((s, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="pf-muted" style={{ minWidth: 56 }}>Bước {idx + 1}:</span>
                <input
                  style={{ flex: 1 }}
                  placeholder={`Mô tả thao tác bước ${idx + 1}...`}
                  value={s.instruction_text}
                  onChange={e => updateStepText(idx, e.target.value)}
                />
                {form.steps.length > 1 && (
                  <button
                    type="button"
                    className="link-btn"
                    style={{ color: '#b84729' }}
                    onClick={() => removeStepRow(idx)}
                  >
                    Xóa
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <button type="submit" className="auth-submit pf-btn" disabled={saving}>
          {saving ? 'Đang lưu...' : editingId ? 'Lưu cập nhật công thức' : 'Tạo công thức mới'}
        </button>
      </form>
    </>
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
        toast('Đã thêm nguyên liệu mới vào PostgreSQL!')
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
    <>
      <div className="catalog-toolbar" style={{ marginBottom: 14 }}>
        <input
          value={q}
          onChange={e => {
            setQ(e.target.value)
            setPage(1)
          }}
          placeholder="⌕ Tìm nguyên liệu theo tên hoặc mã (481 nguyên liệu)..."
        />
        <select
          value={foodGroup}
          onChange={e => {
            setFoodGroup(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">Tất cả nhóm thực phẩm</option>
          {FOOD_GROUPS.map(fg => (
            <option key={fg} value={fg}>{fg}</option>
          ))}
        </select>
        <span className="pf-muted" style={{ alignSelf: 'center', whiteSpace: 'nowrap' }}>
          Tổng: <strong>{meta.total_items}</strong> nguyên liệu • Trang {meta.page}/{meta.total_pages || 1}
        </span>
      </div>

      {err && <div className="auth-error" style={{ marginBottom: 12 }}>{err}</div>}

      <table className="admin-table">
        <thead>
          <tr>
            <th>Mã</th>
            <th>Tên nguyên liệu</th>
            <th>Nhóm thực phẩm</th>
            <th>Quầy chợ</th>
            <th>Thải bỏ</th>
            <th style={{ textAlign: 'right' }}>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 18 }}>Đang tải dữ liệu từ Backend API...</td></tr>
          ) : items.length === 0 ? (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: 18 }}>Không tìm thấy nguyên liệu phù hợp.</td></tr>
          ) : (
            items.map(it => (
              <tr key={it.ingredient_id}>
                <td><code>{it.code}</code></td>
                <td><strong>{it.ingredient_name}</strong></td>
                <td>{it.food_group}</td>
                <td>{it.market_stall}</td>
                <td>{it.waste_rate_percent}%</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ marginRight: 10 }}
                    onClick={() => openNutrientDetail(it.ingredient_id)}
                  >
                    Dinh dưỡng
                  </button>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ marginRight: 10 }}
                    onClick={() => startEditIng(it)}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ color: '#b84729' }}
                    onClick={() => handleDelete(it.ingredient_id, it.ingredient_name)}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {meta.total_pages > 1 && (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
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
      )}

      {/* Bảng chi tiết dinh dưỡng trên 100g (`GET /api/v1/ingredients/{id}`) */}
      {(loadingDetail || detailIng) && (
        <div className="panel" style={{ marginTop: 16, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h4 style={{ margin: 0 }}>
              {loadingDetail
                ? 'Đang tải chỉ số dinh dưỡng...'
                : `Thành phần dinh dưỡng / 100g: ${detailIng.ingredient_name} (${detailIng.code})`}
            </h4>
            <button type="button" className="btn-plan-outline" onClick={() => setDetailIng(null)}>
              Đóng
            </button>
          </div>
          {!loadingDetail && detailIng && (
            detailIng.nutrients?.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                {detailIng.nutrients.map(n => (
                  <div key={n.nutrient_id} style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(100,37,44,0.04)', fontSize: 13 }}>
                    <div className="pf-muted">{n.nutrient_name}</div>
                    <strong>{n.nutrient_amount} {n.unit}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pf-muted">Nguyên liệu này chưa có dữ liệu chi tiết chất dinh dưỡng.</p>
            )
          )}
        </div>
      )}

      {/* Biểu mẫu Thêm / Cập nhật nguyên liệu (`POST` & `PUT /api/v1/ingredients`) */}
      <form className="panel admin-add" onSubmit={handleSaveIngredient} style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gridColumn: '1 / -1' }}>
          <h4 style={{ margin: 0 }}>
            {editingIngId
              ? `Cập nhật nguyên liệu #${editingIngId} (PUT /api/v1/ingredients/${editingIngId})`
              : 'Thêm nguyên liệu mới (POST /api/v1/ingredients)'}
          </h4>
          {editingIngId && (
            <button type="button" className="btn-plan-outline" onClick={cancelEditIng}>
              Hủy sửa
            </button>
          )}
        </div>
        <input
          placeholder="Mã nguyên liệu (VD: RAU_CAI_NGOT)"
          value={form.code}
          onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
        />
        <input
          placeholder="Tên nguyên liệu (VD: Rau cải ngọt)"
          value={form.ingredient_name}
          onChange={e => setForm(f => ({ ...f, ingredient_name: e.target.value }))}
        />
        <select value={form.food_group} onChange={e => setForm(f => ({ ...f, food_group: e.target.value }))}>
          {FOOD_GROUPS.map(fg => (
            <option key={fg} value={fg}>{fg}</option>
          ))}
        </select>
        <select value={form.market_stall} onChange={e => setForm(f => ({ ...f, market_stall: e.target.value }))}>
          <option value="Quầy rau củ">Quầy rau củ</option>
          <option value="Quầy thịt & hải sản">Quầy thịt & hải sản</option>
          <option value="Quầy trứng & đậu">Quầy trứng & đậu</option>
          <option value="Quầy gia vị & đồ khô">Quầy gia vị & đồ khô</option>
        </select>
        <input
          type="number"
          min="0"
          max="100"
          step="0.1"
          placeholder="Tỷ lệ thải bỏ (%)"
          value={form.waste_rate_percent}
          onChange={e => setForm(f => ({ ...f, waste_rate_percent: e.target.value }))}
        />
        <button type="submit" className="auth-submit pf-btn">
          {editingIngId ? 'Lưu cập nhật' : 'Thêm nguyên liệu'}
        </button>
      </form>
    </>
  )
}

function PermissionsTab() {
  const toast = useToast()
  const [list, setList] = useState([])
  const [form, setForm] = useState({ name: '', description: '' })
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    authApi.listPermissions().then(setList).catch(ex => setErr(ex.message))
  }, [])
  useEffect(() => { load() }, [load])

  async function add(e) {
    e.preventDefault()
    try {
      await authApi.createPermission(form)
      setForm({ name: '', description: '' }); setErr(''); toast('Đã thêm quyền'); load()
    } catch (ex) { setErr(ex.message) }
  }

  return (
    <>
      <table className="admin-table">
        <thead><tr><th>Tên quyền</th><th>Mô tả</th></tr></thead>
        <tbody>{list.map(p => <tr key={p.name}><td><code>{p.name}</code></td><td>{p.description}</td></tr>)}</tbody>
      </table>
      <form className="panel admin-add" onSubmit={add}>
        <h4>Thêm quyền mới</h4>
        <input id="perm-name" placeholder="nhom:hanh_dong (vd report:view)" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
        <input id="perm-desc" placeholder="Mô tả" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        {err && <div className="auth-error">{err}</div>}
        <button id="perm-add" className="auth-submit pf-btn">Thêm quyền</button>
      </form>
    </>
  )
}

function MatrixTab() {
  const toast = useToast()
  const { refreshUser } = useAuth()
  const [perms, setPerms] = useState([])
  const [roles, setRoles] = useState(null)
  useEffect(() => {
    authApi.listPermissions().then(setPerms).catch(ex => toast(ex.message))
    authApi.listRoles().then(setRoles).catch(ex => toast(ex.message))
  }, [toast])
  if (!roles) return null

  async function toggle(role, perm) {
    const cur = roles[role]
    const next = cur.includes(perm) ? cur.filter(p => p !== perm) : [...cur, perm]
    try {
      await authApi.setRolePermissions(role, next)
      setRoles(r => ({ ...r, [role]: next }))
      refreshUser()
      toast('Đã lưu phân quyền')
    } catch (ex) { toast(ex.message) }
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="admin-table">
        <thead><tr><th>Quyền</th>{ROLES.map(r => <th key={r}>{r}</th>)}</tr></thead>
        <tbody>
          {perms.map(p => (
            <tr key={p.name}>
              <td><code>{p.name}</code><div className="pf-muted">{p.description}</div></td>
              {ROLES.map(r => (
                <td key={r} style={{ textAlign: 'center' }}>
                  <input type="checkbox" id={`chk-${r}-${p.name}`}
                    checked={roles[r].includes(p.name)}
                    disabled={r === 'ADMIN' && LOCKED_ADMIN_PERMS.includes(p.name)}
                    onChange={() => toggle(r, p.name)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function UsersTab() {
  const toast = useToast()
  const { user: me, refreshUser } = useAuth()
  const [users, setUsers] = useState([])
  const load = useCallback(() => {
    authApi.listUsers().then(setUsers).catch(ex => toast(ex.message))
  }, [toast])
  useEffect(() => { load() }, [load])

  async function change(id, role) {
    try {
      await authApi.assignRole(id, role)
      toast('Đã gán vai trò'); load(); refreshUser()
    } catch (ex) { toast(ex.message) }
  }

  return (
    <table className="admin-table">
      <thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th></tr></thead>
      <tbody>
        {users.map(u => (
          <tr key={u.id}>
            <td>{u.fullName}{u.id === me.id && <span className="chip"> bạn</span>}</td>
            <td>{u.email}</td>
            <td>
              <select id={'role-' + u.email} value={u.role} disabled={u.id === me.id} onChange={e => change(u.id, e.target.value)}>
                {ROLES.map(r => <option key={r} value={r}>{r} — {ROLE_LABELS[r]}</option>)}
              </select>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
