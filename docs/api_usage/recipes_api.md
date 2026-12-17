# Hướng Dẫn Sử Dụng & Gọi API Công Thức Món Ăn (Recipes)

Tài liệu này hướng dẫn chi tiết cách gọi, truyền tham số và xử lý kết quả cho **5 API** thuộc phân hệ **Công thức Món ăn (`/api/v1/recipes`)**.

- **Base URL (môi trường local):** `http://localhost:18000/api/v1/recipes`
- **Giao diện test trực tiếp (Swagger UI):** `http://localhost:18000/docs`
- **Xác thực & Phân quyền:**
  - `GET` (xem danh sách, xem chi tiết): **Công khai** (không cần đăng nhập).
  - `POST`, `PUT`, `DELETE`: Yêu cầu `Authorization: Bearer <access_token>` với vai trò **`ADMIN`** hoặc **`CONTENT_EDITOR`**.
- **Định dạng dữ liệu:** `application/json` (UTF-8)
- **Mã nguồn liên quan:**
  - Endpoint: `backend/app/api/v1/endpoints/recipes.py`
  - Service: `backend/app/services/recipe_service.py`
  - Repository: `backend/app/repositories/recipe_repo.py`
  - Schema (Quy tắc vào/ra): `backend/app/schemas/recipe.py`

---

## Tổng Quan 5 API

| STT | Method | Endpoint | Mục đích | Quyền hạn | HTTP thành công |
| :-: | :--- | :--- | :--- | :---: | :---: |
| 1 | `POST` | `/api/v1/recipes` | Thêm công thức món ăn mới kèm nguyên liệu và các bước làm | `ADMIN`, `CONTENT_EDITOR` | `201 Created` |
| 2 | `GET` | `/api/v1/recipes` | Lấy danh sách công thức (tìm kiếm, lọc, phân trang) | Công khai | `200 OK` |
| 3 | `GET` | `/api/v1/recipes/{recipe_id}` | Xem chi tiết 1 công thức kèm nguyên liệu & các bước chế biến | Công khai | `200 OK` |
| 4 | `PUT` | `/api/v1/recipes/{recipe_id}` | Cập nhật thông tin & đồng bộ danh sách nguyên liệu / bước làm | `ADMIN`, `CONTENT_EDITOR` | `200 OK` |
| 5 | `DELETE` | `/api/v1/recipes/{recipe_id}` | Xóa công thức món ăn khỏi hệ thống | `ADMIN`, `CONTENT_EDITOR` | `200 OK` |

---

## Cấu Trúc Phản Hồi Chuẩn (`ResponseEnvelope`)

Mọi API thành công đều được bọc trong cấu trúc chung:

```json
{
  "success": true,
  "message": "Thông báo kết quả bằng tiếng Việt",
  "data": { ... },
  "meta": null
}
```

Riêng API lấy danh sách (`GET /api/v1/recipes`) có thêm trường `meta` chứa thông tin phân trang:

```json
"meta": {
  "page": 1,
  "limit": 20,
  "total_items": 48,
  "total_pages": 3
}
```

---

## Chi Tiết Từng API & Ví Dụ Gọi Thử

### 1. Thêm công thức món ăn mới (`POST /api/v1/recipes`)

Tạo mới một công thức trong bảng `recipe` và tự động chèn danh sách định lượng nguyên liệu (`recipe_ingredient`) cùng các bước chế biến (`recipe_step`) trong cùng 1 transaction.

#### Quy tắc dữ liệu đầu vào (`RecipeCreate`)

| Trường | Kiểu | Bắt buộc | Ràng buộc & Ghi chú |
| :--- | :--- | :---: | :--- |
| `recipe_name` | `string` | Có | 1–200 ký tự (tự động cắt khoảng trắng đầu/cuối). |
| `instructions` | `string` | Có | Tối thiểu 1 ký tự. Hướng dẫn chế biến tổng quát. |
| `dish_type_id` | `int` | Có | `> 0`, phải tồn tại trong bảng `dish_type`. |
| `cooking_method_id` | `int` | Có | `> 0`, phải tồn tại trong bảng `cooking_method`. |
| `cooking_time` | `int` | Không | `>= 0`, mặc định `20` (phút). |
| `servings` | `int` | Không | `> 0`, mặc định `1` (khẩu phần chuẩn). |
| `description` | `string \| null` | Không | Mặc định `null`. Mô tả ngắn gọn về món ăn. |
| `image_url` | `string \| null` | Không | Mặc định `null`. Đường dẫn ảnh đại diện món ăn. |
| `source_url` | `string \| null` | Không | Mặc định `null`. Đường dẫn nguồn tham khảo. |
| `ingredients` | `array[RecipeIngredientIn]` | Không | Mặc định `[]`. Mỗi phần tử gồm `ingredient_id` (`int > 0`, không trùng, phải tồn tại), `quantity` (`float > 0`), `unit` (`string`, 1–30 ký tự). |
| `steps` | `array[RecipeStepIn]` | Không | Mặc định `[]`. Mỗi phần tử gồm `step_number` (`int > 0`, không trùng), `instruction_text` (`string >= 1 ký tự`), `image_url` (`string \| null`). |

