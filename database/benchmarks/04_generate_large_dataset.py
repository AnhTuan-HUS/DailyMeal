"""
Script sinh bộ dữ liệu lớn (10.000 & 100.000 bản ghi) và thống kê số dòng 22 bảng cho DailyMeal.

Quy trình:
  1. Thu thập số dòng thực tế của đủ 22 bảng từ bộ Demo (`dailymeal_db`).
  2. Tạo DB benchmark riêng `dailymeal_bench_10k` và `dailymeal_bench_100k`:
     - Nạp schema từ `database/init.sql`.
     - Sao chép 9 bảng danh mục chuẩn (Master/RBAC data) từ `dailymeal_db` bằng PostgreSQL COPY.
     - Dùng `generate_series()` sinh dữ liệu tổng hợp quy mô 10.000 và 100.000 bản ghi cho các bảng tăng trưởng.
  3. Xuất bảng thống kê đối chiếu 22 bảng (Demo | 10.000 | 100.000), tổng bản ghi, dung lượng DB và thời gian sinh.
  4. Giữ lại `dailymeal_bench_100k` để phục vụ đo chỉ mục (Hạng mục 5) và dọn `dailymeal_bench_10k` (trừ khi truyền `--keep-10k`).

Cách dùng:
  python database/benchmarks/04_generate_large_dataset.py --report database/benchmarks/results/04_row_count_statistics.md
"""

from __future__ import annotations

import argparse
import io
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import psycopg2
from psycopg2 import sql as pg_sql

if sys.platform.startswith("win"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

BENCH_DIR = Path(__file__).resolve().parent
REPO_ROOT = BENCH_DIR.parent.parent
INIT_SQL_PATH = BENCH_DIR.parent / "init.sql"

ALL_22_TABLES = [
    "role",
    "permission",
    "role_permission",
    "users",
    "eating_profile",
    "profile_ingredient_restriction",
    "dish_type",
    "cooking_method",
    "nutrient",
    "ingredient",
    "ingredient_nutrient",
    "ingredient_unit_conversion",
    "recipe",
    "recipe_step",
    "recipe_ingredient",
    "available_ingredient",
    "shopping_list",
    "shopping_list_item",
    "meal_history",
    "meal_history_recipe",
    "favorite_recipe",
    "meal_plan_item",
]

MASTER_TABLES = [
    "role",
    "permission",
    "role_permission",
    "dish_type",
    "cooking_method",
    "nutrient",
    "ingredient",
    "ingredient_nutrient",
    "ingredient_unit_conversion",
]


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


def recreate_db(admin_cfg: Dict[str, object], dbname: str) -> None:
    conn = psycopg2.connect(**admin_cfg)
    conn.autocommit = True
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT pg_terminate_backend(pid)
                FROM pg_stat_activity
                WHERE datname = %s AND pid <> pg_backend_pid();
                """,
                (dbname,),
            )
            cur.execute(pg_sql.SQL("DROP DATABASE IF EXISTS {}").format(pg_sql.Identifier(dbname)))
            cur.execute(pg_sql.SQL("CREATE DATABASE {}").format(pg_sql.Identifier(dbname)))
    finally:
        conn.close()


def drop_db(admin_cfg: Dict[str, object], dbname: str) -> None:
    conn = psycopg2.connect(**admin_cfg)
    conn.autocommit = True
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT pg_terminate_backend(pid)
                FROM pg_stat_activity
                WHERE datname = %s AND pid <> pg_backend_pid();
                """,
                (dbname,),
            )
            cur.execute(pg_sql.SQL("DROP DATABASE IF EXISTS {}").format(pg_sql.Identifier(dbname)))
    finally:
        conn.close()


def collect_table_stats(cfg: Dict[str, object]) -> Tuple[Dict[str, int], str]:
    conn = psycopg2.connect(**cfg)
    try:
        counts: Dict[str, int] = {}
        with conn.cursor() as cur:
            for tbl in ALL_22_TABLES:
                cur.execute(pg_sql.SQL("SELECT COUNT(*) FROM {}").format(pg_sql.Identifier(tbl)))
                counts[tbl] = cur.fetchone()[0]
            cur.execute("SELECT pg_size_pretty(pg_database_size(current_database()));")
            db_size = cur.fetchone()[0]
        return counts, db_size
    finally:
        conn.close()


