# Hướng Dẫn Sử Dụng & Gọi API Hồ Sơ Ăn Uống (Eating Profiles)

Tài liệu này hướng dẫn chi tiết cách gọi, truyền tham số và xử lý kết quả cho **5 API** thuộc phân hệ **Hồ sơ ăn uống (`/api/v1/eating-profiles`)**.

- **Base URL (môi trường local):** `http://localhost:18000/api/v1/eating-profiles`
- **Giao diện test trực tiếp (Swagger UI):** `http://localhost:18000/docs`
- **Xác thực bắt buộc:** Toàn bộ 5 API đều yêu cầu `Authorization: Bearer <access_token>` (lấy từ `POST /api/v1/auth/login`). Mỗi người dùng chỉ được xem, sửa, xóa các hồ sơ do chính mình tạo.
- **Định dạng dữ liệu:** `application/json` (UTF-8)
- **Mã nguồn liên quan:**
  - Endpoint: `backend/app/api/v1/endpoints/eating_profiles.py`
  - Service: `backend/app/services/eating_profile_service.py`
  - Repository: `backend/app/repositories/eating_profile_repo.py`
  - Schema (Quy tắc vào/ra): `backend/app/schemas/eating_profile.py`

---

## Tổng Quan 5 API

| STT | Method | Endpoint | Mục đích | HTTP thành công |
| :-: | :--- | :--- | :--- | :---: |
| 1 | `POST` | `/api/v1/eating-profiles` | Tạo hồ sơ ăn uống mới kèm danh sách nguyên liệu hạn chế | `201 Created` |
| 2 | `GET` | `/api/v1/eating-profiles` | Lấy danh sách tất cả hồ sơ ăn uống của người dùng hiện tại | `200 OK` |
| 3 | `GET` | `/api/v1/eating-profiles/{profile_id}` | Xem chi tiết 1 hồ sơ ăn uống kèm danh sách nguyên liệu hạn chế | `200 OK` |
| 4 | `PUT` | `/api/v1/eating-profiles/{profile_id}` | Cập nhật thông tin hồ sơ & đồng bộ danh sách nguyên liệu hạn chế | `200 OK` |
| 5 | `DELETE` | `/api/v1/eating-profiles/{profile_id}` | Xóa hồ sơ ăn uống cùng các hạn chế nguyên liệu liên quan | `200 OK` |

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

### Giá trị hợp lệ của `sex`

| Giá trị | Ý nghĩa |
| :--- | :--- |
| `MALE` | Nam |
| `FEMALE` | Nữ |

### Giá trị hợp lệ của `activity_level`

| Giá trị | Ý nghĩa |
| :--- | :--- |
| `LIGHT` | Vận động nhẹ / ít vận động *(mặc định)* |
| `MODERATE` | Vận động trung bình / lao động vừa |
| `HEAVY` | Vận động nặng / lao động nặng |

### Giá trị hợp lệ của `restriction_type`

| Giá trị | Ý nghĩa |
| :--- | :--- |
| `ALLERGY` | Dị ứng (loại trừ cứng khi gợi ý món ăn) |
| `CANNOT_EAT` | Không ăn được / kiêng (loại trừ cứng khi gợi ý món ăn) |
| `DISLIKE` | Không thích (giảm độ ưu tiên khi gợi ý món ăn) |

---

## Chi Tiết Từng API & Ví Dụ Gọi Thử

### 1. Tạo hồ sơ ăn uống mới (`POST /api/v1/eating-profiles`)

Tạo mới một hồ sơ ăn uống trong bảng `eating_profile` cho người dùng đang đăng nhập và đồng thời lưu các nguyên liệu hạn chế vào bảng `profile_ingredient_restriction` trong cùng 1 transaction.

Hệ thống tự động tính `age = năm_hiện_tại - birth_year` và tự động đồng bộ hai cờ tuổi `is_child` (`age < 12`) và `is_elderly` (`age >= 60`) từ `birth_year`.

#### Quy tắc dữ liệu đầu vào (`EatingProfileCreate`)

| Trường | Kiểu | Bắt buộc | Ràng buộc & Ghi chú |
| :--- | :--- | :---: | :--- |
| `profile_name` | `string` | Có | 1–100 ký tự, tự động cắt khoảng trắng đầu/cuối (VD: `"Bé Bo (4 tuổi)"`, `"Ông nội"`). |
| `birth_year` | `integer` | Có | Từ `1900` đến năm hiện tại. Dùng để tự tính `age` và đồng bộ `is_child`, `is_elderly`. |
| `sex` | `string` | Có | Giới tính sinh học: `MALE` \| `FEMALE`. |
| `activity_level` | `string` | Không | Mức độ vận động: `LIGHT` \| `MODERATE` \| `HEAVY`. Mặc định: `LIGHT`. |
| `is_child` | `boolean` | Không | Mặc định: `false`. Luôn bị backend ghi đè tự động theo `birth_year` (`age < 12`). |
| `is_elderly` | `boolean` | Không | Mặc định: `false`. Luôn bị backend ghi đè tự động theo `birth_year` (`age >= 60`). |
| `spice_level` | `integer` | Không | Từ `0` (không ăn cay) đến `5` (rất cay). Mặc định: `2`. |
| `restrictions` | `array[RestrictionItemIn]` | Không | Mặc định: `[]`. Mỗi phần tử gồm `ingredient_id` (`int > 0`, tồn tại trong bảng `ingredient`, không trùng lặp) và `restriction_type` (`ALLERGY` \| `CANNOT_EAT` \| `DISLIKE`). |