#### Ví dụ gọi bằng `curl`

```bash
curl -X POST "http://localhost:18000/api/v1/recipes" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "recipe_name": "Thịt ba chỉ kho trứng cút",
    "description": "Món mặn đậm đà chuẩn vị cơm gia đình Việt",
    "instructions": "Ướp thịt 20 phút rồi kho nhỏ lửa cùng trứng cút và nước dừa đến khi thịt mềm",
    "cooking_time": 45,
    "servings": 2,
    "image_url": null,
    "source_url": null,
    "dish_type_id": 1,
    "cooking_method_id": 1,
    "ingredients": [
      { "ingredient_id": 1, "quantity": 300, "unit": "g" },
      { "ingredient_id": 2, "quantity": 10, "unit": "quả" }
    ],
    "steps": [
      {
        "step_number": 1,
        "instruction_text": "Thịt ba chỉ rửa sạch, cắt miếng vuông vừa ăn và ướp gia vị 20 phút",
        "image_url": null
      },
      {
        "step_number": 2,
        "instruction_text": "Thắng nước màu, đảo săn thịt rồi đổ nước dừa và trứng cút vào kho liu riu 35 phút",
        "image_url": null
      }
    ]
  }'
```

#### Ví dụ phản hồi thành công (`201 Created`)

```json
{
  "success": true,
  "message": "Thêm công thức món ăn thành công",
  "data": {
    "recipe_id": 15,
    "recipe_name": "Thịt ba chỉ kho trứng cút",
    "description": "Món mặn đậm đà chuẩn vị cơm gia đình Việt",
    "instructions": "Ướp thịt 20 phút rồi kho nhỏ lửa cùng trứng cút và nước dừa đến khi thịt mềm",
    "cooking_time": 45,
    "servings": 2,
    "image_url": null,
    "source_url": null,
    "dish_type_id": 1,
    "cooking_method_id": 1,
    "dish_type": {
      "dish_type_id": 1,
      "dish_type_name": "Món mặn"
    },
    "cooking_method": {
      "cooking_method_id": 1,
      "method_code": "braised",
      "method_name": "Kho / Rim",
      "description": "Chế biến nhỏ lửa cho thấm gia vị"
    },
    "ingredients": [
      {
        "ingredient_id": 1,
        "ingredient_name": "Thịt ba chỉ heo",
        "quantity": 300.0,
        "unit": "g"
      },
      {
        "ingredient_id": 2,
        "ingredient_name": "Trứng cút",
        "quantity": 10.0,
        "unit": "quả"
      }
    ],
    "steps": [
      {
        "step_id": 41,
        "step_number": 1,
        "instruction_text": "Thịt ba chỉ rửa sạch, cắt miếng vuông vừa ăn và ướp gia vị 20 phút",
        "image_url": null
      },
      {
        "step_id": 42,
        "step_number": 2,
        "instruction_text": "Thắng nước màu, đảo săn thịt rồi đổ nước dừa và trứng cút vào kho liu riu 35 phút",
        "image_url": null
      }
    ]
  },
  "meta": null
}
```

---

### 2. Lấy danh sách công thức món ăn (`GET /api/v1/recipes`)

Hỗ trợ tìm kiếm không phân biệt hoa thường (`ILIKE`) theo `recipe_name`, lọc theo `dish_type_id`, `cooking_method_id`, thời gian nấu tối đa `max_cook_time`, và phân trang.

#### Query Parameters

| Tham số | Kiểu | Mặc định | Mô tả |
| :--- | :--- | :---: | :--- |
| `q` | `string` | `null` | Từ khóa tìm kiếm theo tên món ăn (VD: `q=kho`). |
| `dish_type_id` | `int` | `null` | Lọc theo ID loại món ăn (`> 0`). |
| `cooking_method_id` | `int` | `null` | Lọc theo ID phương pháp chế biến (`> 0`). |
| `max_cook_time` | `int` | `null` | Lọc các món có `cooking_time <= max_cook_time` (`>= 0`, đơn vị phút). |
| `page` | `int` | `1` | Trang cần lấy (`>= 1`). |
| `limit` | `int` | `20` | Số bản ghi mỗi trang (`1 <= limit <= 100`). |

#### Ví dụ gọi bằng `curl`

```bash
# Lấy trang 1, tối đa 10 món mặn (dish_type_id=1) nấu dưới 30 phút có chứa chữ "thịt"
curl -X GET "http://localhost:18000/api/v1/recipes?q=th%E1%BB%8Bt&dish_type_id=1&max_cook_time=30&page=1&limit=10"
```

#### Ví dụ gọi bằng JavaScript (`fetch`)

