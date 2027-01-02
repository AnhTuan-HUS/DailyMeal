"""
Kiểm chứng quy trình Sao lưu & Khôi phục (Backup & Restore) cho DailyMeal (PostgreSQL 16).

Quy trình tự động trên container `dailymeal-db`:
  1. Sao lưu (Backup): `pg_dump -Fc` xuất file nén custom format, đo thời gian, dung lượng và SHA-256.
  2. Tạo môi trường khôi phục thử nghiệm: tạo mới database sạch `dailymeal_restore_test`.
  3. Khôi phục (Restore): `pg_restore --no-owner --exit-on-error`, đo thời gian khôi phục.
  4. Đối chiếu toàn vẹn 100%: so sánh số dòng 22/22 bảng, số chỉ mục, số ràng buộc và tổng kiểm tra dữ liệu
     giữa `dailymeal_db` (gốc) và `dailymeal_restore_test` (sau khôi phục).
  5. Dọn dẹp DB tạm và file dump tạm trong container sau khi hoàn tất kiểm chứng.

Cách dùng:
  python database/benchmarks/06_backup_restore_verify.py --report database/benchmarks/results/06_backup_restore_verification.md
"""

from __future__ import annotations

import argparse
import os
import subprocess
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


def run_docker_cmd(container: str, password: str, args: List[str]) -> str:
    cmd = ["docker", "exec", "-e", f"PGPASSWORD={password}", container, *args]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"Lệnh thất bại ({' '.join(args)}): {proc.stderr.strip()}")
    return proc.stdout.strip()


def inspect_db_snapshot(cfg: Dict[str, object]) -> Dict[str, object]:
    conn = psycopg2.connect(**cfg)
    try:
        counts: Dict[str, int] = {}
        with conn.cursor() as cur:
            for tbl in ALL_22_TABLES:
                cur.execute(pg_sql.SQL("SELECT COUNT(*) FROM {}").format(pg_sql.Identifier(tbl)))
                counts[tbl] = cur.fetchone()[0]

            cur.execute(
                """
                SELECT COUNT(*) FROM information_schema.tables
                WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
                """
            )
            table_count = cur.fetchone()[0]

            cur.execute("SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'public';")
            index_count = cur.fetchone()[0]

            cur.execute(
                """
                SELECT COUNT(*) FROM information_schema.table_constraints
                WHERE table_schema = 'public';
                """
            )
            constraint_count = cur.fetchone()[0]

            cur.execute("SELECT COALESCE(SUM(price_per_100g), 0) FROM ingredient;")
            price_sum = str(cur.fetchone()[0])

            cur.execute("SELECT pg_size_pretty(pg_database_size(current_database()));")
            db_size = cur.fetchone()[0]

        return {
            "counts": counts,
            "total_rows": sum(counts.values()),
            "table_count": table_count,
            "index_count": index_count,
            "constraint_count": constraint_count,
            "price_sum": price_sum,
            "db_size": db_size,
        }
    finally:
        conn.close()


def format_bytes(num_bytes: int) -> str:
    if num_bytes >= 1024 * 1024:
        return f"{num_bytes / (1024 * 1024):.2f} MB ({num_bytes:,} bytes)"
    if num_bytes >= 1024:
        return f"{num_bytes / 1024:.2f} KB ({num_bytes:,} bytes)"
    return f"{num_bytes} bytes"


