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
    <section id="page-recipes" className="recipes-page">
      {/* Mô tả ngắn gọn dưới tiêu đề Topbar */}
      <p className="recipes-lead">
        {usingFallback
          ? 'Đang hiển thị bộ công thức mẫu (máy chủ tạm ngắt kết nối)'
          : `Tìm thấy ${meta.total_items.toLocaleString('vi-VN')} công thức món Việt từ cơ sở dữ liệu`}
      </p>

      {/* Thanh tìm kiếm và các bộ lọc tinh gọn */}
      <div className="recipes-toolbar">
        <div className="recipes-search-wrap">
          <svg
            className="recipes-search-icon"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            id="catalogSearch"
            type="search"
            value={query}
            onChange={e => {
              setLoading(true)
              setQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Tìm tên món ăn (VD: thịt kho, canh chua, gà chiên...)"
            aria-label="Tìm tên món ăn hoặc nguyên liệu"
          />
          {query && (
            <button
              className="recipes-search-clear"
              onClick={() => {
                setLoading(true)
                setQuery('')
                setPage(1)
              }}
              aria-label="Xóa tìm kiếm"
              type="button"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>

        <div className="recipes-filters">
          <select
            id="methodFilter"
            className="recipes-select"
            value={methodId}
            onChange={e => {
              setLoading(true)
              setMethodId(e.target.value)
              setPage(1)
            }}
            aria-label="Lọc theo cách chế biến"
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
            className="recipes-select"
            value={maxTime}
            onChange={e => {
              setLoading(true)
              setMaxTime(e.target.value)
              setPage(1)
            }}
            aria-label="Lọc theo thời gian"
          >
            <option value="all">Mọi thời gian</option>
            <option value="15">Siêu tốc ≤ 15 phút</option>
            <option value="30">Dưới 30 phút</option>
            <option value="45">Dưới 45 phút</option>
            <option value="60">Dưới 60 phút</option>
          </select>
        </div>
      </div>

      {/* Hàng danh mục loại món ăn dạng pill (đồng bộ DB /api/v1/dish-types) & trạng thái */}
      <div className="recipes-subbar">
        <div className="recipes-chips" role="tablist" aria-label="Bộ lọc loại món ăn">
          <button
            type="button"
            role="tab"
            aria-selected={dishTypeId === 'all'}
            className={`recipes-chip${dishTypeId === 'all' ? ' active' : ''}`}
            onClick={() => {
              setLoading(true)
              setDishTypeId('all')
              setPage(1)
            }}
          >
            Tất cả món
          </button>
          {apiDishTypes.map(dt => (
            <button
              key={dt.dish_type_id}
              type="button"
              role="tab"
              aria-selected={dishTypeId === String(dt.dish_type_id)}
              className={`recipes-chip${dishTypeId === String(dt.dish_type_id) ? ' active' : ''}`}
              onClick={() => {
                setLoading(true)
                setDishTypeId(String(dt.dish_type_id))
                setPage(1)
              }}
            >
              {dt.label}
            </button>
          ))}
        </div>

        <div className="recipes-status">
          <span className="recipes-count">
            <strong>{meta.total_items.toLocaleString('vi-VN')}</strong> món ăn{hasActiveFilter ? ' phù hợp' : ''}
            {totalPages > 1 && (
              <span className="recipes-page-hint"> · Trang {meta.page}/{totalPages.toLocaleString('vi-VN')}</span>
            )}
          </span>
          {hasActiveFilter && (
            <button type="button" className="recipes-reset-btn" onClick={resetFilters}>
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Danh sách thẻ món ăn */}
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

          {/* ── Thanh chuyển trang (Pagination Controls) ── */}
          {totalPages > 1 && (
            <nav className="recipes-pagination" aria-label="Phân trang danh sách món ăn">
              <button
                type="button"
                className="recipes-page-btn recipes-page-prev"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
              >
                <span aria-hidden="true">&larr;</span>
                <span>Trang trước</span>
              </button>

              <div className="recipes-page-numbers">
                {startP > 1 && (
                  <>
                    <button type="button" className="recipes-page-num" onClick={() => changePage(1)}>1</button>
                    {startP > 2 && <span className="recipes-page-hint" style={{ padding: '0 4px' }}>…</span>}
                  </>
                )}
                {pageNumbers.map(p => (
                  <button
                    key={p}
                    type="button"
                    className={`recipes-page-num${p === page ? ' active' : ''}`}
                    onClick={() => changePage(p)}
                    aria-current={p === page ? 'page' : undefined}
                    aria-label={`Trang ${p}`}
                  >
                    {p}
                  </button>
                ))}
                {endP < totalPages && (
                  <>
                    {endP < totalPages - 1 && <span className="recipes-page-hint" style={{ padding: '0 4px' }}>…</span>}
                    <button type="button" className="recipes-page-num" onClick={() => changePage(totalPages)}>
                      {totalPages}
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                className="recipes-page-btn recipes-page-next"
                disabled={page >= totalPages}
                onClick={() => changePage(page + 1)}
              >
                <span>Trang sau</span>
                <span aria-hidden="true">&rarr;</span>
              </button>
            </nav>
          )}
        </>
      ) : (
        <div className="recipes-empty">
          <div className="recipes-empty-icon">&#9906;</div>
          <h4>Chưa có món ăn phù hợp với tiêu chí đang chọn</h4>
          <p>Thử thay đổi từ khóa hoặc chọn danh mục khác để khám phá thêm món ngon nhé</p>
          {hasActiveFilter && (
            <button type="button" className="recipes-reset-btn" onClick={resetFilters}>
              Xem lại toàn bộ món ăn
            </button>
          )}
        </div>
      )}
    </section>
  )
}
