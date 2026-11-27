// ============================================================
// TẤT CẢ CÁC HÀM GỌI API BACKEND ĐẶT TẠI ĐÂY
// Cấu trúc: Frontend Component -> Services (file này) -> http.js -> Backend FastAPI (/api/v1/...)
// ============================================================
import { http } from './http'

// 1. Kiểm tra sức khỏe hệ thống
export const healthApi = {
  ping: () => fetch('/health').then(r => r.json()),
}

// 2. API Danh mục Loại món ăn (Backend: GET /api/v1/dish-types)
export const DISH_TYPE_VI_LABELS = {
  main: 'Món mặn chính',
  soup: 'Món canh',
  side: 'Món ăn kèm / Xào',
  staple: 'Món tinh bột',
  appetizer_condiment: 'Khai vị & Nước chấm',
  dessert: 'Tráng miệng',
}

export const dishTypesApi = {
  /** Lấy toàn bộ danh mục loại món ăn từ PostgreSQL */
  async list() {
    const items = await http('/dish-types')
    return (items || []).map(item => ({
      ...item,
      label: DISH_TYPE_VI_LABELS[item.dish_type_name] || item.dish_type_name,
    }))
  },
}

// 3. API Danh mục Nguyên liệu & Dinh dưỡng (Backend: /api/v1/ingredients)
export const ingredientsApi = {
  /**
   * Tìm kiếm, lọc theo nhóm thực phẩm và phân trang nguyên liệu
   * @param {{ q?: string, food_group?: string, page?: number, limit?: number }} params
   * @returns {Promise<{ items: Array, meta: Object }>}
   */
  async list(params = {}) {
    const envelope = await http('/ingredients', { params, rawEnvelope: true })
    return {
      items: envelope?.data || [],
      meta: envelope?.meta || { page: 1, limit: 20, total_items: 0, total_pages: 1 },
    }
  },

  /** Xem chi tiết 1 nguyên liệu kèm 86 chỉ số dinh dưỡng */
  get(ingredientId) {
    return http(`/ingredients/${ingredientId}`)
  },

  /** Thêm nguyên liệu mới vào danh mục chuẩn */
  create(payload) {
    return http('/ingredients', { method: 'POST', body: payload })
  },

  /** Cập nhật nguyên liệu */
  update(ingredientId, payload) {
    return http(`/ingredients/${ingredientId}`, { method: 'PUT', body: payload })
  },

  /** Xóa nguyên liệu */
  remove(ingredientId) {
    return http(`/ingredients/${ingredientId}`, { method: 'DELETE' })
  },
}

// 4. API Công thức món ăn (Sẵn sàng khi Backend mở /api/v1/recipes)
export const recipesApi = {
  list: params => http('/recipes', { params }),
  get: id => http(`/recipes/${id}`),
}
