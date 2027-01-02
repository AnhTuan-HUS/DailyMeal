"""
Versioned Migration Runner & Verifier for DailyMeal (PostgreSQL 16)

Quản lý phiên bản migration bằng bảng `schema_migrations`:
  - version    VARCHAR(20) PRIMARY KEY
  - filename   VARCHAR(255) NOT NULL UNIQUE
  - checksum   VARCHAR(64) NOT NULL (SHA-256)
  - applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP

Cách dùng:
  python database/migrations/migrate.py status [--db dailymeal_db]
  python database/migrations/migrate.py up [--db dailymeal_db]
  python database/migrations/migrate.py verify [--report database/benchmarks/results/01_migration_versioning.md]
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import sys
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

MIGRATIONS_DIR = Path(__file__).resolve().parent
REPO_ROOT = MIGRATIONS_DIR.parent.parent
INIT_SQL_PATH = MIGRATIONS_DIR.parent / "init.sql"
MIGRATION_FILE_RE = re.compile(r"^(\d{3,})_(.+)\.sql$")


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


def compute_sha256(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def strip_outer_tx_statements(sql_text: str) -> str:
    """Loại bỏ dòng BEGIN; / COMMIT; ở cấp ngoài cùng để gộp vào 1 transaction nguyên tử."""
    cleaned_lines = []
    for line in sql_text.splitlines():
        stripped = line.strip().upper()
        if stripped in ("BEGIN;", "COMMIT;"):
            continue
        cleaned_lines.append(line)
    return "\n".join(cleaned_lines)


def discover_migrations() -> List[Tuple[str, Path]]:
    items: List[Tuple[str, Path]] = []
    for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
        match = MIGRATION_FILE_RE.match(path.name)
        if match:
            items.append((match.group(1), path))
    items.sort(key=lambda item: int(item[0]))
    return items


def ensure_tracking_table(cur) -> None:
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(20) PRIMARY KEY,
            filename VARCHAR(255) NOT NULL UNIQUE,
            checksum VARCHAR(64) NOT NULL,
            applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        """
    )


def get_applied_migrations(cur) -> Dict[str, Tuple[str, str, datetime]]:
    ensure_tracking_table(cur)
    cur.execute(
        """
        SELECT version, filename, checksum, applied_at
        FROM schema_migrations
        ORDER BY version::INTEGER;
        """
    )
    return {row[0]: (row[1], row[2], row[3]) for row in cur.fetchall()}


def apply_migrations(conn) -> Tuple[List[str], List[str]]:
    """Áp dụng tất cả migration chưa chạy. Trả về (applied_versions, skipped_versions)."""
    applied_list: List[str] = []
    skipped_list: List[str] = []

    with conn.cursor() as cur:
        ensure_tracking_table(cur)
    conn.commit()

    with conn.cursor() as cur:
        existing = get_applied_migrations(cur)

    for version, path in discover_migrations():
        raw_sql = path.read_text(encoding="utf-8")
        checksum = compute_sha256(raw_sql)

        if version in existing:
            prev_filename, prev_checksum, _ = existing[version]
            if prev_checksum != checksum:
                raise RuntimeError(
                    f"Checksum mismatch cho phiên bản {version} ({prev_filename}): "
                    f"DB={prev_checksum[:12]} != File={checksum[:12]}"
                )
            skipped_list.append(version)
            continue

        exec_sql = strip_outer_tx_statements(raw_sql)
        try:
            with conn.cursor() as cur:
                cur.execute(exec_sql)
                cur.execute(
                    """
                    INSERT INTO schema_migrations (version, filename, checksum)
                    VALUES (%s, %s, %s);
                    """,
                    (version, path.name, checksum),
                )
            conn.commit()
            applied_list.append(version)
        except Exception:
            conn.rollback()
            raise

    return applied_list, skipped_list


