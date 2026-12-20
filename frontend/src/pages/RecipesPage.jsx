/**
 * @file pages/RecipesPage.jsx
 * @description Trang Khám phá món ăn (Recipe Catalog Page) kết nối trực tiếp với PostgreSQL qua
 * `GET /api/v1/recipes` và `GET /api/v1/dish-types`: hỗ trợ tìm kiếm theo tên món, lọc theo loại món,
 * phương pháp chế biến, thời gian nấu tối đa và phân trang toàn bộ kho 2.496+ công thức Việt.
 */
import { useEffect, useState } from 'react'
import { dishes as fallbackDishes } from '@/data/dishes'
import { dishTypesApi, recipesApi, COOKING_METHODS } from '@/services'
import { useApp } from '@/context/AppContext'
import RecipeCard from '@/components/recipe/RecipeCard'

const PAGE_LIMIT = 12

export default function RecipesPage({ onShowRecipe, initialQuery = '' }) {
  const { registerDishInCache } = useApp()

  const [query, setQuery] = useState(initialQuery)
  const [debouncedQ, setDebouncedQ] = useState(initialQuery.trim())
  const [dishTypeId, setDishTypeId] = useState('all')
  const [methodId, setMethodId] = useState('all')
  const [maxTime, setMaxTime] = useState('all')
  const [page, setPage] = useState(1)

  const [apiDishTypes, setApiDishTypes] = useState([])
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({ page: 1, limit: PAGE_LIMIT, total_items: 0, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [usingFallback, setUsingFallback] = useState(false)

  // Debounce từ khóa tìm kiếm 260ms để mượt giao diện và giảm tải truy vấn API
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(query.trim())
    }, 260)
    return () => clearTimeout(timer)
  }, [query])

  // Nạp danh mục Loại món ăn từ `GET /api/v1/dish-types`
  useEffect(() => {
    let active = true
    dishTypesApi
      .list()
      .then(list => {
        if (active && Array.isArray(list) && list.length > 0) {
          setApiDishTypes(list)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Nạp danh sách Công thức món ăn từ `GET /api/v1/recipes`
  useEffect(() => {
    let active = true
    const params = {
      q: debouncedQ || undefined,
      dish_type_id: dishTypeId !== 'all' ? Number(dishTypeId) : undefined,
      cooking_method_id: methodId !== 'all' ? Number(methodId) : undefined,
      max_cook_time: maxTime !== 'all' ? Number(maxTime) : undefined,
      page,
      limit: PAGE_LIMIT,
    }

    recipesApi
      .list(params)
      .then(res => {
        if (!active) return
        setItems(res.items)
        setMeta(res.meta)
        setUsingFallback(false)
        res.items.forEach(registerDishInCache)
      })
      .catch(() => {
        if (!active) return
        const localFiltered = fallbackDishes.filter(d => {
          const matchQ =
            !debouncedQ ||
            d.name.toLowerCase().includes(debouncedQ.toLowerCase()) ||
            d.desc.toLowerCase().includes(debouncedQ.toLowerCase())
          const matchTime = maxTime === 'all' || d.time <= Number(maxTime)
          return matchQ && matchTime
        })
        setItems(localFiltered)
        setMeta({
          page: 1,
          limit: PAGE_LIMIT,
          total_items: localFiltered.length,
          total_pages: 1,
        })
        setUsingFallback(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [debouncedQ, dishTypeId, methodId, maxTime, page, registerDishInCache])

  const hasActiveFilter = Boolean(query.trim()) || dishTypeId !== 'all' || methodId !== 'all' || maxTime !== 'all'

  function resetFilters() {
    setLoading(true)
    setQuery('')
    setDebouncedQ('')
    setDishTypeId('all')
    setMethodId('all')
    setMaxTime('all')
    setPage(1)
  }

  function changePage(nextPage) {
    if (nextPage < 1 || nextPage > (meta.total_pages || 1) || nextPage === page) return
    setLoading(true)
    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Tạo dải số trang gọn gàng quanh trang hiện tại
  const pageNumbers = []
  const totalPages = meta.total_pages || 1
  const startP = Math.max(1, page - 2)
  const endP = Math.min(totalPages, startP + 4)
  for (let p = startP; p <= endP; p++) pageNumbers.push(p)

  return (
    <section id="page-recipes">
      <div className="section-head">
        <div>
          <h3>Khám phá món ăn</h3>
          <p>
            {usingFallback
              ? 'Đang hiển thị bộ công thức mẫu (máy chủ tạm ngắt kết nối)'
              : `Tìm thấy ${meta.total_items.toLocaleString('vi-VN')} công thức món Việt từ cơ sở dữ liệu`}
          </p>
        </div>
        {hasActiveFilter && (
          <button type="button" className="btn-plan-outline" onClick={resetFilters}>
            Đặt lại bộ lọc
          </button>
        )}
      </div>

      <div className="catalog-toolbar">
        <input
          id="catalogSearch"
          value={query}
          onChange={e => {
            setLoading(true)
            setQuery(e.target.value)
            setPage(1)
          }}
          placeholder="⌕  Tìm tên món ăn (VD: thịt kho, canh chua, gà chiên...)"
        />

        <select
          id="dishTypeFilter"
          value={dishTypeId}
          onChange={e => {
            setLoading(true)
            setDishTypeId(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">
            Tất cả loại món{apiDishTypes.length > 0 ? ` (${apiDishTypes.length})` : ''}
          </option>
          {apiDishTypes.map(dt => (
            <option key={dt.dish_type_id} value={String(dt.dish_type_id)}>
              {dt.label}
            </option>
          ))}
        </select>

        <select
          id="methodFilter"
          value={methodId}
          onChange={e => {
            setLoading(true)
            setMethodId(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">Mọi cách chế biến</option>
          {COOKING_METHODS.map(cm => (
            <option key={cm.cooking_method_id} value={String(cm.cooking_method_id)}>
              {cm.method_name}
            </option>
          ))}
        </select>

        <select
          id="timeFilter"
          value={maxTime}
          onChange={e => {
            setLoading(true)
            setMaxTime(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">Mọi thời gian</option>
          <option value="15">Siêu tốc ≤ 15 phút</option>
          <option value="30">Dưới 30 phút</option>
          <option value="45">Dưới 45 phút</option>
          <option value="60">Dưới 60 phút</option>
        </select>
      </div>

      {loading ? (
        <div className="panel" style={{ padding: '32px 20px', textAlign: 'center' }}>
          <p className="pf-muted">Đang tải danh sách công thức món ăn...</p>
        </div>
      ) : items.length > 0 ? (
        <>
          <div className="wide-recipes">
            {items.map(d => (
              <RecipeCard key={d.id} dish={d} onShowRecipe={onShowRecipe} />
            ))}
          </div>

          {totalPages > 1 && (
            <div
              className="catalog-pagination"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                marginTop: 22,
              }}
            >
              <span className="pf-muted">
                Trang <strong>{meta.page}</strong> / {totalPages.toLocaleString('vi-VN')} ({meta.total_items.toLocaleString('vi-VN')} món)
              </span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-plan-outline"
                  disabled={page <= 1}
                  onClick={() => changePage(page - 1)}
                >
                  ← Trước
                </button>
                {startP > 1 && (
                  <>
                    <button type="button" className="mini-btn" onClick={() => changePage(1)}>1</button>
                    {startP > 2 && <span className="pf-muted">…</span>}
                  </>
                )}
                {pageNumbers.map(p => (
                  <button
                    key={p}
                    type="button"
                    className={p === page ? 'primary' : 'mini-btn'}
                    style={p === page ? { padding: '7px 13px', borderRadius: 10 } : undefined}
                    onClick={() => changePage(p)}
                  >
                    {p}
                  </button>
                ))}
                {endP < totalPages && (
                  <>
                    {endP < totalPages - 1 && <span className="pf-muted">…</span>}
                    <button type="button" className="mini-btn" onClick={() => changePage(totalPages)}>
                      {totalPages}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn-plan-outline"
                  disabled={page >= totalPages}
                  onClick={() => changePage(page + 1)}
                >
                  Sau →
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="panel" style={{ padding: '28px 20px', textAlign: 'center' }}>
          <p className="empty-state" style={{ marginBottom: 12 }}>
            Chưa có món ăn phù hợp với tiêu chí đang chọn.
          </p>
          {hasActiveFilter && (
            <button type="button" className="btn-plan-outline" onClick={resetFilters}>
              Xem lại toàn bộ món ăn
            </button>
          )}
        </div>
      )}
    </section>
  )
}
