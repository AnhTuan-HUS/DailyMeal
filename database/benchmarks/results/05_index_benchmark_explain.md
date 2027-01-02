# Minh chứng đo hiệu năng trước & sau đánh chỉ mục (`EXPLAIN (ANALYZE, BUFFERS)`)

- **Thời điểm đo:** `2027-01-02 22:41:29`
- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), database `dailymeal_bench_100k` (100.000 dòng/bảng lõi, tổng 1.515.240 bản ghi)
- **Phương pháp:** Chạy 1 lần warm-up + lấy trung vị (median) của 3 lần đo `EXPLAIN (ANALYZE, BUFFERS)` trước khi có chỉ mục (`DROP INDEX` + `ANALYZE`) và sau khi tạo chỉ mục (`CREATE INDEX` + `ANALYZE`).
- **Script thực thi:** `database/benchmarks/05_benchmark_indexes.py`

## 1. Bảng tổng hợp so sánh hiệu năng Trước & Sau khi đánh chỉ mục

| Mã | Truy vấn nghiệp vụ | Chỉ mục sử dụng | Chiến lược quét (Trước → Sau) | Thời gian Trước (ms) | Thời gian Sau (ms) | Tăng tốc | Buffers (Trước → Sau) |
|---|---|---|---|---:|---:|---:|---|
| `Q1` | Tìm kiếm tên món ăn mờ (`ILIKE '%cá hồi nướng mật ong%'`) | `idx_recipe_name_trgm` | `Seq Scan` → `Seq Scan` | 2.152 | **2.130** | **1.0x** | 122 → **122** (-0.0%) |
| `Q2` | Lọc công thức theo loại món, cách nấu và thời gian nấu (<= 25 phút) | `idx_recipe_dish_cooking`, `idx_recipe_cooking_time` | `Seq Scan` → `Index Scan` | 9.631 | **0.177** | **54.4x** | 3,116 → **242** (-92.2%) |
| `Q3` | Truy vấn lịch sử mâm cơm 14 ngày gần nhất của người dùng (chống lặp món) | `idx_meal_history_user_date` | `Seq Scan` → `Index Scan` | 4.041 | **0.096** | **42.1x** | 935 → **7** (-99.3%) |
| `Q4` | Lấy kế hoạch thực đơn 7 ngày của người dùng theo ngày & bữa | `idx_meal_plan_user_date_meal` | `Index Scan` → `Index Scan` | 0.107 | **0.093** | **1.2x** | 10 → **10** (-0.0%) |
| `Q5` | Tìm các công thức sử dụng một nguyên liệu cụ thể (`recipe_ingredient`) | `idx_recipe_ingredient_ingredient_id` | `Seq Scan` → `Index Scan` | 6.701 | **0.663** | **10.1x** | 1,082 → **416** (-61.6%) |

## 2. Chi tiết kế hoạch thực thi `EXPLAIN (ANALYZE, BUFFERS)`

### Q1: Tìm kiếm tên món ăn mờ (`ILIKE '%cá hồi nướng mật ong%'`)

**Câu truy vấn:**
```sql
SELECT recipe_id, recipe_name, cooking_time
                    FROM recipe
                    WHERE recipe_name ILIKE '%cá hồi nướng mật ong%'
                    LIMIT 20;
```

**Trước khi đánh chỉ mục (`Seq Scan` — 2.152 ms, 122 buffers):**
```text
Limit  (cost=0.00..4366.00 rows=10 width=52) (actual time=0.109..2.147 rows=20 loops=1)
  Buffers: shared hit=122
  ->  Seq Scan on recipe  (cost=0.00..4366.00 rows=10 width=52) (actual time=0.109..2.145 rows=20 loops=1)
        Filter: ((recipe_name)::text ~~* '%cá hồi nướng mật ong%'::text)
        Rows Removed by Filter: 3980
        Buffers: shared hit=122
Planning Time: 0.092 ms
Execution Time: 2.152 ms
```

