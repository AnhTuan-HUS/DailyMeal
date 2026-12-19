# BÁO CÁO THIẾT KẾ & ĐẶC TẢ HỆ THỐNG RESTFUL API — DỰ ÁN DAILYMEAL ("HÔM NAY ĂN GÌ?")

> **Phiên bản tài liệu:** 2.0 (Đồng bộ thực trạng triển khai Backend FastAPI + Frontend React/Vite + PostgreSQL 16 + Redis 7 & Tiêu chuẩn Pentest OWASP Top 10 2025)  
> **Base URL:** `/api/v1`  
> **Định dạng trao đổi dữ liệu:** `application/json` (và `multipart/form-data` cho tải tệp ảnh đại diện)  
> **Cơ chế xác thực & Phiên:** JWT Bearer Token (`HS256`, đính kèm định danh `jti` kiểm soát thu hồi qua Redis Blacklist)

---

## PHẦN I: TỔNG QUAN KIẾN TRÚC & QUY ƯỚC GIAO TIẾP API

### A. Kiến trúc tổng thể & Cổng kết nối
1. **Mô hình triển khai:**
   - **Frontend SPA (`React 19 + Vite`):** Giao tiếp tập trung qua lớp HTTP Client (`frontend/src/services/http.js`), sử dụng Reverse Proxy (`/api/v1/*` qua Nginx ở môi trường Docker Production hoặc Vite Dev Proxy ở môi trường phát triển) chuyển tiếp tới Backend FastAPI cổng `8000` (`18000` ngoài máy chủ host).
   - **Backend (`FastAPI + SQLAlchemy 2.0 Async + Pydantic v2`):** Tổ chức phân tầng rõ ràng: `endpoints` (Controller/Router) $\rightarrow$ `schemas` (DTO & Validation) $\rightarrow$ `services` (Business Logic) $\rightarrow$ `repositories` (Data Access) $\rightarrow$ `PostgreSQL 16` & `Redis 7`.
2. **Các phương thức HTTP chuẩn RESTful:**
   - `GET`: Truy vấn danh sách (có tìm kiếm, lọc, phân trang) hoặc xem chi tiết bản ghi; tuyệt đối không làm thay đổi trạng thái dữ liệu.
   - `POST`: Khởi tạo bản ghi mới hoặc thực thi tác vụ nghiệp vụ phức tạp (Đăng nhập, Đăng xuất, Gửi/Xác thực OTP, Gợi ý món ăn & mâm cơm thông minh, Điều phối timeline bếp).
   - `PUT`: Cập nhật toàn bộ bản ghi hoặc đồng bộ thay thế danh sách thực thể yếu/liên kết con (nguyên liệu công thức, bước chế biến, phân quyền vai trò).
   - `PATCH`: Cập nhật từng phần thuộc tính của bản ghi (sửa `user_name`/`avatar_url`, đổi mật khẩu `/users/me/password`, gán vai trò `/users/{id}/role`, đánh dấu đã mua nguyên liệu).
   - `DELETE`: Xóa bản ghi khỏi hệ thống (có kiểm tra khóa ngoại `ON DELETE RESTRICT` để bảo toàn toàn vẹn dữ liệu).

### B. Cấu trúc dữ liệu phản hồi chuẩn (Standard Response Envelope)
Toàn bộ API thống nhất bọc dữ liệu trong lớp `ResponseEnvelope[T]` (`backend/app/schemas/common.py`) giúp Frontend giải nén và xử lý thông báo nhất quán:

**1. Phản hồi thành công (`200 OK`, `201 Created`):**
```json
{
  "success": true,
  "message": "Thao tác thành công",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total_items": 150,
    "total_pages": 8
  }
}
```
*(Trường `meta` trả về đối tượng `PaginationMeta` đối với các API phân trang, hoặc `null` đối với API đơn bản ghi).*

**2. Phản hồi lỗi chuẩn hóa (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `503`):**
```json
{
  "success": false,
  "message": "Thông báo lỗi tổng quát thân thiện cho người dùng (không lộ Stack Trace / SQL)",
  "error_code": "VALIDATION_ERROR",
  "errors": [
    {
      "field": "new_password",
      "reason": "Mật khẩu phải chứa ít nhất một ký tự đặc biệt."
    }
  ]
}
```

### C. Cơ chế Xác thực (Authentication), Quản lý phiên (Redis) & Phân quyền (RBAC)
1. **Cấu trúc JWT Access Token (`app/core/security.py`):**
   - Header gửi kèm mỗi request cần xác thực: `Authorization: Bearer <access_token>`.
   - Payload bên trong JWT gồm:
     - `sub`: Chuỗi ID người dùng (`str(user_id)`).
     - `email`: Địa chỉ email đăng nhập.
     - `role`: Mã vai trò hiện hành (`GENERAL_USER`, `CONTENT_EDITOR`, `ADMIN`).
     - `jti`: Mã định danh duy nhất của token (`uuid4().hex`) dùng để thu hồi tức thì.
     - `exp`: Thời điểm hết hạn (UTC).
2. **Thu hồi phiên tức thì với Redis Blacklist (`app/services/redis_service.py`):**
   - Khi người dùng **Đăng xuất** (`/auth/logout`), **Đổi mật khẩu** (`/users/me/password`) hoặc **Khôi phục mật khẩu**, mã `jti` của token cũ được lưu vào Redis theo khóa `blacklist:{jti}` với thời gian tự hủy (`TTL`) bằng đúng số giây hiệu lực còn lại của JWT.
   - Mọi API yêu cầu đăng nhập đều đi qua hàm kiểm tra chữ ký JWT + kiểm tra `blacklist:{jti}` trên Redis trước khi truy xuất CSDL.
3. **Ba vai trò chuẩn trong hệ thống (`role`):**
   - `GENERAL_USER` (`role_id = 3`): Thành viên gia đình — quản lý hồ sơ khẩu vị, tủ lạnh, danh sách đi chợ, món yêu thích, lịch sử nấu ăn và sử dụng gợi ý thực đơn.
   - `CONTENT_EDITOR` (`role_id = 2`): Biên tập viên nội dung — kế thừa quyền người dùng và được phép thêm/sửa/xóa danh mục nguyên liệu, dinh dưỡng, loại món, phương pháp chế biến, công thức món ăn.
   - `ADMIN` (`role_id = 1`): Quản trị viên hệ thống — toàn quyền quản lý người dùng, vai trò (`role`) và quyền hạn (`permission`).

### D. Ký hiệu trạng thái triển khai trong báo cáo
- **`[ĐÃ TRIỂN KHAI]`**: Endpoint đã có mã nguồn hoàn chỉnh trong `backend/app/api/v1/endpoints/` và đã kết nối với Frontend.
- **`[ĐANG HOÀN THIỆN]`**: Đã có khung Endpoint/Schema hoặc đã có Service ở Frontend, cần bổ sung nốt kiểm tra phân quyền hoặc xử lý lưu trữ.
- **`[DỰ KIẾN MỞ RỘNG]`**: Đặc tả chuẩn hóa khớp 100% với 20 bảng trong `database/init.sql` và giao diện các trang Frontend (`PlanPage`, `ShoppingPage`, `CookPage`, `FamilyPage`, `SavedPage`, `AdminPage`) để đội ngũ tiếp tục triển khai hoàn thiện sản phẩm.

---

## PHẦN II: ĐẶC TẢ CHI TIẾT CÁC API THEO PHÂN HỆ NGHIỆP VỤ

---

# PHÂN HỆ 0: GIÁM SÁT HỆ THỐNG (SYSTEM & HEALTH CHECK)

### API 0.1: Kiểm tra trạng thái sống của máy chủ (`Liveness & Readiness Probe`) — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `GET /health` *(và `GET /`)*
- **Quyền truy cập:** Công khai (Public — phục vụ Docker Healthcheck & Load Balancer).
- **Dữ liệu trả về (`200 OK`):**
```json
{
  "status": "healthy",
  "service": "DailyMeal API",
  "environment": "development",
  "api_version": "v1"
}
```

---

# PHÂN HỆ 1: QUẢN LÝ NGƯỜI DÙNG, XÁC THỰC, PHÂN QUYỀN & HỒ SƠ GIA ĐÌNH