def main() -> int:
    parser = argparse.ArgumentParser(description="DailyMeal Backup & Restore Verification")
    parser.add_argument("--container", default="dailymeal-db", help="Tên Docker container PostgreSQL")
    parser.add_argument("--report", default=None, help="Đường dẫn file Markdown xuất báo cáo")
    parser.add_argument("--keep-restore-db", action="store_true", help="Giữ lại DB dailymeal_restore_test sau khi kiểm chứng")
    args = parser.parse_args()

    src_cfg = load_db_config()
    admin_cfg = load_db_config("postgres")
    restore_db = "dailymeal_restore_test"
    restore_cfg = load_db_config(restore_db)
    dump_path = "/tmp/dailymeal_backup_verify.dump"
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    print("=" * 78)
    print("  KIỂM CHỨNG QUY TRÌNH SAO LƯU & KHÔI PHỤC (BACKUP & RESTORE)")
    print("=" * 78)

    src_snap = inspect_db_snapshot(src_cfg)
    print(f" [1/4] Snapshot DB gốc `{src_cfg['dbname']}`: {src_snap['table_count']} bảng, {src_snap['total_rows']:,} dòng ({src_snap['db_size']})")

    try:
        # Bước 2: Backup bằng pg_dump -Fc
        t0 = time.perf_counter()
        run_docker_cmd(
            args.container,
            str(src_cfg["password"]),
            [
                "pg_dump",
                "-U",
                str(src_cfg["user"]),
                "-d",
                str(src_cfg["dbname"]),
                "-Fc",
                "-f",
                dump_path,
            ],
        )
        backup_sec = time.perf_counter() - t0

        size_bytes = int(
            run_docker_cmd(args.container, str(src_cfg["password"]), ["stat", "-c", "%s", dump_path])
        )
        sha256_out = run_docker_cmd(
            args.container, str(src_cfg["password"]), ["sha256sum", dump_path]
        ).split()[0]
        print(f" [2/4] Backup (`pg_dump -Fc`) thành công trong {backup_sec:.2f}s | Dung lượng: {format_bytes(size_bytes)} | SHA-256: {sha256_out[:16]}...")

        # Bước 3: Tạo DB thử nghiệm sạch & Restore bằng pg_restore
        recreate_db(admin_cfg, restore_db)
        t1 = time.perf_counter()
        run_docker_cmd(
            args.container,
            str(src_cfg["password"]),
            [
                "pg_restore",
                "-U",
                str(src_cfg["user"]),
                "-d",
                restore_db,
                "--no-owner",
                "--exit-on-error",
                dump_path,
            ],
        )
        restore_sec = time.perf_counter() - t1
        print(f" [3/4] Restore (`pg_restore`) vào `{restore_db}` thành công trong {restore_sec:.2f}s")

        # Bước 4: Đối chiếu toàn vẹn 100%
        dst_snap = inspect_db_snapshot(restore_cfg)
        mismatches = [
            tbl for tbl in ALL_22_TABLES if src_snap["counts"][tbl] != dst_snap["counts"][tbl]
        ]

        checks = [
            ("Số lượng bảng (BASE TABLE)", str(src_snap["table_count"]), str(dst_snap["table_count"]), src_snap["table_count"] == dst_snap["table_count"]),
            ("Tổng số bản ghi (22 bảng)", f"{src_snap['total_rows']:,}", f"{dst_snap['total_rows']:,}", src_snap["total_rows"] == dst_snap["total_rows"] and len(mismatches) == 0),
            ("Số lượng chỉ mục (Indexes)", str(src_snap["index_count"]), str(dst_snap["index_count"]), src_snap["index_count"] == dst_snap["index_count"]),
            ("Số lượng ràng buộc (Constraints)", str(src_snap["constraint_count"]), str(dst_snap["constraint_count"]), src_snap["constraint_count"] == dst_snap["constraint_count"]),
            ("Tổng kiểm tra `SUM(ingredient.price_per_100g)`", str(src_snap["price_sum"]), str(dst_snap["price_sum"]), src_snap["price_sum"] == dst_snap["price_sum"]),
        ]

        all_pass = all(c[3] for c in checks)
        print(" [4/4] Kết quả đối chiếu toàn vẹn giữa DB gốc và DB khôi phục:")
        for label, v_src, v_dst, ok in checks:
            print(f"       [{'PASS' if ok else 'FAIL'}] {label:<46}: Gốc={v_src} | Restore={v_dst}")

    finally:
        # Dọn file dump tạm trong container và DB thử nghiệm
        try:
            run_docker_cmd(args.container, str(src_cfg["password"]), ["rm", "-f", dump_path])
        except Exception:
            pass
        if not args.keep_restore_db:
            drop_db(admin_cfg, restore_db)

    print("=" * 78)
    print(f" KẾT LUẬN: {'SAO LƯU & KHÔI PHỤC KHỚP 100% (PASS)' if all_pass else 'CÓ SAI LỆCH SAU KHÔI PHỤC (FAIL)'}")
    print("=" * 78)

    if args.report:
        out = Path(args.report)
        out.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            "# Minh chứng kiểm chứng: Quy trình Sao lưu & Khôi phục (Backup & Restore)",
            "",
            f"- **Thời điểm kiểm chứng:** `{now_str}`",
            f"- **Môi trường:** PostgreSQL 16 (`{args.container}`)",
            f"- **Database gốc:** `{src_cfg['dbname']}` ({src_snap['db_size']})",
            f"- **Database thử nghiệm khôi phục:** `{restore_db}` (tạo sạch từ đầu rồi xóa sau khi đối chiếu)",
            "- **Script thực thi:** `database/benchmarks/06_backup_restore_verify.py`",
            f"- **Kết luận chung:** **{'PASS (Khớp 100% 22/22 bảng, chỉ mục & ràng buộc)' if all_pass else 'FAIL'}**",
            "",
            "## 1. Thông số thực thi Sao lưu & Khôi phục",
            "",
            "| Bước | Công cụ / Lệnh chính | Thời gian | Kết quả |",
            "|---|---|---:|---|",
            f"| **1. Sao lưu (Backup)** | `pg_dump -U {src_cfg['user']} -d {src_cfg['dbname']} -Fc -f backup.dump` | **{backup_sec:.2f}s** | File nén `{format_bytes(size_bytes)}`, SHA-256: `{sha256_out[:16]}...` |",
            f"| **2. Khôi phục (Restore)** | `pg_restore -U {src_cfg['user']} -d {restore_db} --no-owner --exit-on-error backup.dump` | **{restore_sec:.2f}s** | Khôi phục thành công, 0 lỗi |",
            "",
            "## 2. Kết quả đối chiếu toàn vẹn tổng thể",
            "",
            "| Tiêu chí đối chiếu | DB gốc (`dailymeal_db`) | DB sau khôi phục (`dailymeal_restore_test`) | Trạng thái |",
            "|---|---:|---:|---|",
        ]
        for label, v_src, v_dst, ok in checks:
            lines.append(f"| {label} | `{v_src}` | `{v_dst}` | **{'PASS' if ok else 'FAIL'}** |")

        lines.extend(
            [
                "",
                "## 3. Đối chiếu số dòng chi tiết 22/22 bảng",
                "",
                "| STT | Tên bảng | DB gốc | DB sau khôi phục | Khớp |",
                "|---:|---|---:|---:|---|",
            ]
        )
        for idx, tbl in enumerate(ALL_22_TABLES, start=1):
            c_src = src_snap["counts"][tbl]
            c_dst = dst_snap["counts"][tbl]
            lines.append(f"| {idx} | `{tbl}` | {c_src:,} | {c_dst:,} | **{'PASS' if c_src == c_dst else 'FAIL'}** |")

        lines.extend(
            [
                f"| **Tổng** | **22 bảng** | **{src_snap['total_rows']:,}** | **{dst_snap['total_rows']:,}** | **{'PASS' if all_pass else 'FAIL'}** |",
                "",
                "## 4. Lệnh tái lập kiểm chứng",
                "",
                "```bash",
                "python database/benchmarks/06_backup_restore_verify.py --report database/benchmarks/results/06_backup_restore_verification.md",
                "```",
                "",
            ]
        )
        out.write_text("\n".join(lines), encoding="utf-8")
        print(f" Đã xuất báo cáo minh chứng tại: {out}")

    return 0 if all_pass else 1


if __name__ == "__main__":
    raise SystemExit(main())
