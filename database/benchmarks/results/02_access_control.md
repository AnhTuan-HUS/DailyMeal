# Minh chứng kiểm thử: Phân quyền (PostgreSQL Roles & Application RBAC)

- **Thời điểm chạy:** `2027-01-02 22:31:05`
- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), kiểm thử DB roles trên `dailymeal_rbac_test` và đối chiếu RBAC trên `dailymeal_db`
- **Script thiết lập & kiểm thử:** `database/benchmarks/02_setup_db_roles.sql`, `database/benchmarks/02_test_access_control.py`
- **Kết luận chung:** **PASS (9/9)**

## 1. Kiểm thử phân quyền tầng Database (PostgreSQL Roles - Least Privilege)

| Mã TC | PostgreSQL Role | Kết quả | Chi tiết thực thi |
|---|---|---|---|
| `TC-ACL-01` | `dailymeal_readonly` | **PASS** | Đọc dữ liệu (SELECT): SELECT COUNT(*) FROM users trả về 1 dòng. |
| `TC-ACL-02` | `dailymeal_readonly` | **PASS** | Chặn INSERT vào users: Bị chặn đúng kỳ vọng: SQLSTATE=42501 (ERROR:  permission denied for table users) |
| `TC-ACL-03` | `dailymeal_readonly` | **PASS** | Chặn DELETE trên users: Bị chặn đúng kỳ vọng: SQLSTATE=42501 (ERROR:  permission denied for table users) |
| `TC-ACL-04` | `dailymeal_app_writer` | **PASS** | INSERT → UPDATE → DELETE trên bảng nghiệp vụ `users` thành công (user_id=2). |
| `TC-ACL-05` | `dailymeal_app_writer` | **PASS** | Chặn DELETE bảng danh mục `role`: Bị chặn đúng kỳ vọng: SQLSTATE=42501 (ERROR:  permission denied for table role) |
| `TC-ACL-06` | `dailymeal_app_writer` | **PASS** | Chặn DDL `DROP TABLE users`: Bị chặn đúng kỳ vọng: SQLSTATE=42501 (ERROR:  must be owner of table users) |
| `TC-ACL-07` | `dailymeal_app_writer` | **PASS** | Chặn DDL `CREATE TABLE`: Bị chặn đúng kỳ vọng: SQLSTATE=42501 (ERROR:  permission denied for schema public) |

## 2. Kiểm chứng ma trận phân quyền tầng ứng dụng (RBAC)

| Vai trò (`role`) | Số quyền | Danh sách `permission_name` được gán |
|---|---|---|
| `ADMIN` | 7 | `manage_favorites, manage_fridge, manage_recipes, manage_shopping_list, manage_users, view_ingredients, view_recipes` |
| `GENERAL_USER` | 5 | `manage_favorites, manage_fridge, manage_shopping_list, view_ingredients, view_recipes` |
| `CONTENT_EDITOR` | 4 | `manage_favorites, manage_recipes, view_ingredients, view_recipes` |

| Kịch bản RBAC | Kết quả | Chi tiết |
|---|---|---|
| TC-RBAC-01: Quyền quản trị hệ thống (`manage_users`) chỉ thuộc ADMIN | **PASS** | ADMIN=7 quyền (bao trùm toàn bộ); `manage_users` chỉ có ở ADMIN. |
| TC-RBAC-02: Tách bạch quyền biên tập công thức (`manage_recipes`) | **PASS** | Chỉ ADMIN và CONTENT_EDITOR có `manage_recipes`; GENERAL_USER không có quyền chỉnh sửa công thức. |

## 3. Lệnh tái lập kiểm thử

```bash
python database/benchmarks/02_test_access_control.py --report database/benchmarks/results/02_access_control.md
```
