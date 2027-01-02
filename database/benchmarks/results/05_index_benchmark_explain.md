# Minh chứng đo hiệu năng trước & sau đánh chỉ mục (`EXPLAIN (ANALYZE, BUFFERS)`)

- **Thời điểm đo:** `2027-01-02 23:01:44`
- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), database `dailymeal_bench_100k` (100.000 dòng/bảng lõi, tổng 1.515.240 bản ghi)
- **Phương pháp:** Chạy 1 lần warm-up + lấy trung vị (median) của 3 lần đo `EXPLAIN (ANALYZE, BUFFERS)` trước khi có chỉ mục (`DROP INDEX` + `ANALYZE`) và sau khi tạo chỉ mục (`CREATE INDEX` + `ANALYZE`).
- **Script thực thi:** `database/benchmarks/05_benchmark_indexes.py`

## 1. Bảng tổng hợp so sánh hiệu năng Trước & Sau khi đánh chỉ mục

| Mã | Truy vấn nghiệp vụ | Chỉ mục sử dụng | Chiến lược quét (Trước → Sau) | Thời gian Trước (ms) | Thời gian Sau (ms) | Tăng tốc | Buffers (Trước → Sau) |
|---|---|---|---|---:|---:|---:|---|
| `Q1` | Tìm kiếm tên món ăn mờ (`ILIKE '%cá hồi nướng mật ong%'`) | `idx_recipe_name_trgm` | `Seq Scan` → `Bitmap Index Scan` | 58.485 | **4.082** | **14.3x** | 3,116 → **583** (-81.3%) |
| `Q2` | Lọc công thức theo loại món, cách nấu và thời gian nấu (<= 25 phút) | `idx_recipe_dish_cooking`, `idx_recipe_cooking_time` | `Seq Scan` → `Index Scan` | 9.204 | **0.121** | **76.1x** | 3,116 → **242** (-92.2%) |
| `Q3` | Truy vấn lịch sử mâm cơm 14 ngày gần nhất của người dùng (chống lặp món) | `idx_meal_history_user_date` | `Seq Scan` → `Bitmap Index Scan` | 3.954 | **0.085** | **46.5x** | 935 → **7** (-99.3%) |
| `Q4` | Tra cứu các kế hoạch thực đơn đang chứa một món ăn cụ thể (`meal_plan_item.recipe_id`) | `idx_meal_plan_recipe_id` | `Seq Scan` → `Index Scan` | 4.192 | **0.040** | **104.8x** | 1,087 → **3** (-99.7%) |
| `Q5` | Tìm các công thức sử dụng một nguyên liệu cụ thể (`recipe_ingredient`) | `idx_recipe_ingredient_ingredient_id` | `Seq Scan` → `Bitmap Index Scan` | 6.400 | **0.318** | **20.1x** | 1,082 → **416** (-61.6%) |

## 2. Chi tiết kế hoạch thực thi `EXPLAIN (ANALYZE, BUFFERS)`

### Q1: Tìm kiếm tên món ăn mờ (`ILIKE '%cá hồi nướng mật ong%'`)

**Câu truy vấn:**
```sql
SELECT recipe_id, recipe_name, cooking_time
                    FROM recipe
                    WHERE recipe_name ILIKE '%cá hồi nướng mật ong%';
```

**Trước khi đánh chỉ mục (`Seq Scan` — 58.485 ms, 3,116 buffers):**
```text
Seq Scan on recipe  (cost=0.00..4366.00 rows=10 width=52) (actual time=0.126..58.456 rows=500 loops=1)
  Filter: ((recipe_name)::text ~~* '%cá hồi nướng mật ong%'::text)
  Rows Removed by Filter: 99500
  Buffers: shared hit=3116
Planning Time: 0.158 ms
Execution Time: 58.485 ms
```