```javascript
const params = new URLSearchParams({
  q: "thịt",
  dish_type_id: "1",
  max_cook_time: "30",
  page: "1",
  limit: "10",
});

const res = await fetch(`http://localhost:18000/api/v1/recipes?${params}`);
const json = await res.json();
console.log(json.data, json.meta);
```

---

### 3. Xem chi tiết một công thức (`GET /api/v1/recipes/{recipe_id}`)

Trả về đầy đủ thông tin của 1 công thức kèm `dish_type`, `cooking_method`, danh sách `ingredients` (có `ingredient_name`) và `steps` đã sắp xếp theo `step_number` tăng dần.

#### Path Parameter
- `recipe_id` (`int`, bắt buộc): ID của công thức cần xem.

#### Ví dụ gọi bằng `curl`

```bash
curl -X GET "http://localhost:18000/api/v1/recipes/15"
```

---

### 4. Cập nhật công thức món ăn (`PUT /api/v1/recipes/{recipe_id}`)

Cho phép **cập nhật từng phần (partial update)**: chỉ truyền những trường cần thay đổi; các trường không gửi lên sẽ giữ nguyên giá trị cũ trong Database.

> **Lưu ý quan trọng:**
> - Các trường bắt buộc của bảng `recipe` (`recipe_name`, `instructions`, `cooking_time`, `servings`, `dish_type_id`, `cooking_method_id`) **không được gửi rõ giá trị `null`** (sẽ bị từ chối với lỗi `400 Bad Request`).
> - Với `ingredients` và `steps`:
>   - **Không truyền trường đó** (hoặc gửi `null`): Giữ nguyên danh sách cũ trong DB.
>   - **Truyền `[]`**: Xóa toàn bộ danh sách nguyên liệu / bước làm hiện có của công thức.
>   - **Truyền `[...]`**: Xóa danh sách cũ và thay thế hoàn toàn bằng danh sách mới trong cùng 1 transaction.

#### Ví dụ gọi bằng `curl` (chỉ sửa thời gian nấu và khẩu phần)

```bash
curl -X PUT "http://localhost:18000/api/v1/recipes/15" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "cooking_time": 40,
    "servings": 4
  }'
```

#### Ví dụ gọi bằng `curl` (thay thế lại danh sách nguyên liệu và các bước nấu)

```bash
curl -X PUT "http://localhost:18000/api/v1/recipes/15" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "ingredients": [
      { "ingredient_id": 1, "quantity": 500, "unit": "g" }
    ],
    "steps": [
      { "step_number": 1, "instruction_text": "Sơ chế và ướp thịt 15 phút", "image_url": null },
      { "step_number": 2, "instruction_text": "Kho nhỏ lửa 30 phút cho sánh nước", "image_url": null }
    ]
  }'
```

---

### 5. Xóa công thức món ăn (`DELETE /api/v1/recipes/{recipe_id}`)

Xóa một công thức khỏi bảng `recipe`. Các bản ghi con trong `recipe_ingredient`, `recipe_step`, `meal_history_recipe`, `favorite_recipe` sẽ tự động bị xóa theo (`ON DELETE CASCADE`).

#### Ví dụ gọi bằng `curl`

```bash
curl -X DELETE "http://localhost:18000/api/v1/recipes/15" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

#### Ví dụ phản hồi thành công (`200 OK`)

```json
{
  "success": true,
  "message": "Đã xóa công thức món ăn ID 15",
  "data": null,
  "meta": null
}
```

---

## Bảng Mã Lỗi Thường Gặp (Error Handling)

| HTTP Status | Nguyên nhân | Ví dụ `detail` trả về |
| :---: | :--- | :--- |
| `400 Bad Request` | `dish_type_id` / `cooking_method_id` không tồn tại; trùng `ingredient_id` hoặc `ingredient_id` không tồn tại; trùng `step_number`; hoặc gửi `null` cho trường bắt buộc khi `PUT`. | `"Các ingredient_id không tồn tại trong hệ thống: [999]"` |
| `401 Unauthorized` | Thiếu header `Authorization`, token không hợp lệ, đã hết hạn hoặc đã đăng xuất (khi gọi `POST`/`PUT`/`DELETE`). | `"Token không hợp lệ hoặc đã hết hạn"` |
| `403 Forbidden` | Người dùng đã đăng nhập nhưng không có vai trò `ADMIN` hoặc `CONTENT_EDITOR` (hoặc vai trò đã bị vô hiệu hóa). | `"Bạn không có quyền thực hiện thao tác này"` |
| `404 Not Found` | `recipe_id` không tồn tại trong Database (khi gọi `GET/{id}`, `PUT/{id}`, `DELETE/{id}`). | `"Không tìm thấy công thức món ăn với ID 9999"` |
| `409 Conflict` | Vi phạm ràng buộc toàn vẹn dữ liệu CSDL khi `commit` (race condition hoặc ràng buộc khóa ngoại). | `"Không thể tạo công thức món ăn do vi phạm ràng buộc dữ liệu"` |
| `422 Unprocessable Entity` | Dữ liệu gửi lên vi phạm quy tắc Pydantic (thiếu trường bắt buộc, chuỗi chỉ toàn khoảng trắng, `cooking_time < 0`, `servings <= 0`, `quantity <= 0`, `step_number <= 0`, `page < 1`...). | Chi tiết lỗi validation từng trường do FastAPI tự sinh. |
| `503 Service Unavailable` | Redis tạm thời gián đoạn khi kiểm tra token blacklist (khi gọi `POST`/`PUT`/`DELETE`). | `"Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau"` |