## 1.1. Xác thực & Quản lý tài khoản cá nhân (`users`, `role`, `Redis`)

### API 1.1.1: Đăng ký tài khoản mới — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `POST /api/v1/auth/register`
- **Quyền truy cập:** Công khai (Public — áp dụng Rate Limit theo IP chống tạo tài khoản rác).
- **Bảng CSDL tác động:** `users`, `role`, `role_permission`, `permission`.
- **Luồng xử lý:**
  1. Chuẩn hóa `email` (`strip().lower()`), kiểm tra định dạng `EmailStr`, `user_name` (2–100 ký tự) và kiểm tra độ mạnh mật khẩu qua `validate_password()` (8–100 ký tự ASCII không dấu `[\x21-\x7E]`, không chứa khoảng trắng, có đủ chữ hoa, chữ thường, chữ số và ký tự đặc biệt).
  2. Kiểm tra trùng `email` trong bảng `users`. Nếu đã tồn tại, trả lỗi `400 Bad Request` / `409 Conflict`.
  3. Lấy `role_id` mặc định của vai trò `'GENERAL_USER'`, băm mật khẩu một chiều (khuyến nghị `bcrypt`/`argon2id` khi đưa lên Production) và lưu bản ghi vào bảng `users`.
  4. Trả về đối tượng `UserBasicOut` (sau đó Frontend tự động gọi nối tiếp `POST /api/v1/auth/login` để nhận JWT).
- **Request Body (`UserRegisterRequest`):**
```json
{
  "user_name": "Nguyễn Văn A",
  "email": "nguyenvana@example.com",
  "password": "Password@123"
}
```
- **Response Body (`201 Created`):**
```json
{
  "success": true,
  "message": "Đăng ký tài khoản thành công",
  "data": {
    "user_id": 101,
    "email": "nguyenvana@example.com",
    "user_name": "Nguyễn Văn A",
    "avatar_url": null,
    "created_at": "2026-12-04T10:30:00Z",
    "role": {
      "role_id": 3,
      "role_name": "GENERAL_USER",
      "description": "Người dùng thông thường ứng dụng DailyMeal"
    },
    "permissions": []
  },
  "meta": null
}
```

---

### API 1.1.2: Đăng nhập hệ thống — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `POST /api/v1/auth/login`
- **Quyền truy cập:** Công khai (Public — giới hạn tối đa 5 lần thử sai / 5 phút trên mỗi IP + Email để chống Brute Force).
- **Luồng xử lý:**
  1. Tra cứu `users` theo `email.strip().lower()`.
  2. Đối chiếu mật khẩu người dùng nhập với `password_hash`. Nếu không tìm thấy email **hoặc** sai mật khẩu đều trả chung mã `401 Unauthorized` với cùng một thông điệp (chống **User Enumeration**).
  3. Truy vấn `role` và danh sách `permission_name` từ `role_permission` $\bowtie$ `permission`.
  4. Sinh `access_token` (kèm `jti` duy nhất) và trả về `TokenResponse`.
- **Request Body (`UserLoginRequest`):**
```json
{
  "email": "nguyenvana@example.com",
  "password": "Password@123"
}
```
- **Response Body (`200 OK`):**
```json
{
  "success": true,
  "message": "Đăng nhập thành công",
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refresh_token": null,
    "token_type": "Bearer",
    "expires_in": 86400,
    "user": {
      "user_id": 101,
      "email": "nguyenvana@example.com",
      "user_name": "Nguyễn Văn A",
      "avatar_url": null,
      "created_at": "2026-12-04T10:30:00Z",
      "role": {
        "role_id": 3,
        "role_name": "GENERAL_USER",
        "description": "Người dùng thông thường ứng dụng DailyMeal"
      },
      "permissions": [
        "view_recipes",
        "view_ingredients",
        "manage_favorites",
        "manage_fridge",
        "manage_shopping_list"
      ]
    }
  },
  "meta": null
}
```

---

### API 1.1.3: Đăng xuất & Thu hồi Token qua Redis Blacklist — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `POST /api/v1/auth/logout`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Authorization: Bearer <access_token>`).
- **Luồng xử lý:**
  1. Giải mã `access_token` từ Header `Authorization`. Nếu token sai chữ ký, hết hạn hoặc đã nằm trong `blacklist:{jti}`, trả `401 Unauthorized`.
  2. Tính `ttl = exp - now` và ghi khóa `blacklist:{jti} = "revoked"` vào Redis với thời gian tự hủy `ttl` giây.
  3. Phía Frontend xóa sạch `dm_access_token`, `dm_refresh_token` và `dm_user_cache`.
- **Response Body (`200 OK`):**
```json
{
  "success": true,
  "message": "Đăng xuất thành công",
  "data": null,
  "meta": null
}
```

---

### API 1.1.4: Làm mới phiên đăng nhập (`Refresh Token Rotation`) — `[DỰ KIẾN MỞ RỘNG]`
- **Endpoint:** `POST /api/v1/auth/refresh`
- **Quyền truy cập:** Yêu cầu `refresh_token` hợp lệ (ưu tiên truyền qua `HttpOnly; Secure; SameSite=Strict` Cookie khi triển khai Production).
- **Mục tiêu bảo mật:** Cho phép hạ thời gian sống của `access_token` xuống ngắn hạn (15–30 phút) và xoay vòng `refresh_token` mỗi lần cấp mới (huỷ ngay `refresh_token` cũ trong Redis để chống đánh cắp phiên).
- **Response Body (`200 OK`):** Trả về `TokenResponse` với cặp `access_token` mới.

---

### API 1.1.5: Xem và Cập nhật hồ sơ cá nhân — `[ĐÃ TRIỂN KHAI]`
- **Các Endpoint & Phương thức:**
  - `GET /api/v1/users/me`: Lấy thông tin chi tiết tài khoản đang đăng nhập (`UserOut` kèm `role`).
  - `PATCH /api/v1/users/me`: Cập nhật `user_name` và/hoặc đường dẫn `avatar_url`.
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token` — chỉ tác động lên chính `user_id` giải mã từ JWT `sub`, chống tuyệt đối lỗi IDOR).
- **Ràng buộc an toàn dữ liệu đầu vào (`UserProfileUpdate`):**
  - Cấu hình `extra = "forbid"` để chống **Mass Assignment** (chặn người dùng tự truyền thêm `role_id` hoặc `password_hash`).
  - `user_name`: Chuỗi sau khi cắt khoảng trắng phải từ `2` đến `100` ký tự.
  - `avatar_url`: Nếu truyền lên bắt buộc có giao thức `http://` hoặc `https://` hợp lệ (chặn hoàn toàn `javascript:` URI gây DOM XSS).
- **Request Body (`PATCH /api/v1/users/me`):**
```json
{
  "user_name": "Nguyễn Văn A",
  "avatar_url": "https://cdn.dailymeal.vn/avatars/u101.webp"
}
```
- **Response Body (`200 OK`):**
```json
{
  "success": true,
  "message": "Cập nhật thông tin tài khoản thành công",
  "data": {
    "user_id": 101,
    "email": "nguyenvana@example.com",
    "user_name": "Nguyễn Văn A",
    "avatar_url": "https://cdn.dailymeal.vn/avatars/u101.webp",
    "created_at": "2026-12-04T10:30:00Z",
    "role_id": 3,
    "role": {
      "role_id": 3,
      "role_name": "GENERAL_USER",
      "description": "Người dùng thông thường ứng dụng DailyMeal"
    }
  },
  "meta": null
}
```

---