def copy_master_tables(src_cfg: Dict[str, object], dst_conn) -> None:
    src_conn = psycopg2.connect(**src_cfg)
    try:
        for tbl in MASTER_TABLES:
            with src_conn.cursor() as s_cur:
                s_cur.execute(
                    """
                    SELECT column_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = %s
                    ORDER BY ordinal_position;
                    """,
                    (tbl,),
                )
                cols = [r[0] for r in s_cur.fetchall()]
                col_list = ", ".join(cols)
                buf = io.StringIO()
                s_cur.copy_expert(f"COPY {tbl} ({col_list}) TO STDOUT", buf)
            buf.seek(0)
            with dst_conn.cursor() as d_cur:
                d_cur.copy_expert(f"COPY {tbl} ({col_list}) FROM STDIN", buf)
        dst_conn.commit()
    finally:
        src_conn.close()


def generate_synthetic_scale(dst_conn, scale: int) -> None:
    """
    Sinh dữ liệu quy mô `scale` (10_000 hoặc 100_000) bằng PostgreSQL generate_series().
    Đảm bảo toàn vẹn 100% khóa chính, khóa ngoại, UNIQUE và CHECK constraints.
    """
    with dst_conn.cursor() as cur:
        cur.execute("SELECT role_id FROM role ORDER BY role_id;")
        role_ids = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT dish_type_id FROM dish_type ORDER BY dish_type_id;")
        dish_type_ids = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT cooking_method_id FROM cooking_method ORDER BY cooking_method_id;")
        method_ids = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT ingredient_id FROM ingredient ORDER BY ingredient_id;")
        ing_ids = [r[0] for r in cur.fetchall()]

        # 1. USERS (scale dòng)
        cur.execute(
            """
            INSERT INTO users (user_id, email, password_hash, user_name, created_at, role_id)
            SELECT
                gs,
                'bench_user_' || gs || '@dailymeal.vn',
                '$2b$12$benchmark_hashed_password_placeholder',
                'Người dùng ' || gs,
                TIMESTAMP '2025-01-01 08:00:00' + ((gs %% 700) || ' days')::INTERVAL,
                (%s::INT[])[1 + (gs %% %s)]
            FROM generate_series(1, %s) AS gs;
            """,
            (role_ids, len(role_ids), scale),
        )

        # 2. EATING_PROFILE (scale dòng)
        cur.execute(
            """
            INSERT INTO eating_profile (profile_id, profile_name, birth_year, sex, activity_level, is_child, is_elderly, spice_level, user_id)
            SELECT
                gs,
                'Hồ sơ gia đình ' || gs,
                1955 + (gs %% 65),
                CASE WHEN gs %% 2 = 0 THEN 'MALE' ELSE 'FEMALE' END,
                (ARRAY['LIGHT', 'MODERATE', 'HEAVY'])[1 + (gs %% 3)],
                (gs %% 10 = 0),
                (gs %% 12 = 0),
                gs %% 6,
                gs
            FROM generate_series(1, %s) AS gs;
            """,
            (scale,),
        )

        # 3. PROFILE_INGREDIENT_RESTRICTION (scale dòng)
        cur.execute(
            """
            INSERT INTO profile_ingredient_restriction (profile_id, ingredient_id, restriction_type)
            SELECT
                gs,
                (%s::INT[])[1 + (gs %% %s)],
                (ARRAY['ALLERGY', 'CANNOT_EAT', 'DISLIKE'])[1 + (gs %% 3)]
            FROM generate_series(1, %s) AS gs;
            """,
            (ing_ids, len(ing_ids), scale),
        )

        # 4. RECIPE (scale dòng - đa dạng tên món Việt + có nhóm từ khóa hiếm ~0.5% để benchmark GIN pg_trgm)
        cur.execute(
            """
            INSERT INTO recipe (recipe_id, recipe_name, description, instructions, cooking_time, servings, dish_type_id, cooking_method_id)
            SELECT
                gs,
                CASE
                    WHEN gs %% 200 = 0 THEN 'Cá hồi nướng mật ong thảo mộc #' || gs
                    ELSE (ARRAY[
                        'Thịt kho tàu',
                        'Canh chua cá lóc',
                        'Gà chiên nước mắm',
                        'Rau muống xào tỏi',
                        'Bò lúc lắc tiêu đen',
                        'Trứng đúc thịt bằm',
                        'Tôm rim mặn ngọt',
                        'Đậu hũ sốt cà chua',
                        'Sườn xào chua ngọt',
                        'Canh bí đỏ nấu tôm'
                    ])[1 + (gs %% 10)] || ' đặc biệt #' || gs
                END,
                'Mô tả công thức chuẩn vị cơm nhà số ' || gs,
                'Bước 1: Sơ chế nguyên liệu. Bước 2: Chế biến và nêm nếm vừa ăn.',
                10 + (gs %% 110),
                1 + (gs %% 6),
                (%s::INT[])[1 + (gs %% %s)],
                (%s::INT[])[1 + ((gs / 3) %% %s)]
            FROM generate_series(1, %s) AS gs;
            """,
            (dish_type_ids, len(dish_type_ids), method_ids, len(method_ids), scale),
        )

        # 5. RECIPE_STEP (scale dòng)
        cur.execute(
            """
            INSERT INTO recipe_step (recipe_id, step_number, instruction_text)
            SELECT
                gs,
                1,
                'Sơ chế và nấu món #' || gs || ' theo đúng định lượng tiêu chuẩn.'
            FROM generate_series(1, %s) AS gs;
            """,
            (scale,),
        )

        # 6. RECIPE_INGREDIENT (2 * scale dòng, 2 nguyên liệu khác nhau mỗi món)
        cur.execute(
            """
            INSERT INTO recipe_ingredient (recipe_id, ingredient_id, quantity, unit)
            SELECT
                r,
                (%s::INT[])[1 + ((r + k * 37) %% %s)],
                50 + ((r + k * 15) %% 450),
                'g'
            FROM generate_series(1, %s) AS r
            CROSS JOIN generate_series(0, 1) AS k;
            """,
            (ing_ids, len(ing_ids), scale),
        )

        # 7. AVAILABLE_INGREDIENT (scale dòng)
        cur.execute(
            """
            INSERT INTO available_ingredient (user_id, ingredient_id, quantity, unit, expiry_date)
            SELECT
                gs,
                (%s::INT[])[1 + (gs %% %s)],
                100 + (gs %% 900),
                'g',
                TIMESTAMP '2027-01-01 00:00:00' + ((gs %% 60) || ' days')::INTERVAL
            FROM generate_series(1, %s) AS gs;
            """,
            (ing_ids, len(ing_ids), scale),
        )

        # 8. SHOPPING_LIST (scale dòng)
        cur.execute(
            """
            INSERT INTO shopping_list (shopping_list_id, list_name, created_at, user_id)
            SELECT
                gs,
                'Danh sách đi chợ #' || gs,
                TIMESTAMP '2026-06-01 07:00:00' + ((gs %% 210) || ' days')::INTERVAL,
                gs
            FROM generate_series(1, %s) AS gs;
            """,
            (scale,),
        )

        # 9. SHOPPING_LIST_ITEM (2 * scale dòng)
        cur.execute(
            """
            INSERT INTO shopping_list_item (shopping_list_id, ingredient_id, quantity, unit, is_purchased, is_added_to_fridge)
            SELECT
                s,
                (%s::INT[])[1 + ((s + k * 29) %% %s)],
                100 + ((s + k * 25) %% 500),
                'g',
                (k = 0),
                FALSE
            FROM generate_series(1, %s) AS s
            CROSS JOIN generate_series(0, 1) AS k;
            """,
            (ing_ids, len(ing_ids), scale),
        )

        # 10. MEAL_HISTORY (scale dòng, phân bổ trên 1000 user đầu để mỗi user có ~10-100 lịch sử phục vụ benchmark index)
        user_bucket = min(scale, 1000)
        cur.execute(
            """
            INSERT INTO meal_history (history_id, meal_name, cooked_at, user_id)
            SELECT
                gs,
                'Mâm cơm gia đình #' || gs,
                TIMESTAMP '2026-01-01 18:00:00' + ((gs %% 365) || ' days')::INTERVAL + ((gs %% 60) || ' minutes')::INTERVAL,
                1 + ((gs - 1) %% %s)
            FROM generate_series(1, %s) AS gs;
            """,
            (user_bucket, scale),
        )

        # 11. MEAL_HISTORY_RECIPE (scale dòng)
        cur.execute(
            """
            INSERT INTO meal_history_recipe (history_id, recipe_id)
            SELECT gs, gs
            FROM generate_series(1, %s) AS gs;
            """,
            (scale,),
        )

        # 12. FAVORITE_RECIPE (scale dòng)
        cur.execute(
            """
            INSERT INTO favorite_recipe (user_id, recipe_id, created_at)
            SELECT
                1 + ((gs - 1) %% %s),
                gs,
                TIMESTAMP '2026-01-01 12:00:00' + ((gs %% 365) || ' days')::INTERVAL
            FROM generate_series(1, %s) AS gs;
            """,
            (user_bucket, scale),
        )

        # 13. MEAL_PLAN_ITEM (scale dòng, mỗi user trong 1000 user đầu có nhiều ngày/bữa)
        cur.execute(
            """
            INSERT INTO meal_plan_item (user_id, plan_date, meal_type, recipe_id, dish_role, servings, sort_order)
            SELECT
                1 + ((gs - 1) %% %s),
                DATE '2026-01-01' + (((gs - 1) / %s) %% 365),
                (ARRAY['breakfast', 'lunch', 'dinner'])[1 + (gs %% 3)],
                gs,
                (ARRAY['main', 'soup', 'side', 'breakfast'])[1 + (gs %% 4)],
                1 + (gs %% 6),
                gs %% 4
            FROM generate_series(1, %s) AS gs;
            """,
            (user_bucket, user_bucket, scale),
        )

        cur.execute("ANALYZE;")
    dst_conn.commit()