**Sau khi đánh chỉ mục (`Seq Scan` — 2.130 ms, 122 buffers):**
```text
Limit  (cost=0.00..86.46 rows=20 width=52) (actual time=0.111..2.124 rows=20 loops=1)
  Buffers: shared hit=122
  ->  Seq Scan on recipe  (cost=0.00..4366.00 rows=1010 width=52) (actual time=0.110..2.123 rows=20 loops=1)
        Filter: ((recipe_name)::text ~~* '%cá hồi nướng mật ong%'::text)
        Rows Removed by Filter: 3980
        Buffers: shared hit=122
Planning:
  Buffers: shared hit=1
Planning Time: 0.112 ms
Execution Time: 2.130 ms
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

**Trước khi đánh chỉ mục (`Seq Scan` — 9.631 ms, 3,116 buffers):**
```text
Limit  (cost=4873.42..4873.47 rows=20 width=52) (actual time=9.578..9.582 rows=20 loops=1)
  Buffers: shared hit=3116
  ->  Sort  (cost=4873.42..4874.12 rows=279 width=52) (actual time=9.577..9.579 rows=20 loops=1)
        Sort Key: cooking_time
        Sort Method: top-N heapsort  Memory: 28kB
        Buffers: shared hit=3116
        ->  Seq Scan on recipe  (cost=0.00..4866.00 rows=279 width=52) (actual time=0.016..9.491 rows=605 loops=1)
              Filter: ((cooking_time <= 25) AND (dish_type_id = 1) AND (cooking_method_id = 1))
              Rows Removed by Filter: 99395
              Buffers: shared hit=3116
Planning Time: 0.069 ms
Execution Time: 9.631 ms
```

**Sau khi đánh chỉ mục (`Index Scan` — 0.177 ms, 242 buffers):**
```text
Limit  (cost=0.29..890.94 rows=20 width=52) (actual time=0.036..0.152 rows=20 loops=1)
  Buffers: shared hit=242
  ->  Index Scan using idx_recipe_cooking_time on recipe  (cost=0.29..12825.66 rows=288 width=52) (actual time=0.036..0.151 rows=20 loops=1)
        Index Cond: (cooking_time <= 25)
        Filter: ((dish_type_id = 1) AND (cooking_method_id = 1))
        Rows Removed by Filter: 220
        Buffers: shared hit=242
Planning Time: 0.068 ms
Execution Time: 0.177 ms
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

**Trước khi đánh chỉ mục (`Seq Scan` — 4.041 ms, 935 buffers):**
```text
Sort  (cost=2435.06..2435.07 rows=5 width=39) (actual time=3.995..3.997 rows=4 loops=1)
  Sort Key: cooked_at DESC
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=935
  ->  Seq Scan on meal_history  (cost=0.00..2435.00 rows=5 width=39) (actual time=0.451..3.974 rows=4 loops=1)
        Filter: ((cooked_at >= '2026-12-15 00:00:00'::timestamp without time zone) AND (user_id = 42))
        Rows Removed by Filter: 99996
        Buffers: shared hit=935
Planning Time: 0.060 ms
Execution Time: 4.041 ms
```

**Sau khi đánh chỉ mục (`Index Scan` — 0.096 ms, 7 buffers):**
```text
Sort  (cost=23.50..23.52 rows=5 width=39) (actual time=0.037..0.038 rows=4 loops=1)
  Sort Key: cooked_at DESC
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=7
  ->  Bitmap Heap Scan on meal_history  (cost=4.47..23.45 rows=5 width=39) (actual time=0.020..0.024 rows=4 loops=1)
        Recheck Cond: ((user_id = 42) AND (cooked_at >= '2026-12-15 00:00:00'::timestamp without time zone))
        Heap Blocks: exact=4
        Buffers: shared hit=7
        ->  Bitmap Index Scan on idx_meal_history_user_date  (cost=0.00..4.47 rows=5 width=0) (actual time=0.017..0.017 rows=4 loops=1)
              Index Cond: ((user_id = 42) AND (cooked_at >= '2026-12-15 00:00:00'::timestamp without time zone))
              Buffers: shared hit=3
Planning Time: 0.037 ms
Execution Time: 0.096 ms
```

### Q4: Lấy kế hoạch thực đơn 7 ngày của người dùng theo ngày & bữa

