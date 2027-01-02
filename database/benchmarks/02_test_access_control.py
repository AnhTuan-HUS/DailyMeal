"""
Kiểm thử phân quyền 2 lớp cho DailyMeal:
  - Lớp 1 (PostgreSQL Roles): dailymeal_readonly & dailymeal_app_writer (SQLSTATE 42501)
  - Lớp 2 (Application RBAC): đối chiếu ma trận role - permission trong dailymeal_db

Cách dùng:
  python database/benchmarks/02_test_access_control.py --report database/benchmarks/results/02_access_control.md
"""

from __future__ import annotations

import argparse
import os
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

BENCH_DIR = Path(__file__).resolve().parent
REPO_ROOT = BENCH_DIR.parent.parent
INIT_SQL_PATH = BENCH_DIR.parent / "init.sql"
ROLES_SQL_PATH = BENCH_DIR / "02_setup_db_roles.sql"


def load_db_config(
    dbname_override: Optional[str] = None,
    user_override: Optional[str] = None,
    password_override: Optional[str] = None,
) -> Dict[str, object]:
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
        "user": user_override or _get("POSTGRES_USER", "dailymeal_user"),
        "password": password_override or _get("POSTGRES_PASSWORD", "dailymeal_secret_password"),
        "dbname": dbname_override or _get("POSTGRES_DB", "dailymeal_db"),
    }


def recreate_test_db(admin_cfg: Dict[str, object], test_db: str) -> None:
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


def cleanup_test_env(admin_cfg: Dict[str, object], test_db: str) -> None:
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
            cur.execute("DROP ROLE IF EXISTS dailymeal_readonly;")
            cur.execute("DROP ROLE IF EXISTS dailymeal_app_writer;")
    finally:
        conn.close()


def expect_permission_denied(conn, query: str) -> Tuple[bool, str]:
    try:
        with conn.cursor() as cur:
            cur.execute(query)
        conn.commit()
        return False, "KHÔNG bị chặn (thực thi thành công ngoài dự kiến)"
    except psycopg2.Error as exc:
        conn.rollback()
        first_line = exc.pgerror.splitlines()[0] if exc.pgerror else str(exc)
        if exc.pgcode == "42501":
            return True, f"Bị chặn đúng kỳ vọng: SQLSTATE={exc.pgcode} ({first_line})"
        return False, f"Lỗi khác kỳ vọng: SQLSTATE={exc.pgcode} ({first_line})"