### API 1.1.6: Tải tệp ảnh đại diện lên máy chủ — `[ĐANG HOÀN THIỆN]`
- **Endpoint:** `POST /api/v1/users/me/avatar`
- **Phương thức & Định dạng:** `POST` (`multipart/form-data`, trường tệp `file`).
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`) *(Frontend `authApi.uploadAvatar()` đã tích hợp sẵn lời gọi này)*.
- **Quy tắc an toàn xử lý tệp (Chống Unrestricted File Upload & Path Traversal):**
  1. Giới hạn kích thước tệp tối đa `<= 3 MB` (`413 Payload Too Large` nếu vượt ngưỡng).
  2. Chỉ chấp nhận định dạng ảnh tĩnh an toàn: `image/jpeg`, `image/png`, `image/webp` (cấm tuyệt đối `.svg`, `.html`, `.php`, `.py`, `.exe` để ngăn Stored XSS và RCE).
  3. Kiểm tra chữ ký byte đầu tệp (**Magic Bytes**) bằng thư viện xử lý ảnh (`Pillow`), tái mã hóa sang `.webp` để tước bỏ siêu dữ liệu độc hại (EXIF/polyglot).
  4. Lưu tệp bằng tên ngẫu nhiên `UUIDv4` (ví dụ `/static/avatars/7f9c2d4a.webp`), tuyệt đối không dùng tên tệp gốc từ người dùng (`filename`) để chống **Path Traversal** (`../../`).
  5. Cập nhật `users.avatar_url` và trả về đối tượng `UserOut`.

---

### API 1.1.7: Đổi mật khẩu tài khoản hiện tại — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `PATCH /api/v1/users/me/password`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Luồng xử lý (`user_service.change_password`):**
  1. Kiểm tra độ mạnh của `new_password` qua `validate_password()` (8–100 ký tự ASCII không dấu, không khoảng trắng, đủ chữ hoa, chữ thường, số và ký tự đặc biệt).
  2. Xác thực `current_password` khớp với `users.password_hash` hiện tại (sai trả `400 "Mật khẩu không chính xác!"`).
  3. Đảm bảo `new_password` không trùng với mật khẩu cũ (`400 "Mật khẩu mới không được trùng với mật khẩu cũ!"`).
  4. Cập nhật `password_hash` mới vào PostgreSQL, đồng thời **đưa ngay `jti` của token hiện tại vào Redis Blacklist**; phía Frontend lập tức xóa phiên cục bộ và yêu cầu người dùng đăng nhập lại bằng mật khẩu mới.
- **Request Body (`ChangePasswordRequest`):**
```json
{
  "current_password": "Password@123",
  "new_password": "NewSecurePassword@456"
}
```
- **Response Body (`200 OK`):**
```json
{
  "success": true,
  "message": "Đổi mật khẩu thành công",
  "data": null,
  "meta": null
}
```

---

### API 1.1.8: Khôi phục mật khẩu 3 bước qua Email OTP — `[ĐÃ TRIỂN KHAI]`
- **Các Endpoint tuần tự:**
  1. **Bước 1 — Yêu cầu mã OTP:** `POST /api/v1/auth/forgot-password`
  2. **Bước 2 — Xác thực mã OTP 6 số:** `POST /api/v1/auth/verify-otp`
  3. **Bước 3 — Thiết lập mật khẩu mới:** `POST /api/v1/auth/reset-password`
- **Quyền truy cập:** Công khai (Public — kiểm soát chặt bằng Redis TTL & Rate Limit).
- **Luồng xử lý & Kiểm soát bảo mật trên Redis:**
  - **Bước 1 (`forgot-password`):**
    - Kiểm tra khóa `reset_pw:{email}` trong Redis: nếu đang tồn tại thì chặn gửi lặp bằng `429 Too Many Requests` (*"Vui lòng đợi 60 giây trước khi gửi lại mã OTP."*).
    - Sinh mã OTP 6 chữ số ngẫu nhiên mật mã học (`secrets.randbelow(1_000_000)`), lưu `reset_pw:{email}` vào Redis với `TTL = 60s` và gửi email qua `SMTPS` (cổng `465`) trong `BackgroundTasks`.
    - *(Khuyến nghị bảo mật Pentest chống User Enumeration: trên môi trường Production luôn trả cùng thông báo thành công dù email có tồn tại hay không).*
  - **Bước 2 (`verify-otp`):**
    - Đối chiếu `reset_code` với `reset_pw:{email}` trong Redis (giới hạn tối đa 5 lần nhập sai cho mỗi mã OTP; nếu sai quá 5 lần hủy ngay `reset_pw:{email}` để chống Brute Force 6 số).
    - Khi khớp: **xóa ngay** `reset_pw:{email}` (đảm bảo OTP chỉ dùng 1 lần — chống Replay Attack) và tạo cờ xác thực `reset_verified:{email} = "1"` với `TTL = 60s`.
  - **Bước 3 (`reset-password`):**
    - Bắt buộc kiểm tra cờ `reset_verified:{email}` trong Redis (ngăn chặn tấn công bỏ cóc bước xác thực OTP — Business Logic Bypass).
    - Kiểm tra `validate_password(new_password)`, cập nhật `users.password_hash`, xóa cờ `reset_verified:{email}`; nếu người dùng đang có phiên đăng nhập trên trình duyệt thì Frontend tự động gọi `logout()` để vô hiệu hóa token cũ.
- **Request Body của 3 bước:**
```json
{
  "role_name": "CONTENT_EDITOR",
  "description": "Biên tập viên quản lý kho nguyên liệu, chất dinh dưỡng và công thức món ăn"
}
```
- **Ràng buộc dữ liệu (`ROLE`):**
  - `role_name`: `VARCHAR(50)`, `NOT NULL`, `UNIQUE`.
  - `description`: `TEXT`, có thể `NULL`.
- **Dữ liệu trả về (`GET /api/v1/roles` - `200 OK`):**
```json
{
  "success": true,
  "message": "Lấy danh sách vai trò thành công",
  "data": [
    {
      "role_id": 1,
      "role_name": "ADMIN",
      "description": "Quản trị viên toàn quyền hệ thống"
    },
    {
      "role_id": 2,
      "role_name": "CONTENT_EDITOR",
      "description": "Biên tập viên quản lý kho nguyên liệu và công thức món ăn",
      "permissions": {"permission_id": "",}
    },
    {
      "role_id": 3,
      "role_name": "GENERAL_USER",
      "description": "Người dùng gia đình sử dụng tính năng gợi ý và đi chợ"
    }
  ]
}
```

---

### API 1.2.2: Quản lý quyền hạn (`PERMISSION`)
- **Chức năng tương ứng:** *Quản lý quyền hạn – Xác định các quyền mà hệ thống hỗ trợ.*
- **Các Endpoint & Phương thức:**
  - `GET /api/v1/permissions`: Xem toàn bộ danh sách quyền hạn trong hệ thống.
  - `POST /api/v1/permissions`: Thêm một quyền hạn mới vào bảng `PERMISSION`.
  - `PUT /api/v1/permissions/{permission_id}`: Cập nhật thông tin quyền hạn.
  - `DELETE /api/v1/permissions/{permission_id}`: Xóa quyền hạn.
- **Quyền truy cập:** Chỉ dành cho `ADMIN`.
- **Dữ liệu đầu vào (`POST /api/v1/permissions`):**
```json
{
  "permission_name": "MANAGE_RECIPES",
  "description": "Quyền thêm, sửa, xóa công thức món ăn trong hệ thống"
}
```
- **Ràng buộc dữ liệu (`PERMISSION`):**
  - `permission_name`: `VARCHAR(100)`, `NOT NULL`, `UNIQUE`.
  - `description`: `TEXT`, có thể `NULL`.
- **Dữ liệu trả về (`GET /api/v1/permissions` - `200 OK`):**
```json
{
  "success": true,
  "message": "Lấy danh sách quyền hạn thành công",
  "data": [
    {
      "permission_id": 1,
      "permission_name": "MANAGE_USERS",
      "description": "Quản lý tài khoản và gán vai trò người dùng"
    },
    {
      "permission_id": 2,
      "permission_name": "MANAGE_INGREDIENTS",
      "description": "Quản lý danh mục nguyên liệu và dinh dưỡng"
    },
    {
      "permission_id": 3,
      "permission_name": "MANAGE_RECIPES",
      "description": "Quản lý kho công thức món ăn"
    }
  ]
}
```

---

## 1.2. Quản trị Người dùng, Vai trò và Phân quyền RBAC (`users`, `role`, `permission`, `role_permission`)

### API 1.2.1: Xem danh sách tài khoản người dùng (Admin) — `[DỰ KIẾN MỞ RỘNG]`
- **Endpoint:** `GET /api/v1/users`
- **Quyền truy cập:** Chỉ dành cho `ADMIN` (`manage_users`) — kết nối trực tiếp với `AdminPage.jsx` (`authApi.listUsers()`).
- **Tham số truy vấn:** `q` *(tìm theo tên/email)*, `role_id` *(lọc vai trò)*, `page` *(mặc định 1)*, `limit` *(1–100, mặc định 20)*.
- **Bảo mật dữ liệu trả về:** Chỉ trả về `UserOut` (`user_id`, `email`, `user_name`, `avatar_url`, `created_at`, `role`), tuyệt đối không lộ `password_hash`.

---

### API 1.2.2: Gán hoặc thay đổi vai trò tài khoản — `[ĐANG HOÀN THIỆN]`
- **Endpoint:** `PATCH /api/v1/users/{user_id}/role`
- **Quyền truy cập:** Chỉ dành cho `ADMIN` (`manage_users`).
- **Quy tắc bảo vệ nghiệp vụ:**
  - Chặn `ADMIN` tự hạ quyền chính mình (`current_user.user_id == user_id`) hoặc làm hệ thống mất quản trị viên cuối cùng.
  - Ghi nhật ký kiểm toán (**Audit Log**) lưu lại `admin_id`, `target_user_id`, `old_role_id`, `new_role_id` và dấu thời gian.
- **Request Body (`UserRoleUpdate`):**
```json
{
  "role_id": 2
}
```

---

### API 1.2.3: Quản lý vai trò (`role`) & Quyền hạn (`permission`, `role_permission`) — `[DỰ KIẾN MỞ RỘNG]`
- **Các Endpoint & Phương thức (Chỉ dành cho `ADMIN`):**
  - `GET /api/v1/roles`: Lấy danh sách vai trò kèm mảng `permissions` hiện có của từng vai trò (kết nối `authApi.listRoles()`).
  - `POST /api/v1/roles`, `PUT /api/v1/roles/{role_id}`, `DELETE /api/v1/roles/{role_id}`: Thêm, sửa, xóa vai trò (không cho phép xóa 3 vai trò cốt lõi `ADMIN`, `CONTENT_EDITOR`, `GENERAL_USER` hoặc vai trò đang có người dùng).
  - `GET /api/v1/permissions`, `POST /api/v1/permissions`, `PUT /api/v1/permissions/{permission_id}`, `DELETE /api/v1/permissions/{permission_id}`: Quản lý danh mục mã quyền hạn.
  - `GET /api/v1/roles/{role_id}/permissions` & `PUT /api/v1/roles/{role_id}/permissions`: Xem và gán đồng loạt danh sách quyền cho vai trò trong một Transaction (bắt buộc giữ các quyền quản trị cốt lõi của `ADMIN` để chống tự khóa hệ thống).

---

## 1.3. Quản lý Hồ sơ ăn uống gia đình (`eating_profile` & `profile_ingredient_restriction`) — `[DỰ KIẾN MỞ RỘNG]`

**Mục tiêu nghiệp vụ:** Đồng bộ dữ liệu trang **Gia đình (`FamilyPage.jsx`)** xuống PostgreSQL, quản lý từng thành viên (Trẻ nhỏ `is_child`, Người cao tuổi `is_elderly`, Độ ăn cay `spice_level` từ `0..5`) và danh sách nguyên liệu cần tránh (`ALLERGY`, `CANNOT_EAT`, `DISLIKE`) để bộ máy gợi ý lọc món an toàn.

### API 1.3.1: Tạo hồ sơ ăn uống thành viên mới
- **Endpoint:** `POST /api/v1/eating-profiles`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token` — tự động gắn `user_id` từ JWT, không nhận `user_id` từ Request Body).
- **Ràng buộc CSDL (`database/init.sql`):**
  - `profile_name`: `VARCHAR(100)`, bắt buộc (`2–100` ký tự).
  - `is_child`: `BOOLEAN`, mặc định `false`.
  - `is_elderly`: `BOOLEAN`, mặc định `false`.
  - `spice_level`: `INTEGER`, mặc định `2`, ràng buộc `CHECK (0 <= spice_level <= 5)`.
  - `restrictions`: Mảng `{ ingredient_id, restriction_type }` với `restriction_type IN ('ALLERGY', 'CANNOT_EAT', 'DISLIKE')`.
