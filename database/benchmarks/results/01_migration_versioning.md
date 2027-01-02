# Minh chứng kiểm thử: Migration có quản lý phiên bản

- **Thời điểm chạy:** `2027-01-02 23:01:14`
- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), database thử nghiệm tách biệt `dailymeal_migration_test`
- **Script thực thi:** `database/migrations/migrate.py`
- **Kết luận chung:** **PASS (5/5)**

## 1. Kết quả các kịch bản kiểm thử

| Kịch bản | Kết quả | Chi tiết thực thi |
|---|---|---|
| TC-MIG-01: Áp dụng tuần tự từ DB sạch (001 → 008) | **PASS** | Áp dụng 8/8 phiên bản (001, 002, 003, 004, 005, 006, 007, 008), bỏ qua 0. |
| TC-MIG-02: Tính bất biến / Idempotent khi chạy lại | **PASS** | Chạy lại lần 2: applied=0, skipped=8 (không áp dụng lặp). |
| TC-MIG-03: Phát hiện sai lệch checksum (Integrity check) | **PASS** | Checksum mismatch cho phiên bản 001 (001_add_role_is_active.sql): DB=tampered_che != File=c72d3c5c1f23 |
| TC-MIG-04: Nâng cấp (UP) và hoàn tác phiên bản (DOWN) | **PASS** | Sau UP: bảng tồn tại=True; Sau DOWN (rollback): bảng tồn tại=False, phiên bản hiện tại=008. |
| TC-MIG-05: Rollback nguyên tử khi migration lỗi giữa chừng | **PASS** | Lỗi bắt được: SQLSTATE=42P01 (ERROR:  relation "non_existent_table_xyz" does not exist); bảng tạm còn sót=False, bản ghi version 998=0. |

## 2. Nhật ký bảng `schema_migrations` sau khi áp dụng tuần tự

| Version | Filename | Checksum (SHA-256) | Applied At (GMT+7) |
|---|---|---|---|
| `001` | `001_add_role_is_active.sql` | `c72d3c5c1f23...` | `2027-01-02 23:01:14` |
| `002` | `002_add_ingredient_unit_conversion.sql` | `8836f12951fd...` | `2027-01-02 23:01:14` |
| `003` | `003_extend_eating_profile_nutrition.sql` | `d27cd7e0ef19...` | `2027-01-02 23:01:14` |
| `004` | `004_add_ingredient_price.sql` | `f33a498d433b...` | `2027-01-02 23:01:14` |
| `005` | `005_add_shopping_list_item_is_added_to_fridge.sql` | `c30751e03eb6...` | `2027-01-02 23:01:14` |
| `006` | `006_seed_ingredient_prices.sql` | `d32634089a41...` | `2027-01-02 23:01:14` |
| `007` | `007_optimize_indexes.sql` | `11ad7acac4cc...` | `2027-01-02 23:01:14` |
| `008` | `008_add_meal_plan_item.sql` | `6b1781d4780f...` | `2027-01-02 23:01:14` |

## 3. Lệnh tái lập kiểm thử

```bash
python database/migrations/migrate.py verify --report database/benchmarks/results/01_migration_versioning.md
python database/migrations/migrate.py status --db dailymeal_db
```
