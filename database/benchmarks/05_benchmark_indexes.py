"""
Đo hiệu năng truy vấn TRƯỚC và SAU khi đánh chỉ mục kèm EXPLAIN (ANALYZE, BUFFERS)
trên bộ dữ liệu 100.000 bản ghi (`dailymeal_bench_100k` - 1,51 triệu dòng / 22 bảng).

5 truy vấn lõi kiểm thử:
  Q1: Tìm kiếm món ăn mờ `ILIKE '%cá hồi nướng mật ong%'`     -> idx_recipe_name_trgm (GIN pg_trgm)
  Q2: Lọc công thức theo loại món, cách nấu & thời gian nấu    -> idx_recipe_dish_cooking, idx_recipe_cooking_time
  Q3: Lịch sử mâm cơm 14 ngày gần nhất của người dùng          -> idx_meal_history_user_date
  Q4: Kế hoạch thực đơn 7 ngày của người dùng                  -> idx_meal_plan_user_date_meal
  Q5: Tìm công thức chứa 1 nguyên liệu cụ thể                  -> idx_recipe_ingredient_ingredient_id

Cách dùng:
  python database/benchmarks/05_benchmark_indexes.py --report database/benchmarks/results/05_index_benchmark_explain.md
"""

from __future__ import annotations

import argparse
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import psycopg2