- **Request Body:**
```json
{
  "profile_name": "Bé Bắp (6 tuổi)",
  "is_child": true,
  "is_elderly": false,
  "spice_level": 0,
  "restrictions": [
    { "ingredient_id": 12, "restriction_type": "ALLERGY" },
    { "ingredient_id": 25, "restriction_type": "DISLIKE" }
  ]
}
```
- **Response Body (`201 Created`):**
```json
{
  "success": true,
  "message": "Tạo hồ sơ ăn uống thành công",
  "data": {
    "profile_id": 501,
    "profile_name": "Bé Bắp (6 tuổi)",
    "is_child": true,
    "is_elderly": false,
    "spice_level": 0,
    "created_at": "2026-12-04T11:00:00Z",
    "restrictions": [
      {
        "ingredient_id": 12,
        "ingredient_name": "Tôm sú",
        "restriction_type": "ALLERGY"
      },
      {
        "ingredient_id": 25,
        "ingredient_name": "Khổ qua (Mướp đắng)",
        "restriction_type": "DISLIKE"
      }
    ]
  },
  "meta": null
}
```

### API 1.3.2 – 1.3.5: Xem danh sách, Chi tiết, Cập nhật và Xóa hồ sơ ăn uống
- `GET /api/v1/eating-profiles`: Lấy toàn bộ hồ sơ ăn uống thuộc `current_user.user_id`.
- `GET /api/v1/eating-profiles/{profile_id}`: Xem chi tiết một hồ sơ (kiểm tra chặt `profile.user_id == current_user.user_id`, nếu lệch trả `403 Forbidden` / `404 Not Found` để chống **IDOR / BOLA**).
- `PUT /api/v1/eating-profiles/{profile_id}`: Cập nhật thông tin thành viên (`profile_name`, `is_child`, `is_elderly`, `spice_level`) và thay thế danh sách `restrictions` trong một Transaction.
- `DELETE /api/v1/eating-profiles/{profile_id}`: Xóa hồ sơ thành viên của người dùng hiện tại (`ON DELETE CASCADE` tự dọn `profile_ingredient_restriction`).

---

# PHÂN HỆ 2: KHO NGUYÊN LIỆU, CÔNG THỨC MÓN ĂN & BỘ SƯU TẬP YÊU THÍCH

## 2.1. Quản lý Danh mục Nguyên liệu & Dinh dưỡng (`ingredient`, `nutrient`, `ingredient_nutrient`)

### API 2.1.1: Thêm nguyên liệu mới vào danh mục chuẩn — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `POST /api/v1/ingredients`
- **Quyền truy cập:** Bắt buộc xác thực vai trò `ADMIN` hoặc `CONTENT_EDITOR` *(cần gắn middleware phân quyền chống BFLA)*.
- **Ràng buộc dữ liệu thực tế (`IngredientCreate` trong `app/schemas/ingredient.py`):**
  - `code`: `VARCHAR(20)`, duy nhất (`UNIQUE`), bắt buộc (`VD: "THIT_BA_CHI"`).
  - `ingredient_name`: `VARCHAR(150)`, bắt buộc.
  - `food_group`: `VARCHAR(100)`, bắt buộc (`VD: "Thịt", "Rau củ", "Thủy hải sản"`).
  - `market_stall`: `VARCHAR(100)`, mặc định `"Quầy gia vị & đồ khô"` (phục vụ gom quầy tự động ở trang `ShoppingPage.jsx`).
  - `waste_rate_percent`: `DECIMAL(5,2)`, mặc định `0.0`, ràng buộc `0.0 <= waste_rate_percent <= 100.0`.
  - `description`, `image_url`: `TEXT` tùy chọn (`image_url` kiểm tra giao thức `http/https`).
  - `nutrients`: Danh sách `{ nutrient_id, nutrient_amount }` (hàm lượng trên 100g nguyên liệu ăn được, `>= 0`).
