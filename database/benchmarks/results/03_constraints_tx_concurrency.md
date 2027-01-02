# Minh chứng kiểm thử: Ràng buộc dữ liệu, Transaction/Rollback & Xử lý đồng thời

- **Thời điểm chạy:** `2027-01-02 23:01:15`
- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), database thử nghiệm tách biệt `dailymeal_integrity_test`
- **Script thực thi:** `database/benchmarks/03_test_constraints_tx_concurrency.py`
- **Kết luận chung:** **PASS (13/13)**

## 1. Kiểm thử ràng buộc toàn vẹn dữ liệu (Constraints)

| Mã TC | Loại ràng buộc | Kết quả | Chi tiết thực thi |
|---|---|---|---|
| `TC-CON-01` | NOT NULL (`users.email`) | **PASS** | SQLSTATE=23502 (ERROR:  null value in column "email" of relation "users" violates not-null constraint) |
| `TC-CON-02` | UNIQUE (`users.email`) | **PASS** | SQLSTATE=23505 (ERROR:  duplicate key value violates unique constraint "users_email_key") |
| `TC-CON-03` | CHECK (`spice_level` 0..5) | **PASS** | SQLSTATE=23514 (ERROR:  new row for relation "eating_profile" violates check constraint "chk_eating_profile_spice") |
| `TC-CON-04` | CHECK (`waste_rate_percent` 0..100) | **PASS** | SQLSTATE=23514 (ERROR:  new row for relation "ingredient" violates check constraint "chk_ingredient_waste_rate") |
| `TC-CON-05` | CHECK (`meal_plan_item.servings` 1..20) | **PASS** | SQLSTATE=23514 (ERROR:  new row for relation "meal_plan_item" violates check constraint "chk_meal_plan_servings") |
| `TC-CON-06` | FK `ON DELETE RESTRICT` (`recipe_ingredient`) | **PASS** | SQLSTATE=23503 (ERROR:  update or delete on table "ingredient" violates foreign key constraint "fk_recipe_ingredient_ingredient" on table "recipe_ingredient") |
| `TC-CON-07` | FK `ON DELETE CASCADE` (`users` → `eating_profile`) | **PASS** | Xóa `users.user_id=2` tự động xóa kéo theo `eating_profile` (còn lại=0). |

## 2. Kiểm thử Transaction / Rollback (Tính nguyên tử - Atomicity)

| Mã TC | Kịch bản | Kết quả | Chi tiết thực thi |
|---|---|---|---|
| `TC-TX-01` | Giao dịch đa bước COMMIT thành công | **PASS** | COMMIT 3 bước thành công: `meal_history`=1 dòng, tồn tủ lạnh giảm 1000g → 800.00g. |
| `TC-TX-02` | ROLLBACK nguyên tử khi lỗi FK ở bước 2 | **PASS** | Bước 2 lỗi `SQLSTATE=23503` → ROLLBACK toàn bộ: bản ghi rác=0, tổng `meal_history` giữ nguyên=1. |
| `TC-TX-03` | ROLLBACK nguyên tử khi trừ kho âm (CHECK) | **PASS** | Lỗi `SQLSTATE=23514` → ROLLBACK: tồn tủ lạnh giữ nguyên 800.00g, bản ghi rác=0. |

## 3. Kiểm thử xử lý đồng thời (Concurrency Control)

| Mã TC | Kịch bản | Kết quả | Chi tiết thực thi |
|---|---|---|---|
| `TC-CONC-01` | Tái hiện hiện tượng Lost Update (không khóa) | **PASS** | 10 luồng đọc đồng thời 1000g và trừ 50g/luồng (kỳ vọng 500g): không khóa cho kết quả sai = 950.00g (mất cập nhật 450.00g). |
| `TC-CONC-02` | Khóa bi quan `SELECT ... FOR UPDATE` (10 luồng) | **PASS** | 10 luồng song song dùng `SELECT ... FOR UPDATE` trừ 50g/luồng từ 1000g: kết quả cuối = 500.00g (khớp chính xác 500.00g, 0 lost update). |
| `TC-CONC-03` | Upsert đồng thời `ON CONFLICT DO UPDATE` (5 luồng) | **PASS** | 5 luồng chèn trùng `(user_id, plan_date, meal_type, recipe_id)` đồng thời: số lỗi=0, số bản ghi duy nhất trong DB=1. |

## 4. Lệnh tái lập kiểm thử

```bash
python database/benchmarks/03_test_constraints_tx_concurrency.py --report database/benchmarks/results/03_constraints_tx_concurrency.md
```