**Câu truy vấn:**
```sql
SELECT plan_item_id, plan_date, meal_type, recipe_id, dish_role, servings
                    FROM meal_plan_item
                    WHERE user_id = 42
                      AND plan_date BETWEEN DATE '2026-02-01' AND DATE '2026-02-07'
                    ORDER BY plan_date, meal_type, sort_order;
```

**Trước khi đánh chỉ mục (`Index Scan` — 0.107 ms, 10 buffers):**
```text
Sort  (cost=31.04..31.06 rows=7 width=33) (actual time=0.036..0.037 rows=7 loops=1)
  Sort Key: plan_date, meal_type, sort_order
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=10
  ->  Bitmap Heap Scan on meal_plan_item  (cost=4.51..30.94 rows=7 width=33) (actual time=0.019..0.023 rows=7 loops=1)
        Recheck Cond: ((user_id = 42) AND (plan_date >= '2026-02-01'::date) AND (plan_date <= '2026-02-07'::date))
        Heap Blocks: exact=7
        Buffers: shared hit=10
        ->  Bitmap Index Scan on uq_meal_plan_user_date_meal_recipe  (cost=0.00..4.51 rows=7 width=0) (actual time=0.016..0.016 rows=7 loops=1)
              Index Cond: ((user_id = 42) AND (plan_date >= '2026-02-01'::date) AND (plan_date <= '2026-02-07'::date))
              Buffers: shared hit=3
Planning Time: 0.046 ms
Execution Time: 0.107 ms
```

**Sau khi đánh chỉ mục (`Index Scan` — 0.093 ms, 10 buffers):**
```text
Sort  (cost=31.04..31.06 rows=7 width=33) (actual time=0.033..0.033 rows=7 loops=1)
  Sort Key: plan_date, meal_type, sort_order
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=10
  ->  Bitmap Heap Scan on meal_plan_item  (cost=4.51..30.94 rows=7 width=33) (actual time=0.018..0.021 rows=7 loops=1)
        Recheck Cond: ((user_id = 42) AND (plan_date >= '2026-02-01'::date) AND (plan_date <= '2026-02-07'::date))
        Heap Blocks: exact=7
        Buffers: shared hit=10
        ->  Bitmap Index Scan on idx_meal_plan_user_date_meal  (cost=0.00..4.51 rows=7 width=0) (actual time=0.015..0.015 rows=7 loops=1)
              Index Cond: ((user_id = 42) AND (plan_date >= '2026-02-01'::date) AND (plan_date <= '2026-02-07'::date))
              Buffers: shared hit=3
Planning Time: 0.041 ms
Execution Time: 0.093 ms
```

### Q5: Tìm các công thức sử dụng một nguyên liệu cụ thể (`recipe_ingredient`)

**Câu truy vấn:**
```sql
SELECT recipe_id, quantity, unit
                    FROM recipe_ingredient
                    WHERE ingredient_id = 1001;
```

**Trước khi đánh chỉ mục (`Seq Scan` — 6.701 ms, 1,082 buffers):**
```text
Seq Scan on recipe_ingredient  (cost=0.00..3582.00 rows=414 width=11) (actual time=0.025..6.674 rows=414 loops=1)
  Filter: (ingredient_id = 1001)
  Rows Removed by Filter: 199586
  Buffers: shared hit=1082
Planning Time: 0.080 ms
Execution Time: 6.701 ms
```

**Sau khi đánh chỉ mục (`Index Scan` — 0.663 ms, 416 buffers):**
```text
Bitmap Heap Scan on recipe_ingredient  (cost=7.50..811.13 rows=413 width=11) (actual time=0.139..0.571 rows=414 loops=1)
  Recheck Cond: (ingredient_id = 1001)
  Heap Blocks: exact=414
  Buffers: shared hit=416
  ->  Bitmap Index Scan on idx_recipe_ingredient_ingredient_id  (cost=0.00..7.39 rows=413 width=0) (actual time=0.102..0.102 rows=414 loops=1)
        Index Cond: (ingredient_id = 1001)
        Buffers: shared hit=2
Planning Time: 0.056 ms
Execution Time: 0.663 ms
```

## 3. Lệnh tái lập

```bash
python database/benchmarks/05_benchmark_indexes.py --report database/benchmarks/results/05_index_benchmark_explain.md
```