- **Request Body:**
```json
{
  "code": "THIT_BA_CHI",
  "ingredient_name": "Thịt ba chỉ heo",
  "food_group": "Thịt & sản phẩm chế biến",
  "market_stall": "Quầy thịt & hải sản",
  "waste_rate_percent": 2.0,
  "description": "Thịt vùng bụng heo xen kẽ nạc và mỡ, thích hợp kho tàu hoặc rang cháy cạnh.",
  "image_url": "https://cdn.dailymeal.vn/ingredients/thit-ba-chi.jpg",
  "nutrients": [
    { "nutrient_id": 1, "nutrient_amount": 16.5 },
    { "nutrient_id": 2, "nutrient_amount": 21.5 }
  ]
}
```
- **Response Body (`201 Created`):**
```json
{
  "success": true,
  "message": "Thêm nguyên liệu thành công",
  "data": {
    "ingredient_id": 10,
    "code": "THIT_BA_CHI",
    "ingredient_name": "Thịt ba chỉ heo",
    "food_group": "Thịt & sản phẩm chế biến",
    "market_stall": "Quầy thịt & hải sản",
    "waste_rate_percent": 2.0,
    "description": "Thịt vùng bụng heo xen kẽ nạc và mỡ, thích hợp kho tàu hoặc rang cháy cạnh.",
    "image_url": "https://cdn.dailymeal.vn/ingredients/thit-ba-chi.jpg",
    "nutrients": [
      { "nutrient_id": 1, "nutrient_name": "Protein", "unit": "g", "nutrient_amount": 16.5 },
      { "nutrient_id": 2, "nutrient_name": "Lipid", "unit": "g", "nutrient_amount": 21.5 }
    ]
  },
  "meta": null
}
```

---

### API 2.1.2: Xem danh sách nguyên liệu (Tìm kiếm, Lọc nhóm & Phân trang) — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `GET /api/v1/ingredients`
- **Quyền truy cập:** Công khai / Tất cả người dùng (phục vụ thanh tìm kiếm Autocomplete tại `ShoppingPage.jsx` và trang quản trị `AdminPage.jsx`).
- **Tham số truy vấn thực tế (`endpoints/ingredients.py`):**
  - `q` *(string, optional, max 100 ký tự)*: Tìm kiếm theo `ingredient_name` hoặc `code`.
  - `food_group` *(string, optional)*: Lọc chính xác theo nhóm thực phẩm.
  - `page` *(int, default = 1, `>= 1`)* & `limit` *(int, default = 20, `1 <= limit <= 100` — chống cạn kiệt tài nguyên)*.
- **Response Body (`200 OK`):** Trả về mảng `List[IngredientOut]` trong `data` kèm `meta` (`page`, `limit`, `total_items`, `total_pages`).

---

### API 2.1.3 – 2.1.5: Chi tiết, Cập nhật & Xóa nguyên liệu — `[ĐÃ TRIỂN KHAI]`
- `GET /api/v1/ingredients/{ingredient_id}` *(Public)*: Xem thông tin nguyên liệu và đầy đủ bảng thành phần dinh dưỡng.
- `PUT /api/v1/ingredients/{ingredient_id}` *(`ADMIN`, `CONTENT_EDITOR`)*: Cập nhật thông tin nguyên liệu và đồng bộ lại danh sách `nutrients` (nếu truyền lên).
- `DELETE /api/v1/ingredients/{ingredient_id}` *(`ADMIN`, `CONTENT_EDITOR`)*: Xóa nguyên liệu khỏi hệ thống; trả về `409 Conflict` nếu nguyên liệu đang được tham chiếu bởi công thức món ăn (`recipe_ingredient` có khóa ngoại `ON DELETE RESTRICT`).

### API 2.1.6: Danh mục Chất dinh dưỡng (`nutrient`) — `[DỰ KIẾN MỞ RỘNG]`
- `GET /api/v1/nutrients` *(Public)*: Lấy danh sách các chất dinh dưỡng chuẩn (`nutrient_id`, `nutrient_name`, `unit`, `description`) để hiển thị dropdown khi Biên tập viên tạo/sửa nguyên liệu.
- `POST /api/v1/nutrients` *(`ADMIN`, `CONTENT_EDITOR`)*: Bổ sung chỉ tiêu dinh dưỡng mới.

---

## 2.2. Quản lý Danh mục Loại món, Phương pháp chế biến & Công thức món ăn (`dish_type`, `cooking_method`, `recipe`, `recipe_ingredient`, `recipe_step`)

### API 2.2.1: Lấy danh mục Loại món ăn (`dish_type`) — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `GET /api/v1/dish-types` *(kết nối trực tiếp với `dishTypesApi.list()` trên `RecipesPage.jsx`)*
- **Quyền truy cập:** Công khai (Public).
- **Response Body (`200 OK`):**
```json
{
  "success": true,
  "message": "Lấy danh mục loại món ăn thành công",
  "data": [
    { "dish_type_id": 1, "dish_type_name": "main" },
    { "dish_type_id": 2, "dish_type_name": "soup" },
    { "dish_type_id": 3, "dish_type_name": "side" },
    { "dish_type_id": 4, "dish_type_name": "staple" },
    { "dish_type_id": 5, "dish_type_name": "appetizer_condiment" },
    { "dish_type_id": 6, "dish_type_name": "dessert" }
  ],
  "meta": null
}
```
*(Frontend tự động ánh xạ sang nhãn tiếng Việt: Món mặn chính, Món canh, Món ăn kèm / Xào, Món tinh bột, Khai vị & Nước chấm, Tráng miệng).*

---

### API 2.2.2: Lấy danh mục Phương pháp chế biến (`cooking_method`) — `[DỰ KIẾN MỞ RỘNG]`
- **Endpoint:** `GET /api/v1/cooking-methods`
- **Quyền truy cập:** Công khai (Public).
- **Mục đích:** Cung cấp danh sách các phương pháp chế biến (`braised` - Kho, `boiled_soup` - Luộc/Nấu canh, `stir_fried` - Xào, `pan_fried` - Chiên/Áp chảo, `steamed` - Hấp...) phục vụ bộ lọc món ăn, biểu mẫu tạo công thức (`cooking_method_id`) và luật cân bằng mâm cơm Việt (tránh 2 món cùng phương pháp chiên rán nhiều dầu mỡ).

---

### API 2.2.3: Thêm công thức món ăn mới (Kèm nguyên liệu & Từng bước nấu `recipe_step`) — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `POST /api/v1/recipes`
- **Quyền truy cập:** Bắt buộc xác thực vai trò `ADMIN` hoặc `CONTENT_EDITOR`.
- **Luồng kiểm tra toàn vẹn (`recipe_service.create_recipe`):**
  1. Kiểm tra sự tồn tại của khóa ngoại `dish_type_id` và `cooking_method_id`.
  2. Kiểm tra mảng `ingredients`: không trùng lặp `ingredient_id`, toàn bộ `ingredient_id` phải tồn tại trong CSDL và `quantity > 0`.
  3. Kiểm tra mảng `steps`: không trùng lặp thứ tự `step_number` (`> 0`).
  4. Thực thi trong một Transaction tạo bản ghi `recipe`, `recipe_ingredient` và `recipe_step`.
- **Request Body (`RecipeCreate` trong `app/schemas/recipe.py`):**
```json
{
  "recipe_name": "Thịt ba chỉ kho trứng",
  "description": "Món mặn truyền thống đậm đà, thịt mềm thấm vị ăn kèm cơm nóng.",
  "instructions": "Sơ chế thịt thái miếng vuông, ướp gia vị 15 phút rồi kho nhỏ lửa cùng nước dừa và trứng luộc.",
  "cooking_time": 35,
  "servings": 4,
  "image_url": "https://cdn.dailymeal.vn/recipes/thit-kho-trung.jpg",
  "source_url": null,
  "dish_type_id": 1,
  "cooking_method_id": 1,
  "ingredients": [
    { "ingredient_id": 10, "quantity": 400.0, "unit": "g" },
    { "ingredient_id": 11, "quantity": 4.0, "unit": "quả" }
  ],
  "steps": [
    {
      "step_number": 1,
      "instruction_text": "Thái thịt ba chỉ thành miếng vuông 3cm, ướp nước mắm, hành tím băm trong 15 phút.",
      "image_url": null
    },
    {
      "step_number": 2,
      "instruction_text": "Thắng nước màu cánh gián, đảo săn thịt rồi đổ nước dừa tươi và trứng luộc vào kho nhỏ lửa 25 phút.",
      "image_url": null
    }
  ]
}
```
- **Response Body (`201 Created`):** Trả về đối tượng `RecipeOut` đầy đủ gồm `dish_type`, `cooking_method`, `ingredients` (kèm `ingredient_name`) và `steps` sắp xếp tăng dần theo `step_number`.