**Sau khi đánh chỉ mục (`Bitmap Index Scan` — 4.082 ms, 583 buffers):**
```text
Bitmap Heap Scan on recipe  (cost=194.59..2308.10 rows=1010 width=52) (actual time=3.098..3.874 rows=500 loops=1)
  Recheck Cond: ((recipe_name)::text ~~* '%cá hồi nướng mật ong%'::text)
  Heap Blocks: exact=500
  Buffers: shared hit=583
  ->  Bitmap Index Scan on idx_recipe_name_trgm  (cost=0.00..194.34 rows=1010 width=0) (actual time=3.045..3.046 rows=500 loops=1)
        Index Cond: ((recipe_name)::text ~~* '%cá hồi nướng mật ong%'::text)
        Buffers: shared hit=83
Planning:
  Buffers: shared hit=1
Planning Time: 0.205 ms
Execution Time: 4.082 ms
```

### Q2: Lọc công thức theo loại món, cách nấu và thời gian nấu (<= 25 phút)

**Câu truy vấn:**
```sql
SELECT recipe_id, recipe_name, cooking_time
                    FROM recipe
                    WHERE dish_type_id = 1
                      AND cooking_method_id = 1
                      AND cooking_time <= 25
                    ORDER BY cooking_time ASC
                    LIMIT 20;
```

**Trước khi đánh chỉ mục (`Seq Scan` — 9.204 ms, 3,116 buffers):**
```text
Limit  (cost=4873.50..4873.55 rows=20 width=52) (actual time=9.152..9.155 rows=20 loops=1)
  Buffers: shared hit=3116
  ->  Sort  (cost=4873.50..4874.21 rows=282 width=52) (actual time=9.151..9.153 rows=20 loops=1)
        Sort Key: cooking_time
        Sort Method: top-N heapsort  Memory: 28kB
        Buffers: shared hit=3116
        ->  Seq Scan on recipe  (cost=0.00..4866.00 rows=282 width=52) (actual time=0.020..9.058 rows=605 loops=1)
              Filter: ((cooking_time <= 25) AND (dish_type_id = 1) AND (cooking_method_id = 1))
              Rows Removed by Filter: 99395
              Buffers: shared hit=3116
Planning Time: 0.096 ms
Execution Time: 9.204 ms
```

**Sau khi đánh chỉ mục (`Index Scan` — 0.121 ms, 242 buffers):**
```text
Limit  (cost=0.29..879.06 rows=20 width=52) (actual time=0.029..0.098 rows=20 loops=1)
  Buffers: shared hit=242
  ->  Index Scan using idx_recipe_cooking_time on recipe  (cost=0.29..12830.31 rows=292 width=52) (actual time=0.029..0.097 rows=20 loops=1)
        Index Cond: (cooking_time <= 25)
        Filter: ((dish_type_id = 1) AND (cooking_method_id = 1))
        Rows Removed by Filter: 220
        Buffers: shared hit=242
Planning Time: 0.039 ms
Execution Time: 0.121 ms
```

### Q3: Truy vấn lịch sử mâm cơm 14 ngày gần nhất của người dùng (chống lặp món)

**Câu truy vấn:**
```sql
SELECT history_id, meal_name, cooked_at
                    FROM meal_history
                    WHERE user_id = 42
                      AND cooked_at >= TIMESTAMP '2026-12-15 00:00:00'
                    ORDER BY cooked_at DESC;
```

**Trước khi đánh chỉ mục (`Seq Scan` — 3.954 ms, 935 buffers):**
```text
Sort  (cost=2435.06..2435.07 rows=5 width=39) (actual time=3.906..3.908 rows=4 loops=1)
  Sort Key: cooked_at DESC
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=935
  ->  Seq Scan on meal_history  (cost=0.00..2435.00 rows=5 width=39) (actual time=0.453..3.885 rows=4 loops=1)
        Filter: ((cooked_at >= '2026-12-15 00:00:00'::timestamp without time zone) AND (user_id = 42))
        Rows Removed by Filter: 99996
        Buffers: shared hit=935
Planning Time: 0.052 ms
Execution Time: 3.954 ms
```

