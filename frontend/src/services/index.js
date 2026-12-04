/**
 * @file services/index.js
 * @description Tập hợp các Service gọi API nghiệp vụ kết nối trực tiếp với FastAPI Backend (`/api/v1/*`).
 * Đóng vai trò lớp trung gian giữa Giao diện React (Pages/Components) và HTTP Client (`http.js`).
 */
import { http } from './http'

/**
 * Nhóm API kiểm tra trạng thái hoạt động của máy chủ Backend.
 */
export const healthApi = {
  /**
   * Kiểm tra kết nối tới endpoint `/health` của Backend.
   *
   * Đầu vào: Không có.
   * Đầu ra: Promise<{ status: string, service: string, environment: string }>
   */
  ping: () => fetch('/health').then(r => r.json()),
}

/** Từ điển ánh xạ mã loại món ăn trong CSDL (`dish_type_name`) sang nhãn hiển thị tiếng Việt. */
export const DISH_TYPE_VI_LABELS = {
  main: 'Món mặn chính',
  soup: 'Món canh',
  side: 'Món ăn kèm / Xào',
  staple: 'Món tinh bột',
  appetizer_condiment: 'Khai vị & Nước chấm',
  dessert: 'Tráng miệng',
}

/**
 * Nhóm API Danh mục Loại món ăn — Kết nối với `backend/app/api/v1/endpoints/dish_types.py`.
 */
export const dishTypesApi = {
  /**
   * Lấy toàn bộ danh mục loại món ăn từ PostgreSQL (`GET /api/v1/dish-types`)
   * và gắn thêm nhãn tiếng Việt `label` phục vụ hiển thị trên bộ lọc UI.
   *
   * Đầu vào:
   *   Không có.
   * Đầu ra:
   *   Promise<Array<{ dish_type_id: number, dish_type_name: string, label: string }>>
   */
  async list() {
    // 1. Gọi API lấy danh sách DishTypeOut từ Backend
    const items = await http('/dish-types')

    // 2. Bổ sung trường label tiếng Việt tương ứng với từng mã dish_type_name
    return (items || []).map(item => ({
      ...item,
      label: DISH_TYPE_VI_LABELS[item.dish_type_name] || item.dish_type_name,
    }))
  },
}

/**
 * Nhóm API Danh mục Nguyên liệu & Dinh dưỡng — Kết nối với `backend/app/api/v1/endpoints/ingredients.py`.
 */
export const ingredientsApi = {
  /**
   * Tìm kiếm, lọc theo nhóm thực phẩm và phân trang danh mục nguyên liệu (`GET /api/v1/ingredients`).
   *
   * Đầu vào:
   *   params (object, optional):
   *     - q (string): Từ khóa tìm kiếm theo tên hoặc mã nguyên liệu.
   *     - food_group (string): Tên nhóm thực phẩm cần lọc.
   *     - page (number): Trang hiện tại (bắt đầu từ 1).
   *     - limit (number): Số bản ghi tối đa mỗi trang (1 - 100).
   * Đầu ra:
   *   Promise<{ items: Array<object>, meta: { page: number, limit: number, total_items: number, total_pages: number } }>
   */
  async list(params = {}) {
    // Giữ nguyên ResponseEnvelope để lấy đồng thời cả mảng `data` và thông tin phân trang `meta`
    const envelope = await http('/ingredients', { params, rawEnvelope: true })
    return {
      items: envelope?.data || [],
      meta: envelope?.meta || { page: 1, limit: 20, total_items: 0, total_pages: 1 },
    }
  },

  /**
   * Xem thông tin chi tiết và 86 chỉ số dinh dưỡng của một nguyên liệu (`GET /api/v1/ingredients/{id}`).
   *
   * Đầu vào:
   *   ingredientId (number): Khóa chính `ingredient_id` cần tra cứu.
   * Đầu ra:
   *   Promise<object>: Đối tượng `IngredientOut` kèm mảng `nutrients`.
   */
  get(ingredientId) {
    return http(`/ingredients/${ingredientId}`)
  },

  /**
   * Thêm mới một nguyên liệu vào danh mục chuẩn trong PostgreSQL (`POST /api/v1/ingredients`).
   *
   * Đầu vào:
   *   payload (object): Dữ liệu theo schema `IngredientCreate` (`code`, `ingredient_name`, `food_group`, `market_stall`, `waste_rate_percent`, `nutrients`).
   * Đầu ra:
   *   Promise<object>: Đối tượng nguyên liệu vừa được khởi tạo.
   */
  create(payload) {
    return http('/ingredients', { method: 'POST', body: payload })
  },

  /**
   * Cập nhật thông tin hoặc thành phần dinh dưỡng của nguyên liệu (`PUT /api/v1/ingredients/{id}`).
   *
   * Đầu vào:
   *   ingredientId (number): ID nguyên liệu cần chỉnh sửa.
   *   payload (object): Các trường cần cập nhật theo schema `IngredientUpdate`.
   * Đầu ra:
   *   Promise<object>: Đối tượng nguyên liệu sau khi cập nhật.
   */
  update(ingredientId, payload) {
    return http(`/ingredients/${ingredientId}`, { method: 'PUT', body: payload })
  },

  /**
   * Xóa một nguyên liệu khỏi danh mục (`DELETE /api/v1/ingredients/{id}`).
   *
   * Đầu vào:
   *   ingredientId (number): ID nguyên liệu cần xóa.
   * Đầu ra:
   *   Promise<null>: Hoàn tất nếu xóa thành công (ném lỗi 409 nếu đang gắn với công thức món ăn).
   */
  remove(ingredientId) {
    return http(`/ingredients/${ingredientId}`, { method: 'DELETE' })
  },
}

/**
 * Nhóm API Tài khoản cá nhân — Kết nối tới `/api/v1/users/*` (xem, sửa hồ sơ, cập nhật ảnh đại diện, đổi mật khẩu).
 */
export const usersApi = {
  getMe: () => http('/users/me'),
  updateMe: payload => http('/users/me', { method: 'PATCH', body: payload }),
  changePassword: payload => http('/users/me/password', { method: 'PATCH', body: payload }),
  uploadAvatar: file => {
    const fd = new FormData()
    fd.append('file', file)
    return http('/users/me/avatar', { method: 'POST', body: fd })
  },
}

/**
 * Nhóm API Công thức món ăn — Sẵn sàng kết nối khi Backend mở router `/api/v1/recipes`.
 */
export const recipesApi = {
  /**
   * Lấy danh sách công thức món ăn có bộ lọc (`GET /api/v1/recipes`).
   *
   * Đầu vào: params (object, optional) — Bộ lọc tìm kiếm công thức.
   * Đầu ra: Promise<Array<object>>
   */
  list: params => http('/recipes', { params }),

  /**
   * Xem chi tiết công thức, nguyên liệu và các bước chế biến theo ID (`GET /api/v1/recipes/{id}`).
   *
   * Đầu vào: id (number) — Mã `recipe_id` của món ăn.
   * Đầu ra: Promise<object>
   */
  get: id => http(`/recipes/${id}`),
}