---

### API 2.2.4: Tra cứu, Lọc & Phân trang danh sách công thức món ăn — `[ĐÃ TRIỂN KHAI]`
- **Endpoint:** `GET /api/v1/recipes`
- **Quyền truy cập:** Công khai (Public).
- **Tham số truy vấn thực tế (`endpoints/recipes.py`):**
  - `q` *(string, optional)*: Tìm kiếm theo tên món ăn (`recipe_name`).
  - `dish_type_id` *(int, optional, `> 0`)*: Lọc theo loại món ăn.
  - `cooking_method_id` *(int, optional, `> 0`)*: Lọc theo phương pháp chế biến.
  - `max_cook_time` *(int, optional, `>= 0`)*: Thời gian nấu tối đa (phút).
  - `page` *(int, default = 1)* & `limit` *(int, default = 20, `1 <= limit <= 100`)*.
- **Response Body (`200 OK`):** Trả về `data: List[RecipeOut]` và `meta: PaginationMeta`.

---

### API 2.2.5 – 2.2.7: Xem chi tiết, Cập nhật & Xóa công thức món ăn — `[ĐÃ TRIỂN KHAI]`
- `GET /api/v1/recipes/{recipe_id}` *(Public)*: Lấy chi tiết công thức, định lượng nguyên liệu và danh sách từng bước nấu phục vụ chế độ **Vào bếp (`CookPage.jsx`)**.
- `PUT /api/v1/recipes/{recipe_id}` *(`ADMIN`, `CONTENT_EDITOR`)*: Cập nhật thông tin công thức và thay thế đồng bộ `ingredients` / `steps` trong một Transaction.
- `DELETE /api/v1/recipes/{recipe_id}` *(`ADMIN`, `CONTENT_EDITOR`)*: Xóa công thức món ăn khỏi hệ thống.

---

## 2.3. Quản lý Bộ sưu tập Món ăn yêu thích (`favorite_recipe`) — `[DỰ KIẾN MỞ RỘNG]`

**Mục tiêu nghiệp vụ:** Đồng bộ tính năng thả tim lưu món trên `RecipeCard.jsx` và trang **Món đã lưu (`SavedPage.jsx`)** vào bảng `favorite_recipe(user_id, recipe_id, created_at)` trong PostgreSQL thay vì chỉ lưu tạm trên trình duyệt.

### API 2.3.1: Xem danh sách món ăn đã lưu của người dùng
- **Endpoint:** `GET /api/v1/favorites`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Tham số truy vấn:** `dish_type_id` *(optional)*, `max_cook_time` *(optional)*, `page`, `limit`.
- **Mô tả:** Truy vấn `favorite_recipe` theo `current_user.user_id` sắp xếp giảm dần theo `created_at` (tận dụng chỉ mục `idx_favorite_recipe_user`), kết hợp `recipe` và `dish_type`.

### API 2.3.2 & 2.3.3: Lưu món yêu thích & Bỏ lưu món yêu thích
- `POST /api/v1/favorites/{recipe_id}` *(Authenticated)*: Thêm cặp `(current_user.user_id, recipe_id)` vào bảng `favorite_recipe` (xử lý Idempotent: nếu đã lưu trước đó vẫn trả `200 OK` thay vì lỗi trùng khóa).
- `DELETE /api/v1/favorites/{recipe_id}` *(Authenticated)*: Gỡ bản ghi `(current_user.user_id, recipe_id)` khỏi bảng `favorite_recipe`.

---

# PHÂN HỆ 3: GỢI Ý MÓN ĂN, MÂM CƠM THÔNG MINH, ĐIỀU PHỐI BẾP & LỊCH SỬ BỮA ĂN

## 3.1. Gợi ý Món ăn lẻ & Gợi ý từ nguyên liệu sẵn có (`recommendations/dishes`) — `[DỰ KIẾN MỞ RỘNG]`

### API 3.1.1: Đề xuất món ăn theo hồ sơ gia đình & nguyên liệu tủ lạnh
- **Endpoint:** `POST /api/v1/recommendations/dishes`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Mục đích:** Phục vụ đồng thời gợi ý món lẻ và tính năng *"Gợi ý tất cả món ăn có thể nấu từ danh sách nguyên liệu tự chọn / giải cứu tủ lạnh"* trên `ShoppingPage.jsx`.
- **Thuật toán xử lý:**
  1. **Hard Filter an toàn sức khỏe:** Loại bỏ tuyệt đối mọi `recipe` chứa nguyên liệu thuộc nhóm `ALLERGY` hoặc `CANNOT_EAT` của các `profile_ids` thuộc tài khoản hiện tại (bắt buộc kiểm tra `profile_ids` đều thuộc quyền sở hữu của `current_user.user_id` để chống **IDOR**).
  2. **Lọc tiêu chí bữa ăn:** Lọc theo `dish_type_id`, `max_cook_time`, loại trừ các món vừa nấu trong 7 ngày gần nhất từ bảng `meal_history` và các món trong `exclude_recipe_ids` (khi bấm *"Gợi ý lại"*).
  3. **Chấm điểm khớp nguyên liệu (`match_percentage`):** Đối chiếu với `available_ingredient` của người dùng (ưu tiên điểm cao hơn cho các nguyên liệu có `expiry_date` sắp hết hạn trong 24–72h) hoặc mảng `custom_ingredient_ids` người dùng chọn.
- **Request Body:**
```json
{
  "profile_ids": [500, 501],
  "use_available_ingredients": true,
  "custom_ingredient_ids": [],
  "dish_type_id": 1,
  "max_cook_time": 45,
  "avoid_recent_days": 7,
  "exclude_recipe_ids": [180, 185],
  "limit": 6
}
```
- **Response Body (`200 OK`):** Trả về danh sách `recommended_dishes` kèm `match_percentage`, `available_ingredients` (đã có ở nhà) và `missing_ingredients` (cần mua thêm kèm `market_stall`).

---

### API 3.1.2: Chốt món ăn & Đẩy nguyên liệu thiếu sang Giỏ đi chợ
- **Endpoint:** `POST /api/v1/recommendations/dishes/select`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Mô tả:** Nhân định lượng `recipe_ingredient.quantity` theo số khẩu phần `servings`, trừ đi lượng sẵn có trong `available_ingredient` và tự động thêm phần còn thiếu vào `shopping_list_item`.

---

## 3.2. Gợi ý Mâm cơm Việt cân bằng, Thực đơn 7 ngày & Điều phối 2 bếp — `[DỰ KIẾN MỞ RỘNG]`

### API 3.2.1: Gợi ý Mâm cơm hoàn chỉnh (Mặn + Canh + Rau/Xào) & Đổi món trong mâm
- **Endpoint:** `POST /api/v1/recommendations/meal-sets`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Thuật toán cân bằng bữa cơm Việt:**
  1. Lọc bỏ món vi phạm dị ứng (`ALLERGY`, `CANNOT_EAT`) của các thành viên gia đình và điều chỉnh gợi ý theo `is_child`, `is_elderly`, `spice_level`.
  2. Tổ hợp cấu trúc mâm cơm chuẩn (`main` + `soup` + `side`), đảm bảo đa dạng phương pháp chế biến (`cooking_method` không trùng lặp 2 món chiên/kho mặn trong cùng 1 mâm) và tổng thời gian phù hợp `max_total_cook_time`.
  3. Hỗ trợ giữ cố định món đã ưng (`locked_recipe_ids`), đổi món lẻ hoặc đổi toàn mâm theo tâm trạng (`mood`: `"quick"`, `"refreshing"`, `"spicy_sour"`, `"traditional"`).
  4. Cộng gộp nguyên liệu toàn mâm cơm, trừ đi `available_ingredient` để xuất danh sách tổng hợp nguyên liệu cần mua theo từng quầy chợ (`market_stall`).
- **Request Body:**
```json
{
  "profile_ids": [500, 501],
  "servings": 4,
  "use_available_ingredients": true,
  "required_dish_type_ids": [1, 2, 3],
  "mood": "refreshing",
  "max_total_cook_time": 45,
  "locked_recipe_ids": [],
  "exclude_recipe_ids": [],
  "options_count": 3
}
```

---