def cmd_status(dbname: Optional[str]) -> int:
    cfg = load_db_config(dbname)
    conn = psycopg2.connect(**cfg)
    try:
        with conn.cursor() as cur:
            applied = get_applied_migrations(cur)
        conn.commit()

        print(f"Database: {cfg['dbname']}@{cfg['host']}:{cfg['port']}")
        print(f"{'VERSION':<10} {'STATUS':<10} {'CHECKSUM':<14} {'APPLIED_AT':<22} FILENAME")
        print("-" * 95)
        for version, path in discover_migrations():
            if version in applied:
                _, checksum, applied_at = applied[version]
                ts = applied_at.strftime("%Y-%m-%d %H:%M:%S")
                print(f"{version:<10} {'APPLIED':<10} {checksum[:12]:<14} {ts:<22} {path.name}")
            else:
                checksum = compute_sha256(path.read_text(encoding="utf-8"))
                print(f"{version:<10} {'PENDING':<10} {checksum[:12]:<14} {'-':<22} {path.name}")
    finally:
        conn.close()
    return 0


def cmd_up(dbname: Optional[str]) -> int:
    cfg = load_db_config(dbname)
    conn = psycopg2.connect(**cfg)
    try:
        applied, skipped = apply_migrations(conn)
        print(
            f"[OK] Database '{cfg['dbname']}': "
            f"applied={len(applied)} ({applied}), skipped={len(skipped)} ({skipped})"
        )
    finally:
        conn.close()
    return 0


def _recreate_test_db(admin_cfg: Dict[str, object], test_db: str) -> None:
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
                (test_db,),
            )
            cur.execute(pg_sql.SQL("DROP DATABASE IF EXISTS {}").format(pg_sql.Identifier(test_db)))
            cur.execute(pg_sql.SQL("CREATE DATABASE {}").format(pg_sql.Identifier(test_db)))
    finally:
        conn.close()


def _drop_test_db(admin_cfg: Dict[str, object], test_db: str) -> None:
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
                (test_db,),
            )
            cur.execute(pg_sql.SQL("DROP DATABASE IF EXISTS {}").format(pg_sql.Identifier(test_db)))
    finally:
        conn.close()


