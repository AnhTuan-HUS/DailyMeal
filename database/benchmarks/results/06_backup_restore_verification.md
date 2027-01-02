# Minh chứng kiểm chứng: Quy trình Sao lưu & Khôi phục (Backup & Restore)

- **Thời điểm kiểm chứng:** `2027-01-02 22:55:06`
- **Môi trường:** PostgreSQL 16 (`dailymeal-db`)
- **Database gốc:** `dailymeal_db` (25 MB)
- **Database thử nghiệm khôi phục:** `dailymeal_restore_test` (tạo sạch từ đầu rồi xóa sau khi đối chiếu)
- **Script thực thi:** `database/benchmarks/06_backup_restore_verify.py`
- **Kết luận chung:** **PASS (Khớp 100% 22/22 bảng, chỉ mục & ràng buộc)**

## 1. Thông số thực thi Sao lưu & Khôi phục

| Bước | Công cụ / Lệnh chính | Thời gian | Kết quả |
|---|---|---:|---|
| **1. Sao lưu (Backup)** | `pg_dump -U dailymeal_user -d dailymeal_db -Fc -f backup.dump` | **0.62s** | File nén `1.41 MB (1,477,022 bytes)`, SHA-256: `a05848b4b2b9ffc8...` |
| **2. Khôi phục (Restore)** | `pg_restore -U dailymeal_user -d dailymeal_restore_test --no-owner --exit-on-error backup.dump` | **0.79s** | Khôi phục thành công, 0 lỗi |

## 2. Kết quả đối chiếu toàn vẹn tổng thể

| Tiêu chí đối chiếu | DB gốc (`dailymeal_db`) | DB sau khôi phục (`dailymeal_restore_test`) | Trạng thái |
|---|---:|---:|---|
| Số lượng bảng (BASE TABLE) | `22` | `22` | **PASS** |
| Tổng số bản ghi (22 bảng) | `45,127` | `45,127` | **PASS** |
| Số lượng chỉ mục (Indexes) | `45` | `45` | **PASS** |
| Số lượng ràng buộc (Constraints) | `171` | `171` | **PASS** |
| Tổng kiểm tra `SUM(ingredient.price_per_100g)` | `3197666.00` | `3197666.00` | **PASS** |

## 3. Đối chiếu số dòng chi tiết 22/22 bảng

| STT | Tên bảng | DB gốc | DB sau khôi phục | Khớp |
|---:|---|---:|---:|---|
| 1 | `role` | 3 | 3 | **PASS** |
| 2 | `permission` | 7 | 7 | **PASS** |
| 3 | `role_permission` | 16 | 16 | **PASS** |
| 4 | `users` | 10 | 10 | **PASS** |
| 5 | `eating_profile` | 5 | 5 | **PASS** |
| 6 | `profile_ingredient_restriction` | 0 | 0 | **PASS** |
| 7 | `dish_type` | 6 | 6 | **PASS** |
| 8 | `cooking_method` | 8 | 8 | **PASS** |
| 9 | `nutrient` | 86 | 86 | **PASS** |
| 10 | `ingredient` | 481 | 481 | **PASS** |
| 11 | `ingredient_nutrient` | 14,037 | 14,037 | **PASS** |
| 12 | `ingredient_unit_conversion` | 596 | 596 | **PASS** |
| 13 | `recipe` | 2,496 | 2,496 | **PASS** |
| 14 | `recipe_step` | 10,207 | 10,207 | **PASS** |
| 15 | `recipe_ingredient` | 17,130 | 17,130 | **PASS** |
| 16 | `available_ingredient` | 4 | 4 | **PASS** |
| 17 | `shopping_list` | 2 | 2 | **PASS** |
| 18 | `shopping_list_item` | 23 | 23 | **PASS** |
| 19 | `meal_history` | 0 | 0 | **PASS** |
| 20 | `meal_history_recipe` | 0 | 0 | **PASS** |
| 21 | `favorite_recipe` | 3 | 3 | **PASS** |
| 22 | `meal_plan_item` | 7 | 7 | **PASS** |
| **Tổng** | **22 bảng** | **45,127** | **45,127** | **PASS** |

## 4. Lệnh tái lập kiểm chứng

```bash
python database/benchmarks/06_backup_restore_verify.py --report database/benchmarks/results/06_backup_restore_verification.md
```