**Sau khi đánh chỉ mục (`Bitmap Index Scan` — 0.085 ms, 7 buffers):**
```text
Sort  (cost=23.50..23.52 rows=5 width=39) (actual time=0.032..0.033 rows=4 loops=1)
  Sort Key: cooked_at DESC
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=7
  ->  Bitmap Heap Scan on meal_history  (cost=4.47..23.45 rows=5 width=39) (actual time=0.018..0.020 rows=4 loops=1)
        Recheck Cond: ((user_id = 42) AND (cooked_at >= '2026-12-15 00:00:00'::timestamp without time zone))
        Heap Blocks: exact=4
        Buffers: shared hit=7
        ->  Bitmap Index Scan on idx_meal_history_user_date  (cost=0.00..4.47 rows=5 width=0) (actual time=0.015..0.015 rows=4 loops=1)
              Index Cond: ((user_id = 42) AND (cooked_at >= '2026-12-15 00:00:00'::timestamp without time zone))
              Buffers: shared hit=3
Planning Time: 0.027 ms
Execution Time: 0.085 ms
```

### Q4: Tra cứu các kế hoạch thực đơn đang chứa một món ăn cụ thể (`meal_plan_item.recipe_id`)

**Câu truy vấn:**
```sql
SELECT plan_item_id, user_id, plan_date, meal_type, servings
                    FROM meal_plan_item
                    WHERE recipe_id = 42;
```

**Trước khi đánh chỉ mục (`Seq Scan` — 4.192 ms, 1,087 buffers):**
```text
Seq Scan on meal_plan_item  (cost=0.00..2337.00 rows=1 width=23) (actual time=0.009..4.181 rows=1 loops=1)
  Filter: (recipe_id = 42)
  Rows Removed by Filter: 99999
  Buffers: shared hit=1087
Planning Time: 0.072 ms
Execution Time: 4.192 ms
```

**Sau khi đánh chỉ mục (`Index Scan` — 0.040 ms, 3 buffers):**
```text
Index Scan using idx_meal_plan_recipe_id on meal_plan_item  (cost=0.29..8.31 rows=1 width=23) (actual time=0.019..0.020 rows=1 loops=1)
  Index Cond: (recipe_id = 42)
  Buffers: shared hit=3
Planning Time: 0.022 ms
Execution Time: 0.040 ms
```

### Q5: Tìm các công thức sử dụng một nguyên liệu cụ thể (`recipe_ingredient`)

**Câu truy vấn:**
```sql
SELECT recipe_id, quantity, unit
                    FROM recipe_ingredient
                    WHERE ingredient_id = 1001;
```

**Trước khi đánh chỉ mục (`Seq Scan` — 6.400 ms, 1,082 buffers):**
```text
Seq Scan on recipe_ingredient  (cost=0.00..3582.00 rows=413 width=11) (actual time=0.021..6.380 rows=414 loops=1)
  Filter: (ingredient_id = 1001)
  Rows Removed by Filter: 199586
  Buffers: shared hit=1082
Planning Time: 0.045 ms
Execution Time: 6.400 ms
```

**Sau khi đánh chỉ mục (`Bitmap Index Scan` — 0.318 ms, 416 buffers):**
```text
Bitmap Heap Scan on recipe_ingredient  (cost=7.50..812.60 rows=414 width=11) (actual time=0.087..0.264 rows=414 loops=1)
  Recheck Cond: (ingredient_id = 1001)
  Heap Blocks: exact=414
  Buffers: shared hit=416
  ->  Bitmap Index Scan on idx_recipe_ingredient_ingredient_id  (cost=0.00..7.40 rows=414 width=0) (actual time=0.063..0.063 rows=414 loops=1)
        Index Cond: (ingredient_id = 1001)
        Buffers: shared hit=2
Planning Time: 0.022 ms
Execution Time: 0.318 ms
```

## 3. Lệnh tái lập

```bash
python database/benchmarks/05_benchmark_indexes.py --report database/benchmarks/results/05_index_benchmark_explain.md
```