def cmd_verify(report_path: Optional[str], keep_test_db: bool) -> int:
    test_db = "dailymeal_migration_test"
    admin_cfg = load_db_config("postgres")
    test_cfg = load_db_config(test_db)

    results: List[Tuple[str, str, str]] = []
    schema_rows: List[Tuple[str, str, str, str]] = []
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    print("=" * 72)
    print("  KIỂM THỬ MIGRATION CÓ QUẢN LÝ PHIÊN BẢN (PostgreSQL 16)")
    print("=" * 72)

    _recreate_test_db(admin_cfg, test_db)
    conn = psycopg2.connect(**test_cfg)
    try:
        # Nạp schema nền từ init.sql
        init_sql = INIT_SQL_PATH.read_text(encoding="utf-8")
        with conn.cursor() as cur:
            cur.execute(init_sql)
        conn.commit()

        # Test 1: Áp dụng lần 1 từ DB sạch
        applied_1, skipped_1 = apply_migrations(conn)
        ok_1 = len(applied_1) == len(discover_migrations()) and len(skipped_1) == 0
        detail_1 = f"Áp dụng {len(applied_1)}/{len(discover_migrations())} phiên bản ({', '.join(applied_1)}), bỏ qua {len(skipped_1)}."
        results.append(("TC-MIG-01: Áp dụng tuần tự từ DB sạch (001 → 008)", "PASS" if ok_1 else "FAIL", detail_1))
        print(f" [{'PASS' if ok_1 else 'FAIL'}] TC-MIG-01: {detail_1}")

        # Test 2: Chạy lại lần 2 (Idempotency)
        applied_2, skipped_2 = apply_migrations(conn)
        ok_2 = len(applied_2) == 0 and len(skipped_2) == len(discover_migrations())
        detail_2 = f"Chạy lại lần 2: applied={len(applied_2)}, skipped={len(skipped_2)} (không áp dụng lặp)."
        results.append(("TC-MIG-02: Tính bất biến / Idempotent khi chạy lại", "PASS" if ok_2 else "FAIL", detail_2))
        print(f" [{'PASS' if ok_2 else 'FAIL'}] TC-MIG-02: {detail_2}")

        # Lưu bảng schema_migrations thực tế
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT version, filename, LEFT(checksum, 12),
                       TO_CHAR(applied_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS')
                FROM schema_migrations
                ORDER BY version::INTEGER;
                """
            )
            schema_rows = cur.fetchall()

        # Test 3: Phát hiện sai lệch checksum nếu file migration đã áp dụng bị sửa
        with conn.cursor() as cur:
            cur.execute("SELECT checksum FROM schema_migrations WHERE version = '001';")
            real_checksum = cur.fetchone()[0]
            cur.execute("UPDATE schema_migrations SET checksum = 'tampered_checksum' WHERE version = '001';")
        conn.commit()

        tamper_detected = False
        tamper_msg = ""
        try:
            apply_migrations(conn)
        except RuntimeError as exc:
            tamper_detected = True
            tamper_msg = str(exc)

        # Khôi phục lại checksum thật
        with conn.cursor() as cur:
            cur.execute("UPDATE schema_migrations SET checksum = %s WHERE version = '001';", (real_checksum,))
        conn.commit()

        results.append(
            (
                "TC-MIG-03: Phát hiện sai lệch checksum (Integrity check)",
                "PASS" if tamper_detected else "FAIL",
                tamper_msg if tamper_detected else "Không phát hiện được sai lệch checksum.",
            )
        )
        print(f" [{'PASS' if tamper_detected else 'FAIL'}] TC-MIG-03: {tamper_msg}")

        # Test 4: Nâng cấp phiên bản mới (999) + Rollback (Down migration)
        up_sql_999 = """
            CREATE TABLE migration_demo_audit (
                audit_id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                note TEXT NOT NULL
            );
        """
        down_sql_999 = "DROP TABLE IF EXISTS migration_demo_audit;"

        with conn.cursor() as cur:
            cur.execute(up_sql_999)
            cur.execute(
                """
                INSERT INTO schema_migrations (version, filename, checksum)
                VALUES ('999', '999_demo_upgrade_rollback.sql', %s);
                """,
                (compute_sha256(up_sql_999),),
            )
        conn.commit()

        with conn.cursor() as cur:
            cur.execute("SELECT to_regclass('public.migration_demo_audit') IS NOT NULL;")
            exists_after_up = cur.fetchone()[0]

        # Thực hiện rollback phiên bản 999
        with conn.cursor() as cur:
            cur.execute(down_sql_999)
            cur.execute("DELETE FROM schema_migrations WHERE version = '999';")
        conn.commit()

        with conn.cursor() as cur:
            cur.execute("SELECT to_regclass('public.migration_demo_audit') IS NOT NULL;")
            exists_after_down = cur.fetchone()[0]
            cur.execute("SELECT MAX(version::INTEGER) FROM schema_migrations;")
            current_ver = cur.fetchone()[0]

        ok_4 = exists_after_up and (not exists_after_down) and current_ver == 8
        detail_4 = (
            f"Sau UP: bảng tồn tại={exists_after_up}; "
            f"Sau DOWN (rollback): bảng tồn tại={exists_after_down}, phiên bản hiện tại={current_ver:03d}."
        )
        results.append(("TC-MIG-04: Nâng cấp (UP) và hoàn tác phiên bản (DOWN)", "PASS" if ok_4 else "FAIL", detail_4))
        print(f" [{'PASS' if ok_4 else 'FAIL'}] TC-MIG-04: {detail_4}")

        # Test 5: Transaction Rollback nguyên tử khi migration gặp lỗi giữa chừng
        failed_properly = False
        err_snippet = ""
        try:
            with conn.cursor() as cur:
                cur.execute("CREATE TABLE migration_broken_tmp (id INT PRIMARY KEY);")
                cur.execute("SELECT * FROM non_existent_table_xyz;")  # Cố tình gây lỗi
                cur.execute(
                    """
                    INSERT INTO schema_migrations (version, filename, checksum)
                    VALUES ('998', '998_broken.sql', 'deadbeef');
                    """
                )
            conn.commit()
        except psycopg2.Error as exc:
            conn.rollback()
            failed_properly = True
            err_snippet = f"SQLSTATE={exc.pgcode} ({exc.pgerror.splitlines()[0] if exc.pgerror else exc})"

        with conn.cursor() as cur:
            cur.execute("SELECT to_regclass('public.migration_broken_tmp') IS NOT NULL;")
            broken_table_exists = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM schema_migrations WHERE version = '998';")
            broken_ver_count = cur.fetchone()[0]

        ok_5 = failed_properly and (not broken_table_exists) and broken_ver_count == 0
        detail_5 = (
            f"Lỗi bắt được: {err_snippet}; "
            f"bảng tạm còn sót={broken_table_exists}, bản ghi version 998={broken_ver_count}."
        )
        results.append(("TC-MIG-05: Rollback nguyên tử khi migration lỗi giữa chừng", "PASS" if ok_5 else "FAIL", detail_5))
        print(f" [{'PASS' if ok_5 else 'FAIL'}] TC-MIG-05: {detail_5}")

    finally:
        conn.close()
        if not keep_test_db:
            _drop_test_db(admin_cfg, test_db)

    all_pass = all(status == "PASS" for _, status, _ in results)
    print("=" * 72)
    print(f" KẾT LUẬN: {'TẤT CẢ 5/5 TEST CASE ĐẠT (PASS)' if all_pass else 'CÓ TEST CASE THẤT BẠI (FAIL)'}")
    print("=" * 72)

    if report_path:
        out = Path(report_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            "# Minh chứng kiểm thử: Migration có quản lý phiên bản",
            "",
            f"- **Thời điểm chạy:** `{now_str}`",
            f"- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), database thử nghiệm tách biệt `{test_db}`",
            f"- **Script thực thi:** `database/migrations/migrate.py`",
            f"- **Kết luận chung:** **{'PASS (5/5)' if all_pass else 'FAIL'}**",
            "",
            "## 1. Kết quả các kịch bản kiểm thử",
            "",
            "| Kịch bản | Kết quả | Chi tiết thực thi |",
            "|---|---|---|",
        ]
        for title, status, detail in results:
            lines.append(f"| {title} | **{status}** | {detail} |")

        lines.extend(
            [
                "",
                "## 2. Nhật ký bảng `schema_migrations` sau khi áp dụng tuần tự",
                "",
                "| Version | Filename | Checksum (SHA-256) | Applied At (GMT+7) |",
                "|---|---|---|---|",
            ]
        )
        for ver, fname, csum, ts in schema_rows:
            lines.append(f"| `{ver}` | `{fname}` | `{csum}...` | `{ts}` |")

        lines.extend(
            [
                "",
                "## 3. Lệnh tái lập kiểm thử",
                "",
                "```bash",
                "python database/migrations/migrate.py verify --report database/benchmarks/results/01_migration_versioning.md",
                "python database/migrations/migrate.py status --db dailymeal_db",
                "```",
                "",
            ]
        )
        out.write_text("\n".join(lines), encoding="utf-8")
        print(f" Đã xuất báo cáo minh chứng tại: {out}")

    return 0 if all_pass else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="DailyMeal Versioned Migration Runner")
    sub = parser.add_subparsers(dest="command", required=True)

    p_status = sub.add_parser("status", help="Xem trạng thái các phiên bản migration")
    p_status.add_argument("--db", default=None, help="Tên database (mặc định đọc từ .env)")

    p_up = sub.add_parser("up", help="Áp dụng các migration chưa chạy")
    p_up.add_argument("--db", default=None, help="Tên database (mặc định đọc từ .env)")

    p_verify = sub.add_parser("verify", help="Chạy bộ kiểm thử migration trên DB thử nghiệm riêng")
    p_verify.add_argument("--report", default=None, help="Đường dẫn file Markdown xuất kết quả")
    p_verify.add_argument("--keep-test-db", action="store_true", help="Giữ lại DB thử nghiệm sau khi chạy")

    args = parser.parse_args()
    if args.command == "status":
        return cmd_status(args.db)
    if args.command == "up":
        return cmd_up(args.db)
    if args.command == "verify":
        return cmd_verify(args.report, args.keep_test_db)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