def build_benchmark_db(admin_cfg: Dict[str, object], demo_cfg: Dict[str, object], dbname: str, scale: int) -> Tuple[Dict[str, int], str, float]:
    t0 = time.perf_counter()
    recreate_db(admin_cfg, dbname)
    dst_cfg = load_db_config(dbname)
    dst_conn = psycopg2.connect(**dst_cfg)
    try:
        with dst_conn.cursor() as cur:
            cur.execute(INIT_SQL_PATH.read_text(encoding="utf-8"))
        dst_conn.commit()
        copy_master_tables(demo_cfg, dst_conn)
        generate_synthetic_scale(dst_conn, scale)
    finally:
        dst_conn.close()

    elapsed = time.perf_counter() - t0
    counts, db_size = collect_table_stats(dst_cfg)
    return counts, db_size, elapsed


def main() -> int:
    parser = argparse.ArgumentParser(description="DailyMeal Large Dataset Generator & Row Statistics")
    parser.add_argument("--report", default=None, help="Đường dẫn file Markdown xuất bảng thống kê")
    parser.add_argument("--keep-10k", action="store_true", help="Giữ lại DB dailymeal_bench_10k sau khi thống kê")
    parser.add_argument("--drop-100k", action="store_true", help="Xóa DB dailymeal_bench_100k sau khi thống kê")
    args = parser.parse_args()

    admin_cfg = load_db_config("postgres")
    demo_cfg = load_db_config()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    print("=" * 80)
    print("  SINH BỘ DỮ LIỆU LỚN (10.000 / 100.000) & THỐNG KÊ SỐ DÒNG 22 BẢNG")
    print("=" * 80)

    print(" [1/3] Thu thập thống kê bộ dữ liệu Demo (dailymeal_db)...")
    demo_counts, demo_size = collect_table_stats(demo_cfg)
    demo_total = sum(demo_counts.values())
    print(f"       -> Tổng: {demo_total:,} dòng | Dung lượng: {demo_size}")

    print(" [2/3] Sinh bộ dữ liệu 10.000 bản ghi (dailymeal_bench_10k)...")
    c10k, size_10k, t10k = build_benchmark_db(admin_cfg, demo_cfg, "dailymeal_bench_10k", 10_000)
    total_10k = sum(c10k.values())
    print(f"       -> Tổng: {total_10k:,} dòng | Dung lượng: {size_10k} | Thời gian: {t10k:.2f}s")

    print(" [3/3] Sinh bộ dữ liệu 100.000 bản ghi (dailymeal_bench_100k)...")
    c100k, size_100k, t100k = build_benchmark_db(admin_cfg, demo_cfg, "dailymeal_bench_100k", 100_000)
    total_100k = sum(c100k.values())
    print(f"       -> Tổng: {total_100k:,} dòng | Dung lượng: {size_100k} | Thời gian: {t100k:.2f}s")

    if not args.keep_10k:
        drop_db(admin_cfg, "dailymeal_bench_10k")
    if args.drop_100k:
        drop_db(admin_cfg, "dailymeal_bench_100k")

    print("\n" + f"{'STT':<4} {'TÊN BẢNG':<34} {'DEMO':>10} {'MỐC 10.000':>12} {'MỐC 100.000':>13}")
    print("-" * 77)
    for idx, tbl in enumerate(ALL_22_TABLES, start=1):
        print(f"{idx:<4} {tbl:<34} {demo_counts[tbl]:>10,} {c10k[tbl]:>12,} {c100k[tbl]:>13,}")
    print("-" * 77)
    print(f"{'':<4} {'TỔNG CỘNG (22 BẢNG)':<34} {demo_total:>10,} {total_10k:>12,} {total_100k:>13,}")
    print("=" * 80)

    if args.report:
        out = Path(args.report)
        out.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            "# Minh chứng thống kê số dòng 22 bảng (Demo & Bộ dữ liệu lớn 10.000 / 100.000)",
            "",
            f"- **Thời điểm chạy:** `{now_str}`",
            "- **Môi trường:** PostgreSQL 16 (`dailymeal-db`)",
            "- **Script sinh dữ liệu & thống kê:** `database/benchmarks/04_generate_large_dataset.py`",
            "",
            "## 1. Tổng quan quy mô & dung lượng",
            "",
            "| Bộ dữ liệu | Database | Tổng số bản ghi (22 bảng) | Dung lượng DB | Thời gian sinh dữ liệu |",
            "|---|---|---:|---:|---:|",
            f"| **Bộ Demo (Thực tế)** | `dailymeal_db` | **{demo_total:,}** | {demo_size} | Dữ liệu seed chuẩn |",
            f"| **Bộ lớn mốc 10.000** | `dailymeal_bench_10k` | **{total_10k:,}** | {size_10k} | {t10k:.2f}s |",
            f"| **Bộ lớn mốc 100.000** | `dailymeal_bench_100k` | **{total_100k:,}** | {size_100k} | {t100k:.2f}s |",
            "",
            "## 2. Thống kê số dòng chi tiết từng bảng (22/22 bảng)",
            "",
            "| STT | Tên bảng | Nhóm bảng | Bộ Demo | Bộ 10.000 | Bộ 100.000 |",
            "|---:|---|---|---:|---:|---:|",
        ]
        master_set = set(MASTER_TABLES)
        for idx, tbl in enumerate(ALL_22_TABLES, start=1):
            group = "Danh mục chuẩn (Master/RBAC)" if tbl in master_set else "Nghiệp vụ / Tăng trưởng"
            lines.append(
                f"| {idx} | `{tbl}` | {group} | {demo_counts[tbl]:,} | {c10k[tbl]:,} | {c100k[tbl]:,} |"
            )

        lines.extend(
            [
                f"| **Tổng** | **22 bảng** | | **{demo_total:,}** | **{total_10k:,}** | **{total_100k:,}** |",
                "",
                "## 3. Lệnh tái lập",
                "",
                "```bash",
                "python database/benchmarks/04_generate_large_dataset.py --report database/benchmarks/results/04_row_count_statistics.md",
                "```",
                "",
            ]
        )
        out.write_text("\n".join(lines), encoding="utf-8")
        print(f" Đã xuất báo cáo minh chứng tại: {out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
