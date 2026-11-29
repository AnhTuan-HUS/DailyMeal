/**
 * @file pages/RecipesPage.jsx
 * @description Trang Khám phá món ăn (Recipe Catalog Page) hỗ trợ tìm kiếm theo tên/nguyên liệu,
 * lọc theo thời gian nấu, danh mục và Loại món ăn đồng bộ trực tiếp từ API Backend (`GET /api/v1/dish-types`).
 */
import { useEffect, useState } from 'react'
import { dishes } from '@/data/dishes'
import { dishTypesApi } from '@/services'
import RecipeCard from '@/components/recipe/RecipeCard'

// Ánh xạ dish_type_name từ Backend (/api/v1/dish-types) sang trường type của món ăn
const BACKEND_TYPE_TO_LOCAL = {
  main: 'man',
  soup: 'canh',
  side: 'rau',
}

/**
 * Hiển thị danh mục công thức món ăn kèm thanh công cụ tìm kiếm và bộ lọc kết nối CSDL PostgreSQL.
 *
 * Đầu vào:
 *   props ({ onShowRecipe: (dishId: number) => void, initialQuery?: string }):
 *     - onShowRecipe: Hàm mở chi tiết cách nấu món ăn trên trang Vào bếp.
 *     - initialQuery: Từ khóa truyền từ thanh tìm kiếm Hero ở Trang chủ (nếu có).
 * Đầu ra:
 *   JSX.Element
 */
export default function RecipesPage({ onShowRecipe, initialQuery = '' }) {
  const [query, setQuery] = useState(initialQuery)
  const [category, setCategory] = useState('all')
  const [dishType, setDishType] = useState('all')
  const [time, setTime] = useState('all')
  const [apiDishTypes, setApiDishTypes] = useState([])

  // Kết nối API GET /api/v1/dish-types khi mở trang Khám phá món ăn
  useEffect(() => {
    let active = true
    dishTypesApi
      .list()
      .then(list => {
        if (active && Array.isArray(list) && list.length > 0) {
          setApiDishTypes(list)
        }
      })
      .catch(() => {
        // Fallback giữ nguyên bộ lọc mặc định nếu Backend chưa bật
      })
    return () => {
      active = false
    }
  }, [])

  const filtered = dishes.filter(d => {
    const matchQ =
      !query ||
      d.name.toLowerCase().includes(query.toLowerCase()) ||
      d.desc.toLowerCase().includes(query.toLowerCase()) ||
      d.ingredients.join(' ').toLowerCase().includes(query.toLowerCase())
    const matchCat = category === 'all' || d.category === category
    const mappedType = BACKEND_TYPE_TO_LOCAL[dishType] || dishType
    const matchType = dishType === 'all' || d.type === mappedType
    const matchTime = time === 'all' || d.time <= Number(time)
    return matchQ && matchCat && matchType && matchTime
  })

  return (
    <section id="page-recipes">
      <div className="section-head">
        <div>
          <h3>Khám phá món ăn</h3>
          <p>Tìm cảm hứng mới cho mỗi bữa cơm gia đình</p>
        </div>
      </div>
      <div className="catalog-toolbar">
        <input
          id="catalogSearch"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="⌕  Tìm tên món ăn hoặc nguyên liệu..."
        />
        {apiDishTypes.length > 0 && (
          <select id="dishTypeFilter" value={dishType} onChange={e => setDishType(e.target.value)}>
            <option value="all">Tất cả loại món ({apiDishTypes.length})</option>
            {apiDishTypes.map(dt => (
              <option key={dt.dish_type_id} value={dt.dish_type_name}>
                {dt.label}
              </option>
            ))}
          </select>
        )}
        <select id="categoryFilter" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="all">Tất cả danh mục</option>
          <option value="Món truyền thống">Món truyền thống</option>
          <option value="Thanh mát">Thanh mát</option>
          <option value="Dễ làm">Dễ làm</option>
          <option value="Bổ dưỡng">Bổ dưỡng</option>
        </select>
        <select id="timeFilter" value={time} onChange={e => setTime(e.target.value)}>
          <option value="all">Mọi thời gian</option>
          <option value="30">Dưới 30 phút</option>
          <option value="45">Dưới 45 phút</option>
        </select>
      </div>
      <div className="wide-recipes">
        {filtered.length > 0
          ? filtered.map(d => <RecipeCard key={d.id} dish={d} onShowRecipe={onShowRecipe} />)
          : <p className="empty-state">Chưa có món ăn phù hợp. Thử tìm kiếm khác nhé.</p>}
      </div>
    </section>
  )
}