def run_access_control_tests(report_path: Optional[str]) -> int:
    test_db = "dailymeal_rbac_test"
    admin_cfg = load_db_config("postgres")
    test_admin_cfg = load_db_config(test_db)
    demo_cfg = load_db_config()

    db_role_results: List[Tuple[str, str, str, str]] = []
    rbac_matrix: List[Tuple[str, int, str]] = []
    rbac_checks: List[Tuple[str, str, str]] = []
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    print("=" * 74)
    print("  KIỂM THỬ PHÂN QUYỀN 2 LỚP (POSTGRESQL ROLES + APPLICATION RBAC)")
    print("=" * 74)

    recreate_test_db(admin_cfg, test_db)

    try:
        # 1. Nạp schema + dữ liệu mẫu tối thiểu + phân quyền roles trên DB thử nghiệm
        conn = psycopg2.connect(**test_admin_cfg)
        try:
            with conn.cursor() as cur:
                cur.execute(INIT_SQL_PATH.read_text(encoding="utf-8"))
                cur.execute(
                    """
                    INSERT INTO role (role_id, role_name, description) VALUES
                        (1, 'ADMIN', 'Quản trị hệ thống'),
                        (2, 'CONTENT_EDITOR', 'Biên tập nội dung'),
                        (3, 'GENERAL_USER', 'Người dùng phổ thông');
                    INSERT INTO users (email, password_hash, user_name, role_id)
                    VALUES ('seed_user@dailymeal.vn', 'hash_demo', 'Seed User', 3);
                    """
                )
                cur.execute(ROLES_SQL_PATH.read_text(encoding="utf-8"))
                cur.execute(
                    pg_sql.SQL("GRANT CONNECT ON DATABASE {} TO dailymeal_readonly, dailymeal_app_writer;").format(
                        pg_sql.Identifier(test_db)
                    )
                )
            conn.commit()
        finally:
            conn.close()

        # 2. Kiểm thử với role dailymeal_readonly
        ro_conn = psycopg2.connect(
            **load_db_config(test_db, "dailymeal_readonly", "readonly_test_pass_123")
        )
        try:
            with ro_conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM users;")
                cnt = cur.fetchone()[0]
            ok = cnt == 1
            detail = f"SELECT COUNT(*) FROM users trả về {cnt} dòng."
            db_role_results.append(("TC-ACL-01", "dailymeal_readonly", "PASS" if ok else "FAIL", f"Đọc dữ liệu (SELECT): {detail}"))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-ACL-01 (readonly SELECT): {detail}")

            ok, detail = expect_permission_denied(
                ro_conn,
                "INSERT INTO users (email, password_hash, user_name, role_id) VALUES ('hack@test.vn', 'x', 'Hack', 3);",
            )
            db_role_results.append(("TC-ACL-02", "dailymeal_readonly", "PASS" if ok else "FAIL", f"Chặn INSERT vào users: {detail}"))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-ACL-02 (readonly INSERT): {detail}")

            ok, detail = expect_permission_denied(ro_conn, "DELETE FROM users WHERE email = 'seed_user@dailymeal.vn';")
            db_role_results.append(("TC-ACL-03", "dailymeal_readonly", "PASS" if ok else "FAIL", f"Chặn DELETE trên users: {detail}"))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-ACL-03 (readonly DELETE): {detail}")
        finally:
            ro_conn.close()

        # 3. Kiểm thử với role dailymeal_app_writer
        wr_conn = psycopg2.connect(
            **load_db_config(test_db, "dailymeal_app_writer", "writer_test_pass_123")
        )
        try:
            # Ghi/Sửa/Xóa hợp lệ trên bảng nghiệp vụ users
            with wr_conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO users (email, password_hash, user_name, role_id)
                    VALUES ('writer_ok@dailymeal.vn', 'hash_ok', 'Writer User', 3)
                    RETURNING user_id;
                    """
                )
                uid = cur.fetchone()[0]
                cur.execute("UPDATE users SET user_name = 'Writer Updated' WHERE user_id = %s;", (uid,))
                cur.execute("DELETE FROM users WHERE user_id = %s;", (uid,))
            wr_conn.commit()
            detail = f"INSERT → UPDATE → DELETE trên bảng nghiệp vụ `users` thành công (user_id={uid})."
            db_role_results.append(("TC-ACL-04", "dailymeal_app_writer", "PASS", detail))
            print(f" [PASS] TC-ACL-04 (app_writer DML nghiệp vụ): {detail}")

            # Bị chặn ghi/xóa trên bảng danh mục gốc (role)
            ok, detail = expect_permission_denied(wr_conn, "DELETE FROM role WHERE role_name = 'GENERAL_USER';")
            db_role_results.append(("TC-ACL-05", "dailymeal_app_writer", "PASS" if ok else "FAIL", f"Chặn DELETE bảng danh mục `role`: {detail}"))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-ACL-05 (app_writer DELETE role): {detail}")

            # Bị chặn DDL (DROP TABLE)
            ok, detail = expect_permission_denied(wr_conn, "DROP TABLE users;")
            db_role_results.append(("TC-ACL-06", "dailymeal_app_writer", "PASS" if ok else "FAIL", f"Chặn DDL `DROP TABLE users`: {detail}"))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-ACL-06 (app_writer DROP TABLE): {detail}")

            # Bị chặn DDL (CREATE TABLE)
            ok, detail = expect_permission_denied(wr_conn, "CREATE TABLE rogue_table (id INT);")
            db_role_results.append(("TC-ACL-07", "dailymeal_app_writer", "PASS" if ok else "FAIL", f"Chặn DDL `CREATE TABLE`: {detail}"))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-ACL-07 (app_writer CREATE TABLE): {detail}")
        finally:
            wr_conn.close()

        # 4. Lớp 2: Kiểm chứng ma trận phân quyền RBAC tầng ứng dụng trong dailymeal_db
        demo_conn = psycopg2.connect(**demo_cfg)
        try:
            with demo_conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT r.role_name,
                           COUNT(rp.permission_id) AS perm_count,
                           COALESCE(STRING_AGG(p.permission_name, ', ' ORDER BY p.permission_name), '') AS perms
                    FROM role r
                    LEFT JOIN role_permission rp ON r.role_id = rp.role_id
                    LEFT JOIN permission p ON rp.permission_id = p.permission_id AND p.is_active = TRUE
                    WHERE r.is_active = TRUE
                    GROUP BY r.role_id, r.role_name
                    ORDER BY perm_count DESC, r.role_name;
                    """
                )
                rows = cur.fetchall()
                role_perm_map: Dict[str, set] = {}
                for role_name, perm_count, perms in rows:
                    rbac_matrix.append((role_name, perm_count, perms))
                    role_perm_map[role_name.upper()] = {p.strip() for p in perms.split(",") if p.strip()}

            admin_perms = role_perm_map.get("ADMIN", set())
            editor_perms = role_perm_map.get("CONTENT_EDITOR", set())
            user_perms = role_perm_map.get("GENERAL_USER", set())

            ok_admin_only = (
                "manage_users" in admin_perms
                and "manage_users" not in editor_perms
                and "manage_users" not in user_perms
                and user_perms.issubset(admin_perms)
                and editor_perms.issubset(admin_perms)
            )
            rbac_checks.append(
                (
                    "TC-RBAC-01: Quyền quản trị hệ thống (`manage_users`) chỉ thuộc ADMIN",
                    "PASS" if ok_admin_only else "FAIL",
                    f"ADMIN={len(admin_perms)} quyền (bao trùm toàn bộ); `manage_users` chỉ có ở ADMIN.",
                )
            )
            ok_content_sep = (
                "manage_recipes" in admin_perms
                and "manage_recipes" in editor_perms
                and "manage_recipes" not in user_perms
            )
            rbac_checks.append(
                (
                    "TC-RBAC-02: Tách bạch quyền biên tập công thức (`manage_recipes`)",
                    "PASS" if ok_content_sep else "FAIL",
                    "Chỉ ADMIN và CONTENT_EDITOR có `manage_recipes`; GENERAL_USER không có quyền chỉnh sửa công thức.",
                )
            )
            for label, st, dt in rbac_checks:
                print(f" [{st}] {label}: {dt}")
        finally:
            demo_conn.close()

    finally:
        cleanup_test_env(admin_cfg, test_db)

    all_pass = all(r[2] == "PASS" for r in db_role_results) and all(r[1] == "PASS" for r in rbac_checks)
    total_cases = len(db_role_results) + len(rbac_checks)
    print("=" * 74)
    print(f" KẾT LUẬN: {'TẤT CẢ ' + str(total_cases) + '/' + str(total_cases) + ' TEST CASE ĐẠT (PASS)' if all_pass else 'CÓ TEST CASE THẤT BẠI (FAIL)'}")
    print("=" * 74)

    if report_path:
        out = Path(report_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            "# Minh chứng kiểm thử: Phân quyền (PostgreSQL Roles & Application RBAC)",
            "",
            f"- **Thời điểm chạy:** `{now_str}`",
            f"- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), kiểm thử DB roles trên `{test_db}` và đối chiếu RBAC trên `dailymeal_db`",
            "- **Script thiết lập & kiểm thử:** `database/benchmarks/02_setup_db_roles.sql`, `database/benchmarks/02_test_access_control.py`",
            f"- **Kết luận chung:** **{'PASS (' + str(total_cases) + '/' + str(total_cases) + ')' if all_pass else 'FAIL'}**",
            "",
            "## 1. Kiểm thử phân quyền tầng Database (PostgreSQL Roles - Least Privilege)",
            "",
            "| Mã TC | PostgreSQL Role | Kết quả | Chi tiết thực thi |",
            "|---|---|---|---|",
        ]
        for tc, role_name, st, dt in db_role_results:
            lines.append(f"| `{tc}` | `{role_name}` | **{st}** | {dt} |")

        lines.extend(
            [
                "",
                "## 2. Kiểm chứng ma trận phân quyền tầng ứng dụng (RBAC)",
                "",
                "| Vai trò (`role`) | Số quyền | Danh sách `permission_name` được gán |",
                "|---|---|---|",
            ]
        )
        for role_name, cnt, perms in rbac_matrix:
            lines.append(f"| `{role_name}` | {cnt} | `{perms}` |")

        lines.extend(
            [
                "",
                "| Kịch bản RBAC | Kết quả | Chi tiết |",
                "|---|---|---|",
            ]
        )
        for label, st, dt in rbac_checks:
            lines.append(f"| {label} | **{st}** | {dt} |")

        lines.extend(
            [
                "",
                "## 3. Lệnh tái lập kiểm thử",
                "",
                "```bash",
                "python database/benchmarks/02_test_access_control.py --report database/benchmarks/results/02_access_control.md",
                "```",
                "",
            ]
        )
        out.write_text("\n".join(lines), encoding="utf-8")
        print(f" Đã xuất báo cáo minh chứng tại: {out}")

    return 0 if all_pass else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="DailyMeal Access Control Test Runner")
    parser.add_argument("--report", default=None, help="Đường dẫn file Markdown xuất kết quả")
    args = parser.parse_args()
    return run_access_control_tests(args.report)


if __name__ == "__main__":
    raise SystemExit(main())