#### Ví dụ gọi bằng `curl`

```bash
curl -X POST "http://localhost:18000/api/v1/eating-profiles" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "profile_name": "Bé Bo",
    "birth_year": 2022,
    "sex": "MALE",
    "activity_level": "LIGHT",
    "spice_level": 0,
    "restrictions": [
      { "ingredient_id": 1, "restriction_type": "ALLERGY" },
      { "ingredient_id": 2, "restriction_type": "DISLIKE" }
    ]
  }'
```

#### Ví dụ phản hồi thành công (`201 Created`)

```json
{
  "success": true,
  "message": "Tạo hồ sơ ăn uống thành công",
  "data": {
    "profile_id": 1,
    "user_id": 3,
    "profile_name": "Bé Bo",
    "birth_year": 2022,
    "age": 4,
    "sex": "MALE",
    "activity_level": "LIGHT",
    "is_child": true,
    "is_elderly": false,
    "spice_level": 0,
    "created_at": "2026-12-06T03:00:00",
    "restrictions": [
      {
        "profile_id": 1,
        "ingredient_id": 1,
        "ingredient_name": "Gạo nếp",
        "restriction_type": "ALLERGY"
      },
      {
        "profile_id": 1,
        "ingredient_id": 2,
        "ingredient_name": "Gạo tẻ máy",
        "restriction_type": "DISLIKE"
      }
    ]
  },
  "meta": null
}
```

---

### 2. Xem danh sách hồ sơ ăn uống (`GET /api/v1/eating-profiles`)

Lấy danh sách toàn bộ hồ sơ ăn uống thuộc người dùng đang đăng nhập, sắp xếp theo `profile_id` tăng dần, kèm sẵn `restrictions`, `ingredient_name` và trường `age` được tính động từ `birth_year` (`null` nếu là hồ sơ cũ chưa bổ sung năm sinh).

#### Ví dụ gọi bằng `curl`

```bash
curl -X GET "http://localhost:18000/api/v1/eating-profiles" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

#### Ví dụ phản hồi thành công (`200 OK`)

```json
{
  "success": true,
  "message": "Lấy danh sách hồ sơ ăn uống thành công",
  "data": [
    {
      "profile_id": 1,
      "user_id": 3,
      "profile_name": "Bé Bo",
      "birth_year": 2022,
      "age": 4,
      "sex": "MALE",
      "activity_level": "LIGHT",
      "is_child": true,
      "is_elderly": false,
      "spice_level": 0,
      "created_at": "2026-12-06T03:00:00",
      "restrictions": [
        {
          "profile_id": 1,
          "ingredient_id": 1,
          "ingredient_name": "Gạo nếp",
          "restriction_type": "ALLERGY"
        }
      ]
    }
  ],
  "meta": null
}
```

---

### 3. Xem chi tiết hồ sơ ăn uống (`GET /api/v1/eating-profiles/{profile_id}`)

Lấy thông tin chi tiết một hồ sơ ăn uống theo `profile_id`. Hệ thống kiểm tra quyền sở hữu trước khi trả về.

#### Ví dụ gọi bằng `curl`

```bash
curl -X GET "http://localhost:18000/api/v1/eating-profiles/1" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

#### Ví dụ phản hồi thành công (`200 OK`)

```json
{
  "success": true,
  "message": "Lấy thông tin hồ sơ ăn uống thành công",
  "data": {
    "profile_id": 1,
    "user_id": 3,
    "profile_name": "Bé Bo",
    "birth_year": 2022,
    "age": 4,
    "sex": "MALE",
    "activity_level": "LIGHT",
    "is_child": true,
    "is_elderly": false,
    "spice_level": 0,
    "created_at": "2026-12-06T03:00:00",
    "restrictions": [
      {
        "profile_id": 1,
        "ingredient_id": 1,
        "ingredient_name": "Gạo nếp",
        "restriction_type": "ALLERGY"
      }
    ]
  },
  "meta": null
}
```

---

### 4. Cập nhật hồ sơ ăn uống (`PUT /api/v1/eating-profiles/{profile_id}`)

Cập nhật từng phần hoặc toàn bộ thông tin hồ sơ ăn uống (`EatingProfileUpdate` — chỉ áp dụng các trường thực sự được truyền lên với `exclude_unset=True`).