### API 3.2.2: Sinh Thực đơn tự động theo tuần (7 ngày × 3 bữa — `PlanPage.jsx`)
- **Endpoint:** `POST /api/v1/recommendations/weekly-plan`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Mô tả:** Tự động sinh kế hoạch thực đơn cho `days` ngày (`1..7`), tránh lặp lại món ăn giữa các ngày trong tuần và lịch sử `meal_history`, đồng thời trả về bảng tổng hợp nguyên liệu cần mua theo từng ngày và cả tuần để người dùng chuyển sang **Đi chợ** chỉ với 1 chạm.

---

### API 3.2.3: Điều phối Timeline nấu song song nhiều bếp (`CookPage.jsx`)
- **Endpoint:** `POST /api/v1/recommendations/cooking-timeline`
- **Quyền truy cập:** Công khai hoặc Yêu cầu đăng nhập.
- **Mô tả:** Nhận vào danh sách `recipe_ids` của mâm cơm và số lượng bếp (`stoves_count`, mặc định `2`), sắp xếp các bước sơ chế và bước nấu (`recipe_step`) thành biểu đồ thời gian song song (Sơ chế chung $\rightarrow$ Bếp 1 $\rightarrow$ Bếp 2 $\rightarrow$ Nồi cơm) cùng gợi ý chia nhánh nêm gia vị nhạt trước cho trẻ nhỏ/người cao tuổi nếu gia đình có `is_child = true` hoặc `is_elderly = true`.

---

## 3.3. Quản lý Lịch sử bữa ăn gia đình (`meal_history` & `meal_history_recipe`) — `[DỰ KIẾN MỞ RỘNG]`

**Mục tiêu nghiệp vụ:** Phục vụ tab **Lịch sử 7 ngày (`HistoryTab.jsx`)** và lưu vết các mâm cơm đã nấu vào 2 bảng `meal_history` & `meal_history_recipe` trong `database/init.sql` để bộ máy gợi ý tránh lặp món nhàm chán trong 7–14 ngày.

### API 3.3.1: Ghi nhận mâm cơm đã nấu (Hoàn tất chế độ Vào bếp)
- **Endpoint:** `POST /api/v1/meal-histories`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Mô tả:**
  1. Tạo bản ghi trong `meal_history(meal_name, cooked_at, user_id)` và chèn danh sách `recipe_ids` vào `meal_history_recipe(history_id, recipe_id)`.
  2. Nếu `deduct_available_ingredients = true`, tự động trừ tương ứng lượng nguyên liệu đã dùng trong bảng `available_ingredient` của gia đình (nếu về `0` thì tự động dọn khỏi tủ lạnh).
- **Request Body:**
```json
{
  "meal_name": "Bữa tối gia đình Thứ Sáu",
  "recipe_ids": [201, 202, 205],
  "cooked_at": "2026-12-04T19:00:00Z",
  "deduct_available_ingredients": true
}
```

### API 3.3.2 & 3.3.3: Xem lịch sử bữa ăn & Xóa bản ghi lịch sử
- `GET /api/v1/meal-histories?days=14`: Lấy danh sách lịch sử bữa ăn của `current_user.user_id` theo thứ tự `cooked_at DESC` (tận dụng chỉ mục `idx_meal_history_user_date`).
- `DELETE /api/v1/meal-histories/{history_id}`: Xóa một bản ghi lịch sử (kiểm tra quyền sở hữu `history.user_id == current_user.user_id`).

---

# PHÂN HỆ 4: QUẢN LÝ TỦ LẠNH GIA ĐÌNH & DANH SÁCH ĐI CHỢ THÔNG MINH

## 4.1. Quản lý Thực phẩm sẵn có & Giải cứu tủ lạnh (`available_ingredient`) — `[DỰ KIẾN MỞ RỘNG]`

**Bảng CSDL tác động:** `available_ingredient` — Khóa chính ghép `(user_id, ingredient_id)`, các cột: `quantity DECIMAL(10,2) >= 0`, `unit VARCHAR(30)`, `expiry_date TIMESTAMP`, `created_at TIMESTAMP` (đánh chỉ mục `idx_available_expiry`).

### API 4.1.1: Thêm hoặc cộng dồn thực phẩm vào tủ lạnh
- **Endpoint:** `POST /api/v1/available-ingredients`
- **Quyền truy cập:** Yêu cầu đăng nhập (`Bearer Token`).
- **Request Body:**
```json
{
  "ingredient_id": 10,
  "quantity": 500.0,
  "unit": "g",
  "expiry_date": "2026-12-06T23:59:59Z"
}
```
- **Mô tả:** Nếu cặp `(current_user.user_id, ingredient_id)` chưa có thì thêm mới; nếu đã có cùng `unit` thì cộng dồn `quantity` và cập nhật `expiry_date` gần nhất.

### API 4.1.2: Xem danh sách thực phẩm trong tủ lạnh & Cảnh báo sắp hết hạn
- **Các Endpoint:**
  - `GET /api/v1/available-ingredients`: Xem toàn bộ thực phẩm đang có của `current_user.user_id`, kèm cờ `is_expiring_soon` nếu `expiry_date` còn dưới `48` giờ.
  - `GET /api/v1/available-ingredients/expiring?within_hours=48`: Trả về danh sách thực phẩm sắp hết hạn kèm gợi ý nhanh các món ăn sử dụng chúng (*"Giải cứu tủ lạnh"* trên `ShoppingPage.jsx` & chuông `NotificationMenu.jsx`).

### API 4.1.3 – 4.1.5: Chi tiết, Cập nhật định lượng/hạn dùng & Xóa thực phẩm sẵn có
- `GET /api/v1/available-ingredients/{ingredient_id}` *(Authenticated)*
- `PUT /api/v1/available-ingredients/{ingredient_id}` *(Authenticated)*: Cập nhật `quantity`, `unit`, `expiry_date`.
- `DELETE /api/v1/available-ingredients/{ingredient_id}` *(Authenticated)*: Xóa thực phẩm khỏi tủ lạnh khi đã dùng hết hoặc hỏng.

---

## 4.2. Quản lý Danh sách Đi chợ gom quầy (`shopping_list` & `shopping_list_item`) — `[DỰ KIẾN MỞ RỘNG]`

**Bảng CSDL tác động:** `shopping_list(shopping_list_id, list_name, created_at, user_id)` và `shopping_list_item(shopping_list_id, ingredient_id, quantity, unit, is_purchased)`.

### API 4.2.1: Tạo danh sách đi chợ mới & Thêm mặt hàng cần mua
- `POST /api/v1/shopping-lists`: Tạo đợt đi chợ mới (ví dụ từ nút *"Liệt kê nguyên liệu cho bữa ăn hôm nay ở phần Đi chợ"* trên `HomePage.jsx` / `PlanPage.jsx`), cho phép truyền sẵn mảng `items` và tự động cộng gộp nếu trùng `ingredient_id`.
- `POST /api/v1/shopping-lists/{shopping_list_id}/items`: Bổ sung thủ công 1 nguyên liệu vào giỏ đi chợ (kiểm tra quyền sở hữu `shopping_list.user_id == current_user.user_id`).

### API 4.2.2: Xem danh sách đi chợ gom nhóm theo Quầy hàng (`market_stall`)
- `GET /api/v1/shopping-lists`: Xem danh sách các đợt đi chợ của người dùng hiện tại.
- `GET /api/v1/shopping-lists/{shopping_list_id}`: Trả về chi tiết danh sách đi chợ kèm thông tin `market_stall` từ bảng `ingredient` (*Quầy thịt & hải sản*, *Quầy rau củ tươi*, *Quầy trứng & đậu*, *Quầy gia vị & đồ khô*) để Frontend nhóm quầy trực quan và xuất nội dung gửi qua Zalo.

### API 4.2.3: Cập nhật định lượng mặt hàng cần mua
- `PUT /api/v1/shopping-lists/{shopping_list_id}/items/{ingredient_id}` *(Owner)*: Chỉnh sửa `quantity` (`> 0`) và `unit`.