if sys.platform.startswith("win"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

BENCH_DIR = Path(__file__).resolve().parent
REPO_ROOT = BENCH_DIR.parent.parent

EXEC_TIME_RE = re.compile(r"Execution Time:\s+([0-9.]+)\s+ms")
PLAN_TIME_RE = re.compile(r"Planning Time:\s+([0-9.]+)\s+ms")
BUFFERS_RE = re.compile(r"Buffers:\s+([^\n]+)")
HIT_RE = re.compile(r"hit=(\d+)")
READ_RE = re.compile(r"read=(\d+)")


def load_db_config(dbname_override: Optional[str] = None) -> Dict[str, object]:
    env_file = REPO_ROOT / ".env"
    file_env: Dict[str, str] = {}
    if env_file.exists():
        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            file_env[k.strip()] = v.strip().strip('"').strip("'")

    def _get(key: str, default: str) -> str:
        val = os.getenv(key)
        if val is not None and val != "":
            return val
        return file_env.get(key, default)

    return {
        "host": _get("POSTGRES_SERVER", "localhost"),
        "port": int(_get("POSTGRES_PORT", "15432")),
        "user": _get("POSTGRES_USER", "dailymeal_user"),
        "password": _get("POSTGRES_PASSWORD", "dailymeal_secret_password"),
        "dbname": dbname_override or _get("POSTGRES_DB", "dailymeal_db"),
    }


def detect_scan_type(explain_text: str) -> str:
    for scan in ("Index Only Scan", "Index Scan", "Bitmap Index Scan", "Parallel Seq Scan", "Seq Scan"):
        if scan in explain_text:
            return scan
    return "Other"


def parse_explain_metrics(explain_text: str) -> Tuple[float, float, int, str]:
    exec_match = EXEC_TIME_RE.search(explain_text)
    plan_match = PLAN_TIME_RE.search(explain_text)
    exec_ms = float(exec_match.group(1)) if exec_match else 0.0
    plan_ms = float(plan_match.group(1)) if plan_match else 0.0

    # Lấy dòng Buffers đầu tiên (tại root node - đã cộng dồn toàn bộ cây thực thi)
    buf_match = BUFFERS_RE.search(explain_text)
    total_pages = 0
    if buf_match:
        buf_line = buf_match.group(1)
        hit = int(HIT_RE.search(buf_line).group(1)) if HIT_RE.search(buf_line) else 0
        read = int(READ_RE.search(buf_line).group(1)) if READ_RE.search(buf_line) else 0
        total_pages = hit + read

    scan_type = detect_scan_type(explain_text)
    return exec_ms, plan_ms, total_pages, scan_type


def run_explain_median(conn, query: str, runs: int = 3) -> Tuple[float, float, int, str, str]:
    # 1 lần warm-up để loại nhiễu cold-cache
    with conn.cursor() as cur:
        cur.execute(f"EXPLAIN (ANALYZE, BUFFERS) {query}")
        cur.fetchall()

    samples: List[Tuple[float, float, int, str, str]] = []
    for _ in range(runs):
        with conn.cursor() as cur:
            cur.execute(f"EXPLAIN (ANALYZE, BUFFERS) {query}")
            plan_text = "\n".join(row[0] for row in cur.fetchall())
        exec_ms, plan_ms, pages, scan_type = parse_explain_metrics(plan_text)
        samples.append((exec_ms, plan_ms, pages, scan_type, plan_text))

    samples.sort(key=lambda item: item[0])
    return samples[len(samples) // 2]


def main() -> int:
    parser = argparse.ArgumentParser(description="DailyMeal Index Benchmark with EXPLAIN (ANALYZE, BUFFERS)")
    parser.add_argument("--db", default="dailymeal_bench_100k", help="Database benchmark (mặc định: dailymeal_bench_100k)")
    parser.add_argument("--report", default=None, help="Đường dẫn file Markdown xuất báo cáo")
    args = parser.parse_args()

    cfg = load_db_config(args.db)
    conn = psycopg2.connect(**cfg)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    try:
        with conn.cursor() as cur:
            cur.execute("SELECT dish_type_id FROM dish_type ORDER BY dish_type_id LIMIT 1;")
            sample_dish_type = cur.fetchone()[0]
            cur.execute("SELECT cooking_method_id FROM cooking_method ORDER BY cooking_method_id LIMIT 1;")
            sample_method = cur.fetchone()[0]
            cur.execute("SELECT ingredient_id FROM ingredient ORDER BY ingredient_id LIMIT 1;")
            sample_ing = cur.fetchone()[0]

        benchmarks = [
            {
                "id": "Q1",
                "title": "Tìm kiếm tên món ăn mờ (`ILIKE '%cá hồi nướng mật ong%'`)",
                "table": "recipe",
                "index_names": ["idx_recipe_name_trgm"],
                "create_sql": [
                    "CREATE INDEX IF NOT EXISTS idx_recipe_name_trgm ON recipe USING gin (recipe_name gin_trgm_ops);"
                ],
                "query": """
                    SELECT recipe_id, recipe_name, cooking_time
                    FROM recipe
                    WHERE recipe_name ILIKE '%cá hồi nướng mật ong%'
                    LIMIT 20;
                """.strip(),
            },
            {
                "id": "Q2",
                "title": "Lọc công thức theo loại món, cách nấu và thời gian nấu (<= 25 phút)",
                "table": "recipe",
                "index_names": ["idx_recipe_dish_cooking", "idx_recipe_cooking_time"],
                "create_sql": [
                    "CREATE INDEX IF NOT EXISTS idx_recipe_dish_cooking ON recipe(dish_type_id, cooking_method_id);",
                    "CREATE INDEX IF NOT EXISTS idx_recipe_cooking_time ON recipe(cooking_time);",
                ],
                "query": f"""
                    SELECT recipe_id, recipe_name, cooking_time
                    FROM recipe
                    WHERE dish_type_id = {sample_dish_type}
                      AND cooking_method_id = {sample_method}
                      AND cooking_time <= 25
                    ORDER BY cooking_time ASC
                    LIMIT 20;
                """.strip(),
            },
            {
                "id": "Q3",
                "title": "Truy vấn lịch sử mâm cơm 14 ngày gần nhất của người dùng (chống lặp món)",
                "table": "meal_history",
                "index_names": ["idx_meal_history_user_date"],
                "create_sql": [
                    "CREATE INDEX IF NOT EXISTS idx_meal_history_user_date ON meal_history(user_id, cooked_at DESC);"
                ],
                "query": """
                    SELECT history_id, meal_name, cooked_at
                    FROM meal_history
                    WHERE user_id = 42
                      AND cooked_at >= TIMESTAMP '2026-12-15 00:00:00'
                    ORDER BY cooked_at DESC;
                """.strip(),
            },
            {
                "id": "Q4",
                "title": "Lấy kế hoạch thực đơn 7 ngày của người dùng theo ngày & bữa",
                "table": "meal_plan_item",
                "index_names": ["idx_meal_plan_user_date_meal"],
                "create_sql": [
                    "CREATE INDEX IF NOT EXISTS idx_meal_plan_user_date_meal ON meal_plan_item(user_id, plan_date, meal_type, sort_order);"
                ],
                "query": """
                    SELECT plan_item_id, plan_date, meal_type, recipe_id, dish_role, servings
                    FROM meal_plan_item
                    WHERE user_id = 42
                      AND plan_date BETWEEN DATE '2026-02-01' AND DATE '2026-02-07'
                    ORDER BY plan_date, meal_type, sort_order;
                """.strip(),
            },
            {
                "id": "Q5",
                "title": "Tìm các công thức sử dụng một nguyên liệu cụ thể (`recipe_ingredient`)",
                "table": "recipe_ingredient",
                "index_names": ["idx_recipe_ingredient_ingredient_id"],
                "create_sql": [
                    "CREATE INDEX IF NOT EXISTS idx_recipe_ingredient_ingredient_id ON recipe_ingredient(ingredient_id);"
                ],
                "query": f"""
                    SELECT recipe_id, quantity, unit
                    FROM recipe_ingredient
                    WHERE ingredient_id = {sample_ing};
                """.strip(),
            },
        ]

        print("=" * 90)
        print(f"  ĐO HIỆU NĂNG CHỈ MỤC TRƯỚC & SAU - EXPLAIN (ANALYZE, BUFFERS) [{args.db}]")
        print("=" * 90)

        results = []
        for bm in benchmarks:
            # 1. TRƯỚC KHI ĐÁNH CHỈ MỤC (DROP INDEX)
            with conn.cursor() as cur:
                for idx_name in bm["index_names"]:
                    cur.execute(f"DROP INDEX IF EXISTS {idx_name};")
                cur.execute(f"ANALYZE {bm['table']};")
            conn.commit()

            b_exec, b_plan, b_pages, b_scan, b_text = run_explain_median(conn, bm["query"])

            # 2. SAU KHI ĐÁNH CHỈ MỤC (CREATE INDEX)
            with conn.cursor() as cur:
                for create_stmt in bm["create_sql"]:
                    cur.execute(create_stmt)
                cur.execute(f"ANALYZE {bm['table']};")
            conn.commit()

            a_exec, a_plan, a_pages, a_scan, a_text = run_explain_median(conn, bm["query"])

            speedup = (b_exec / a_exec) if a_exec > 0 else 0.0
            buf_reduction = ((b_pages - a_pages) / b_pages * 100.0) if b_pages > 0 else 0.0

            print(
                f" [{bm['id']}] {b_scan:<18} -> {a_scan:<18} | "
                f"{b_exec:7.3f} ms -> {a_exec:6.3f} ms ({speedup:6.1f}x) | "
                f"Buffers: {b_pages:>5} -> {a_pages:>4} (-{buf_reduction:5.1f}%)"
            )

            results.append(
                {
                    **bm,
                    "before": {"exec_ms": b_exec, "plan_ms": b_plan, "pages": b_pages, "scan": b_scan, "text": b_text},
                    "after": {"exec_ms": a_exec, "plan_ms": a_plan, "pages": a_pages, "scan": a_scan, "text": a_text},
                    "speedup": speedup,
                    "buf_reduction": buf_reduction,
                }
            )

        print("=" * 90)

        if args.report:
            out = Path(args.report)
            out.parent.mkdir(parents=True, exist_ok=True)
            lines = [
                "# Minh chứng đo hiệu năng trước & sau đánh chỉ mục (`EXPLAIN (ANALYZE, BUFFERS)`)",
                "",
                f"- **Thời điểm đo:** `{now_str}`",
                f"- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), database `{args.db}` (100.000 dòng/bảng lõi, tổng 1.515.240 bản ghi)",
                "- **Phương pháp:** Chạy 1 lần warm-up + lấy trung vị (median) của 3 lần đo `EXPLAIN (ANALYZE, BUFFERS)` trước khi có chỉ mục (`DROP INDEX` + `ANALYZE`) và sau khi tạo chỉ mục (`CREATE INDEX` + `ANALYZE`).",
                "- **Script thực thi:** `database/benchmarks/05_benchmark_indexes.py`",
                "",
                "## 1. Bảng tổng hợp so sánh hiệu năng Trước & Sau khi đánh chỉ mục",
                "",
                "| Mã | Truy vấn nghiệp vụ | Chỉ mục sử dụng | Chiến lược quét (Trước → Sau) | Thời gian Trước (ms) | Thời gian Sau (ms) | Tăng tốc | Buffers (Trước → Sau) |",
                "|---|---|---|---|---:|---:|---:|---|",
            ]
            for r in results:
                idx_col = ", ".join(f"`{i}`" for i in r["index_names"])
                lines.append(
                    f"| `{r['id']}` | {r['title']} | {idx_col} | "
                    f"`{r['before']['scan']}` → `{r['after']['scan']}` | "
                    f"{r['before']['exec_ms']:.3f} | **{r['after']['exec_ms']:.3f}** | "
                    f"**{r['speedup']:.1f}x** | "
                    f"{r['before']['pages']:,} → **{r['after']['pages']:,}** (-{r['buf_reduction']:.1f}%) |"
                )

            lines.extend(["", "## 2. Chi tiết kế hoạch thực thi `EXPLAIN (ANALYZE, BUFFERS)`", ""])
            for r in results:
                lines.extend(
                    [
                        f"### {r['id']}: {r['title']}",
                        "",
                        "**Câu truy vấn:**",
                        "```sql",
                        r["query"],
                        "```",
                        "",
                        f"**Trước khi đánh chỉ mục (`{r['before']['scan']}` — {r['before']['exec_ms']:.3f} ms, {r['before']['pages']:,} buffers):**",
                        "```text",
                        r["before"]["text"],
                        "```",
                        "",
                        f"**Sau khi đánh chỉ mục (`{r['after']['scan']}` — {r['after']['exec_ms']:.3f} ms, {r['after']['pages']:,} buffers):**",
                        "```text",
                        r["after"]["text"],
                        "```",
                        "",
                    ]
                )

            lines.extend(
                [
                    "## 3. Lệnh tái lập",
                    "",
                    "```bash",
                    "python database/benchmarks/05_benchmark_indexes.py --report database/benchmarks/results/05_index_benchmark_explain.md",
                    "```",
                    "",
                ]
            )
            out.write_text("\n".join(lines), encoding="utf-8")
            print(f" Đã xuất báo cáo minh chứng tại: {out}")

        return 0
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
