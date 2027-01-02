# Minh chứng thống kê số dòng 22 bảng (Demo & Bộ dữ liệu lớn 10.000 / 100.000)

- **Thời điểm chạy:** `2027-01-02 22:37:25`
- **Môi trường:** PostgreSQL 16 (`dailymeal-db`)
- **Script sinh dữ liệu & thống kê:** `database/benchmarks/04_generate_large_dataset.py`

## 1. Tổng quan quy mô & dung lượng

| Bộ dữ liệu | Database | Tổng số bản ghi (22 bảng) | Dung lượng DB | Thời gian sinh dữ liệu |
|---|---|---:|---:|---:|
| **Bộ Demo (Thực tế)** | `dailymeal_db` | **45,127** | 25 MB | Dữ liệu seed chuẩn |
| **Bộ lớn mốc 10.000** | `dailymeal_bench_10k` | **165,240** | 35 MB | 8.76s |
| **Bộ lớn mốc 100.000** | `dailymeal_bench_100k` | **1,515,240** | 217 MB | 73.94s |

## 2. Thống kê số dòng chi tiết từng bảng (22/22 bảng)

| STT | Tên bảng | Nhóm bảng | Bộ Demo | Bộ 10.000 | Bộ 100.000 |
|---:|---|---|---:|---:|---:|
| 1 | `role` | Danh mục chuẩn (Master/RBAC) | 3 | 3 | 3 |
| 2 | `permission` | Danh mục chuẩn (Master/RBAC) | 7 | 7 | 7 |
| 3 | `role_permission` | Danh mục chuẩn (Master/RBAC) | 16 | 16 | 16 |
| 4 | `users` | Nghiệp vụ / Tăng trưởng | 10 | 10,000 | 100,000 |
| 5 | `eating_profile` | Nghiệp vụ / Tăng trưởng | 5 | 10,000 | 100,000 |
| 6 | `profile_ingredient_restriction` | Nghiệp vụ / Tăng trưởng | 0 | 10,000 | 100,000 |
| 7 | `dish_type` | Danh mục chuẩn (Master/RBAC) | 6 | 6 | 6 |
| 8 | `cooking_method` | Danh mục chuẩn (Master/RBAC) | 8 | 8 | 8 |
| 9 | `nutrient` | Danh mục chuẩn (Master/RBAC) | 86 | 86 | 86 |
| 10 | `ingredient` | Danh mục chuẩn (Master/RBAC) | 481 | 481 | 481 |
| 11 | `ingredient_nutrient` | Danh mục chuẩn (Master/RBAC) | 14,037 | 14,037 | 14,037 |
| 12 | `ingredient_unit_conversion` | Danh mục chuẩn (Master/RBAC) | 596 | 596 | 596 |
| 13 | `recipe` | Nghiệp vụ / Tăng trưởng | 2,496 | 10,000 | 100,000 |
| 14 | `recipe_step` | Nghiệp vụ / Tăng trưởng | 10,207 | 10,000 | 100,000 |
| 15 | `recipe_ingredient` | Nghiệp vụ / Tăng trưởng | 17,130 | 20,000 | 200,000 |
| 16 | `available_ingredient` | Nghiệp vụ / Tăng trưởng | 4 | 10,000 | 100,000 |
| 17 | `shopping_list` | Nghiệp vụ / Tăng trưởng | 2 | 10,000 | 100,000 |
| 18 | `shopping_list_item` | Nghiệp vụ / Tăng trưởng | 23 | 20,000 | 200,000 |
| 19 | `meal_history` | Nghiệp vụ / Tăng trưởng | 0 | 10,000 | 100,000 |
| 20 | `meal_history_recipe` | Nghiệp vụ / Tăng trưởng | 0 | 10,000 | 100,000 |
| 21 | `favorite_recipe` | Nghiệp vụ / Tăng trưởng | 3 | 10,000 | 100,000 |
| 22 | `meal_plan_item` | Nghiệp vụ / Tăng trưởng | 7 | 10,000 | 100,000 |
| **Tổng** | **22 bảng** | | **45,127** | **165,240** | **1,515,240** |

## 3. Lệnh tái lập

```bash
python database/benchmarks/04_generate_large_dataset.py --report database/benchmarks/results/04_row_count_statistics.md
```