### API 4.2.4: Đánh dấu đã mua (`is_purchased`) & Đồng bộ thẳng vào Tủ lạnh
- **Endpoint:** `PATCH /api/v1/shopping-lists/{shopping_list_id}/items/{ingredient_id}/purchase`
- **Quyền truy cập:** Yêu cầu đăng nhập (Chủ sở hữu danh sách).
- **Mô tả:** Cập nhật `is_purchased = true/false`; nếu truyền kèm `sync_to_available_ingredients = true` khi đánh dấu đã mua, Backend tự động cộng lượng thực phẩm đó vào bảng `available_ingredient` trong cùng một Transaction.

### API 4.2.5: Xóa mặt hàng đã mua, Xóa lẻ mặt hàng hoặc Xóa cả danh sách đi chợ
- `DELETE /api/v1/shopping-lists/{shopping_list_id}/items/purchased` *(Owner)*: Xóa gọn toàn bộ các mục có `is_purchased = true` (kết nối nút *"Xóa món đã mua"* `clearChecked` trên `ShoppingPage.jsx`).
- `DELETE /api/v1/shopping-lists/{shopping_list_id}/items/{ingredient_id}` *(Owner)*: Xóa 1 nguyên liệu khỏi giỏ.
- `DELETE /api/v1/shopping-lists/{shopping_list_id}` *(Owner)*: Xóa toàn bộ danh sách đi chợ.

---

## PHẦN III: BẢNG TỔNG HỢP TOÀN BỘ API & TRẠNG THÁI TRIỂN KHAI (PHỦ KÍN 20 BẢNG CSDL)

| Mã mục | Chức năng nghiệp vụ | Method | Endpoint (`/api/v1/...`) | Bảng CSDL / Lưu trữ tác động | Phân quyền | Trạng thái |
| :-: | :--- | :-: | :--- | :--- | :--- | :-: |
| **0.1** | Kiểm tra trạng thái hoạt động hệ thống | `GET` | `/health` | — | Public | Đã triển khai |
| **1.1.1** | Đăng ký tài khoản mới | `POST` | `/api/v1/auth/register` | `users`, `role` | Public | Đã triển khai |
| **1.1.2** | Đăng nhập hệ thống | `POST` | `/api/v1/auth/login` | `users`, `role`, `role_permission`, `permission` | Public | Đã triển khai |
| **1.1.3** | Đăng xuất & Thu hồi JWT | `POST` | `/api/v1/auth/logout` | `Redis (blacklist:{jti})` | Authenticated | Đã triển khai |
| **1.1.4** | Làm mới phiên đăng nhập (Refresh Token) | `POST` | `/api/v1/auth/refresh` | `Redis`, `users` | Refresh Token | Dự kiến mở rộng |
| **1.1.5** | Xem & Cập nhật hồ sơ cá nhân | `GET`, `PATCH` | `/api/v1/users/me` | `users`, `role` | Authenticated | Đã triển khai |
| **1.1.6** | Tải ảnh đại diện an toàn | `POST` | `/api/v1/users/me/avatar` | `users`, `Static Storage` | Authenticated | Đang hoàn thiện |
| **1.1.7** | Đổi mật khẩu hiện tại (tự thu hồi token cũ) | `PATCH` | `/api/v1/users/me/password` | `users`, `Redis (blacklist:{jti})` | Authenticated | Đã triển khai |
| **1.1.8** | Khôi phục mật khẩu 3 bước qua Email OTP | `POST` | `/api/v1/auth/forgot-password`<br>`/api/v1/auth/verify-otp`<br>`/api/v1/auth/reset-password` | `users`, `Redis (reset_pw, reset_verified)`, `SMTPS` | Public (Rate-limited) | Đã triển khai |
| **1.2.1** | Danh sách tài khoản người dùng | `GET` | `/api/v1/users` | `users`, `role` | `ADMIN` | Dự kiến mở rộng |
| **1.2.2** | Gán vai trò cho tài khoản | `PATCH` | `/api/v1/users/{user_id}/role` | `users` | `ADMIN` | Đang hoàn thiện |
| **1.2.3** | Quản lý vai trò, quyền hạn & gán quyền | `GET`, `POST`, `PUT`, `DELETE` | `/api/v1/roles`, `/api/v1/permissions`, `/api/v1/roles/{role_id}/permissions` | `role`, `permission`, `role_permission` | `ADMIN` | Dự kiến mở rộng |
| **1.3** | Quản lý hồ sơ khẩu vị & dị ứng gia đình | `GET`, `POST`, `PUT`, `DELETE` | `/api/v1/eating-profiles`<br>`/api/v1/eating-profiles/{profile_id}` | `eating_profile`, `profile_ingredient_restriction` | Authenticated (Owner) | Dự kiến mở rộng |
| **2.1.1–5** | Quản lý danh mục nguyên liệu & dinh dưỡng | `GET`, `POST`, `PUT`, `DELETE` | `/api/v1/ingredients`<br>`/api/v1/ingredients/{ingredient_id}` | `ingredient`, `ingredient_nutrient`, `nutrient` | Read: Public<br>Write: `ADMIN`, `CONTENT_EDITOR` | Đã triển khai |
| **2.1.6** | Danh mục chỉ tiêu chất dinh dưỡng | `GET`, `POST` | `/api/v1/nutrients` | `nutrient` | Read: Public / Write: Editor | Dự kiến mở rộng |
| **2.2.1** | Danh mục loại món ăn | `GET` | `/api/v1/dish-types` | `dish_type` | Public | Đã triển khai |
| **2.2.2** | Danh mục phương pháp chế biến | `GET` | `/api/v1/cooking-methods` | `cooking_method` | Public | Dự kiến mở rộng |
| **2.2.3–7** | Quản lý công thức món ăn & các bước nấu | `GET`, `POST`, `PUT`, `DELETE` | `/api/v1/recipes`<br>`/api/v1/recipes/{recipe_id}` | `recipe`, `recipe_ingredient`, `recipe_step` | Read: Public<br>Write: `ADMIN`, `CONTENT_EDITOR` | Đã triển khai |
| **2.3** | Bộ sưu tập món ăn yêu thích (Đã lưu) | `GET`, `POST`, `DELETE` | `/api/v1/favorites`<br>`/api/v1/favorites/{recipe_id}` | `favorite_recipe`, `recipe` | Authenticated (Owner) | Dự kiến mở rộng |
| **3.1** | Gợi ý món ăn lẻ & Chốt món nấu | `POST` | `/api/v1/recommendations/dishes`<br>`/api/v1/recommendations/dishes/select` | `eating_profile`, `available_ingredient`, `recipe`, `shopping_list_item` | Authenticated | Dự kiến mở rộng |
| **3.2.1** | Gợi ý mâm cơm Việt cân bằng (Mặn + Canh + Rau) | `POST` | `/api/v1/recommendations/meal-sets` | `eating_profile`, `available_ingredient`, `recipe`, `dish_type`, `cooking_method` | Authenticated | Dự kiến mở rộng |
| **3.2.2** | Sinh thực đơn tự động 7 ngày × 3 bữa | `POST` | `/api/v1/recommendations/weekly-plan` | `recipe`, `meal_history`, `eating_profile` | Authenticated | Dự kiến mở rộng |
| **3.2.3** | Điều phối timeline nấu song song 2 bếp | `POST` | `/api/v1/recommendations/cooking-timeline` | `recipe`, `recipe_step`, `eating_profile` | Public / Authenticated | Dự kiến mở rộng |
| **3.3** | Lịch sử bữa ăn đã nấu (chống lặp 7–14 ngày) | `GET`, `POST`, `DELETE` | `/api/v1/meal-histories`<br>`/api/v1/meal-histories/{history_id}` | `meal_history`, `meal_history_recipe`, `available_ingredient` | Authenticated (Owner) | Dự kiến mở rộng |
| **4.1** | Quản lý tủ lạnh & Cảnh báo sắp hết hạn | `GET`, `POST`, `PUT`, `DELETE` | `/api/v1/available-ingredients`<br>`/api/v1/available-ingredients/expiring` | `available_ingredient`, `ingredient` | Authenticated (Owner) | Dự kiến mở rộng |
| **4.2** | Quản lý giỏ đi chợ gom quầy & Đồng bộ tủ lạnh | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | `/api/v1/shopping-lists`<br>`/api/v1/shopping-lists/{id}/items/...` | `shopping_list`, `shopping_list_item`, `available_ingredient` | Authenticated (Owner) | Dự kiến mở rộng |

---