> **Lưu ý về gửi `null` khi cập nhật:**
> - Các trường `profile_name`, `birth_year`, `sex`, `activity_level`, `is_child`, `is_elderly`, `spice_level` **không cho phép gửi tường minh giá trị `null`** (trả lỗi `422 Unprocessable Entity`). Nếu muốn giữ nguyên giá trị cũ, hãy bỏ qua trường đó khỏi JSON body.
> - Riêng trường `restrictions`:
>   - **Không truyền `restrictions` (hoặc truyền `null`):** giữ nguyên danh sách nguyên liệu hạn chế cũ trong DB.
>   - **Truyền `restrictions: [...]`:** thay thế toàn bộ danh sách cũ bằng danh sách mới (truyền `[]` để xóa hết hạn chế).
>
> **Lưu ý về đồng bộ tuổi & hồ sơ cũ:**
> - Khi hồ sơ đã có `birth_year` (hoặc vừa được cập nhật `birth_year`), backend tự tính lại `age` và tự đồng bộ `is_child` (`age < 12`), `is_elderly` (`age >= 60`).
> - Với các hồ sơ cũ trong DB đang có `birth_year = null, sex = null`: bạn vẫn có thể cập nhật từng phần các trường khác (VD: `profile_name`, `spice_level`) mà không bắt buộc phải truyền ngay `birth_year`/`sex`, hoặc gửi bổ sung `birth_year` và `sex` để kích hoạt tự đồng bộ cờ tuổi.

#### Ví dụ 1: Chỉ đổi tên hồ sơ và mức độ vận động (giữ nguyên `restrictions`)

```bash
curl -X PUT "http://localhost:18000/api/v1/eating-profiles/1" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "profile_name": "Bé Bo (5 tuổi)",
    "activity_level": "MODERATE",
    "spice_level": 1
  }'
```

#### Ví dụ 2: Bổ sung thông tin dinh dưỡng cho hồ sơ cũ hoặc đồng bộ lại danh sách hạn chế

```bash
curl -X PUT "http://localhost:18000/api/v1/eating-profiles/1" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "birth_year": 1958,
    "sex": "MALE",
    "activity_level": "LIGHT",
    "restrictions": [
      { "ingredient_id": 5, "restriction_type": "CANNOT_EAT" }
    ]
  }'
```

---

### 5. Xóa hồ sơ ăn uống (`DELETE /api/v1/eating-profiles/{profile_id}`)

Xóa một hồ sơ ăn uống thuộc quyền sở hữu của người dùng hiện tại. Các bản ghi trong `profile_ingredient_restriction` sẽ tự động bị xóa theo (`ON DELETE CASCADE`).

#### Ví dụ gọi bằng `curl`

```bash
curl -X DELETE "http://localhost:18000/api/v1/eating-profiles/1" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

#### Ví dụ phản hồi thành công (`200 OK`)

```json
{
  "success": true,
  "message": "Đã xóa hồ sơ ăn uống ID 1",
  "data": null,
  "meta": null
}
```

---

## Bảng Mã Lỗi Thường Gặp (Error Handling)

| HTTP Status | Nguyên nhân | Ví dụ `detail` trả về |
| :---: | :--- | :--- |
| `400 Bad Request` | Trùng `ingredient_id` trong mảng `restrictions`, gửi `ingredient_id` không tồn tại, hoặc cập nhật hồ sơ cũ chưa có `birth_year` khiến đồng thời `is_child=true` và `is_elderly=true`. | `"Các ingredient_id không tồn tại trong hệ thống: [9999]"` |
| `401 Unauthorized` | Thiếu header `Authorization`, token sai định dạng, đã hết hạn hoặc đã đăng xuất (nằm trong Redis blacklist). | `"Token không hợp lệ hoặc đã hết hạn"` |
| `403 Forbidden` | Cố gắng xem, sửa hoặc xóa `profile_id` thuộc về tài khoản người dùng khác. | `"Bạn không có quyền truy cập hồ sơ ăn uống này"` |
| `404 Not Found` | `profile_id` không tồn tại trong Database. | `"Không tìm thấy hồ sơ ăn uống ID 999"` |
| `422 Unprocessable Entity` | Dữ liệu gửi lên vi phạm quy tắc Pydantic: thiếu `birth_year`/`sex` khi tạo, `birth_year` ngoài `[1900, năm hiện tại]`, sai enum `sex` / `activity_level` / `restriction_type`, gửi tường minh `null` cho các trường không cho phép null khi cập nhật, `profile_name` rỗng, `spice_level` ngoài `[0, 5]`... | Chi tiết lỗi validation từng trường do FastAPI tự sinh. |
| `503 Service Unavailable` | Redis tạm thời gián đoạn khi kiểm tra token blacklist. | `"Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau"` |
