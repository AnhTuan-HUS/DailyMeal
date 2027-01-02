"""
Kiểm thử 3 nhóm tính toàn vẹn & đồng thời cho DailyMeal (PostgreSQL 16):
  1. Ràng buộc dữ liệu: NOT NULL, UNIQUE, CHECK, FOREIGN KEY (RESTRICT & CASCADE)
  2. Transaction / Rollback: Giao dịch đa bước COMMIT thành công và ROLLBACK nguyên tử khi lỗi
  3. Xử lý đồng thời (Concurrency):
     - 10 luồng song song trừ tồn kho `available_ingredient`: so sánh không khóa (Lost Update) vs `SELECT ... FOR UPDATE`
     - 5 luồng song song upsert `meal_plan_item` dùng `ON CONFLICT DO UPDATE`

Cách dùng:
  python database/benchmarks/03_test_constraints_tx_concurrency.py --report database/benchmarks/results/03_constraints_tx_concurrency.md
"""

from __future__ import annotations

import argparse
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from decimal import Decimal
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


def drop_test_db(admin_cfg: Dict[str, object], test_db: str) -> None:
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


def expect_sqlstate(conn, sql: str, expected_code: str, expected_substring: Optional[str] = None) -> Tuple[bool, str]:
    try:
        with conn.cursor() as cur:
            cur.execute(sql)
        conn.commit()
        return False, f"KHÔNG lỗi (kỳ vọng SQLSTATE={expected_code})"
    except psycopg2.Error as exc:
        conn.rollback()
        first_line = exc.pgerror.splitlines()[0] if exc.pgerror else str(exc)
        ok = exc.pgcode == expected_code and (expected_substring is None or expected_substring in first_line)
        return ok, f"SQLSTATE={exc.pgcode} ({first_line})"


def seed_minimal_data(conn) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO role (role_id, role_name) VALUES (1, 'ADMIN'), (2, 'GENERAL_USER');
            INSERT INTO users (user_id, email, password_hash, user_name, role_id)
            VALUES
                (1, 'user1@dailymeal.vn', 'hash1', 'User 1', 2),
                (2, 'user2@dailymeal.vn', 'hash2', 'User 2', 2);
            INSERT INTO eating_profile (profile_id, profile_name, user_id, spice_level)
            VALUES (1, 'Hồ sơ User 2', 2, 2);
            INSERT INTO dish_type (dish_type_id, dish_type_name) VALUES (1, 'main');
            INSERT INTO cooking_method (cooking_method_id, method_code, method_name)
            VALUES (1, 'braised', 'Kho');
            INSERT INTO ingredient (ingredient_id, code, ingredient_name, food_group, waste_rate_percent, price_per_100g)
            VALUES (1, 'NL001', 'Thịt ba chỉ', 'Thịt', 5.0, 15000.00);
            INSERT INTO recipe (recipe_id, recipe_name, instructions, cooking_time, servings, dish_type_id, cooking_method_id)
            VALUES (1, 'Thịt kho trứng', 'Bước 1: Kho thịt', 45, 2, 1, 1);
            INSERT INTO recipe_ingredient (recipe_id, ingredient_id, quantity, unit)
            VALUES (1, 1, 200.00, 'g');
            INSERT INTO available_ingredient (user_id, ingredient_id, quantity, unit)
            VALUES (1, 1, 1000.00, 'g');
            SELECT setval(pg_get_serial_sequence('role', 'role_id'), (SELECT MAX(role_id) FROM role));
            SELECT setval(pg_get_serial_sequence('users', 'user_id'), (SELECT MAX(user_id) FROM users));
            SELECT setval(pg_get_serial_sequence('eating_profile', 'profile_id'), (SELECT MAX(profile_id) FROM eating_profile));
            SELECT setval(pg_get_serial_sequence('dish_type', 'dish_type_id'), (SELECT MAX(dish_type_id) FROM dish_type));
            SELECT setval(pg_get_serial_sequence('cooking_method', 'cooking_method_id'), (SELECT MAX(cooking_method_id) FROM cooking_method));
            SELECT setval(pg_get_serial_sequence('ingredient', 'ingredient_id'), (SELECT MAX(ingredient_id) FROM ingredient));
            SELECT setval(pg_get_serial_sequence('recipe', 'recipe_id'), (SELECT MAX(recipe_id) FROM recipe));
            """
        )
    conn.commit()


def run_all_tests(report_path: Optional[str]) -> int:
    test_db = "dailymeal_integrity_test"
    admin_cfg = load_db_config("postgres")
    test_cfg = load_db_config(test_db)

    constraint_results: List[Tuple[str, str, str, str]] = []
    tx_results: List[Tuple[str, str, str, str]] = []
    conc_results: List[Tuple[str, str, str, str]] = []
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    print("=" * 78)
    print("  KIỂM THỬ RÀNG BUỘC DỮ LIỆU, TRANSACTION/ROLLBACK & XỬ LÝ ĐỒNG THỜI")
    print("=" * 78)

    recreate_test_db(admin_cfg, test_db)
    try:
        conn = psycopg2.connect(**test_cfg)
        try:
            with conn.cursor() as cur:
                cur.execute(INIT_SQL_PATH.read_text(encoding="utf-8"))
            conn.commit()
            seed_minimal_data(conn)

            # ===============================================================
            # NHÓM 1: RÀNG BUỘC DỮ LIỆU (CONSTRAINTS)
            # ===============================================================
            print("\n--- NHÓM 1: RÀNG BUỘC DỮ LIỆU ---")

            # TC-CON-01: NOT NULL (23502)
            ok, detail = expect_sqlstate(
                conn,
                "INSERT INTO users (email, password_hash, user_name, role_id) VALUES (NULL, 'h', 'NoEmail', 2);",
                "23502",
            )
            constraint_results.append(("TC-CON-01", "NOT NULL (`users.email`)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-CON-01 (NOT NULL): {detail}")

            # TC-CON-02: UNIQUE (23505 - đúng ràng buộc users_email_key)
            ok, detail = expect_sqlstate(
                conn,
                "INSERT INTO users (email, password_hash, user_name, role_id) VALUES ('user1@dailymeal.vn', 'h', 'Dup', 2);",
                "23505",
                expected_substring="users_email_key",
            )
            constraint_results.append(("TC-CON-02", "UNIQUE (`users.email`)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-CON-02 (UNIQUE): {detail}")

            # TC-CON-03: CHECK spice_level (23514)
            ok, detail = expect_sqlstate(
                conn,
                "INSERT INTO eating_profile (profile_name, user_id, spice_level) VALUES ('Bad Spice', 1, 9);",
                "23514",
            )
            constraint_results.append(("TC-CON-03", "CHECK (`spice_level` 0..5)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-CON-03 (CHECK spice_level): {detail}")

            # TC-CON-04: CHECK waste_rate_percent & cooking_time (23514)
            ok, detail = expect_sqlstate(
                conn,
                "INSERT INTO ingredient (code, ingredient_name, food_group, waste_rate_percent) VALUES ('BAD', 'Lỗi', 'Khác', 150.0);",
                "23514",
            )
            constraint_results.append(("TC-CON-04", "CHECK (`waste_rate_percent` 0..100)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-CON-04 (CHECK waste_rate): {detail}")

            # TC-CON-05: CHECK meal_plan_item servings (23514)
            ok, detail = expect_sqlstate(
                conn,
                "INSERT INTO meal_plan_item (user_id, plan_date, meal_type, recipe_id, servings) VALUES (1, '2027-01-05', 'lunch', 1, 50);",
                "23514",
            )
            constraint_results.append(("TC-CON-05", "CHECK (`meal_plan_item.servings` 1..20)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-CON-05 (CHECK servings): {detail}")

            # TC-CON-06: FOREIGN KEY ON DELETE RESTRICT (23503)
            ok, detail = expect_sqlstate(conn, "DELETE FROM ingredient WHERE ingredient_id = 1;", "23503")
            constraint_results.append(("TC-CON-06", "FK `ON DELETE RESTRICT` (`recipe_ingredient`)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-CON-06 (FK RESTRICT): {detail}")

            # TC-CON-07: FOREIGN KEY ON DELETE CASCADE
            with conn.cursor() as cur:
                cur.execute("DELETE FROM users WHERE user_id = 2;")
                cur.execute("SELECT COUNT(*) FROM eating_profile WHERE user_id = 2;")
                remaining_profiles = cur.fetchone()[0]
            conn.commit()
            ok = remaining_profiles == 0
            detail = f"Xóa `users.user_id=2` tự động xóa kéo theo `eating_profile` (còn lại={remaining_profiles})."
            constraint_results.append(("TC-CON-07", "FK `ON DELETE CASCADE` (`users` → `eating_profile`)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-CON-07 (FK CASCADE): {detail}")

            # ===============================================================
            # NHÓM 2: TRANSACTION / ROLLBACK (ATOMICITY)
            # ===============================================================
            print("\n--- NHÓM 2: TRANSACTION / ROLLBACK ---")

            # TC-TX-01: Giao dịch đa bước COMMIT thành công
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO meal_history (meal_name, user_id) VALUES ('Bữa trưa hợp lệ', 1) RETURNING history_id;"
                )
                hid = cur.fetchone()[0]
                cur.execute("INSERT INTO meal_history_recipe (history_id, recipe_id) VALUES (%s, 1);", (hid,))
                cur.execute("UPDATE available_ingredient SET quantity = quantity - 200 WHERE user_id = 1 AND ingredient_id = 1;")
            conn.commit()
            with conn.cursor() as cur:
                cur.execute("SELECT quantity FROM available_ingredient WHERE user_id = 1 AND ingredient_id = 1;")
                qty_after_commit = cur.fetchone()[0]
                cur.execute("SELECT COUNT(*) FROM meal_history WHERE user_id = 1;")
                hist_count_1 = cur.fetchone()[0]
            ok = qty_after_commit == Decimal("800.00") and hist_count_1 == 1
            detail = f"COMMIT 3 bước thành công: `meal_history`={hist_count_1} dòng, tồn tủ lạnh giảm 1000g → {qty_after_commit}g."
            tx_results.append(("TC-TX-01", "Giao dịch đa bước COMMIT thành công", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-TX-01: {detail}")

            # TC-TX-02: Giao dịch đa bước lỗi ở bước 2 -> ROLLBACK (0 bản ghi rác)
            caught_err = ""
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        "INSERT INTO meal_history (meal_name, user_id) VALUES ('Bữa tối sẽ bị rollback', 1) RETURNING history_id;"
                    )
                    bad_hid = cur.fetchone()[0]
                    # Bước 2 cố tình chèn recipe_id=999999 không tồn tại (vi phạm FK 23503)
                    cur.execute("INSERT INTO meal_history_recipe (history_id, recipe_id) VALUES (%s, 999999);", (bad_hid,))
                conn.commit()
            except psycopg2.Error as exc:
                conn.rollback()
                caught_err = f"SQLSTATE={exc.pgcode}"

            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM meal_history WHERE meal_name = 'Bữa tối sẽ bị rollback';")
                orphan_hist = cur.fetchone()[0]
                cur.execute("SELECT COUNT(*) FROM meal_history WHERE user_id = 1;")
                hist_count_2 = cur.fetchone()[0]
            ok = caught_err == "SQLSTATE=23503" and orphan_hist == 0 and hist_count_2 == 1
            detail = f"Bước 2 lỗi `{caught_err}` → ROLLBACK toàn bộ: bản ghi rác={orphan_hist}, tổng `meal_history` giữ nguyên={hist_count_2}."
            tx_results.append(("TC-TX-02", "ROLLBACK nguyên tử khi lỗi FK ở bước 2", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-TX-02: {detail}")

            # TC-TX-03: Giao dịch trừ tồn kho âm (vi phạm CHECK >= 0) -> ROLLBACK
            caught_err_2 = ""
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        "INSERT INTO meal_history (meal_name, user_id) VALUES ('Bữa vượt tồn kho', 1) RETURNING history_id;"
                    )
                    # Tồn hiện tại 800g, cố trừ 1500g -> -700g vi phạm chk_available_ingredient_quantity
                    cur.execute("UPDATE available_ingredient SET quantity = quantity - 1500 WHERE user_id = 1 AND ingredient_id = 1;")
                conn.commit()
            except psycopg2.Error as exc:
                conn.rollback()
                caught_err_2 = f"SQLSTATE={exc.pgcode}"

            with conn.cursor() as cur:
                cur.execute("SELECT quantity FROM available_ingredient WHERE user_id = 1 AND ingredient_id = 1;")
                qty_after_rb = cur.fetchone()[0]
                cur.execute("SELECT COUNT(*) FROM meal_history WHERE meal_name = 'Bữa vượt tồn kho';")
                orphan_hist_2 = cur.fetchone()[0]
            ok = caught_err_2 == "SQLSTATE=23514" and qty_after_rb == Decimal("800.00") and orphan_hist_2 == 0
            detail = f"Lỗi `{caught_err_2}` → ROLLBACK: tồn tủ lạnh giữ nguyên {qty_after_rb}g, bản ghi rác={orphan_hist_2}."
            tx_results.append(("TC-TX-03", "ROLLBACK nguyên tử khi trừ kho âm (CHECK)", "PASS" if ok else "FAIL", detail))
            print(f" [{'PASS' if ok else 'FAIL'}] TC-TX-03: {detail}")

        finally:
            conn.close()

        # ===============================================================
        # NHÓM 3: XỬ LÝ ĐỒNG THỜI (CONCURRENCY)
        # ===============================================================
        print("\n--- NHÓM 3: XỬ LÝ ĐỒNG THỜI (CONCURRENCY) ---")

        # Chuẩn bị lượng tồn ban đầu = 1000.00g
        def set_qty(val: float) -> None:
            c = psycopg2.connect(**test_cfg)
            try:
                with c.cursor() as cur:
                    cur.execute(
                        "UPDATE available_ingredient SET quantity = %s WHERE user_id = 1 AND ingredient_id = 1;",
                        (val,),
                    )
                c.commit()
            finally:
                c.close()

        def get_qty() -> Decimal:
            c = psycopg2.connect(**test_cfg)
            try:
                with c.cursor() as cur:
                    cur.execute("SELECT quantity FROM available_ingredient WHERE user_id = 1 AND ingredient_id = 1;")
                    return cur.fetchone()[0]
            finally:
                c.close()

        n_threads = 10
        deduct_each = Decimal("50.00")

        # TC-CONC-01: Mô phỏng KHÔNG KHÓA (read-modify-write đồng thời) -> xảy ra Lost Update
        set_qty(1000.00)
        barrier_unlocked = threading.Barrier(n_threads)

        def worker_unlocked() -> None:
            c = psycopg2.connect(**test_cfg)
            try:
                with c.cursor() as cur:
                    cur.execute("SELECT quantity FROM available_ingredient WHERE user_id = 1 AND ingredient_id = 1;")
                    current = cur.fetchone()[0]
                    barrier_unlocked.wait(timeout=10)
                    time.sleep(0.02)
                    cur.execute(
                        "UPDATE available_ingredient SET quantity = %s WHERE user_id = 1 AND ingredient_id = 1;",
                        (current - deduct_each,),
                    )
                c.commit()
            finally:
                c.close()

        with ThreadPoolExecutor(max_workers=n_threads) as ex:
            list(ex.map(lambda _: worker_unlocked(), range(n_threads)))

        qty_unlocked = get_qty()
        lost_amount = qty_unlocked - Decimal("500.00")
        ok_demo_lost = qty_unlocked > Decimal("500.00")
        detail_unlocked = (
            f"10 luồng đọc đồng thời 1000g và trừ 50g/luồng (kỳ vọng 500g): "
            f"không khóa cho kết quả sai = {qty_unlocked}g (mất cập nhật {lost_amount}g)."
        )
        conc_results.append(("TC-CONC-01", "Tái hiện hiện tượng Lost Update (không khóa)", "PASS" if ok_demo_lost else "FAIL", detail_unlocked))
        print(f" [{'PASS' if ok_demo_lost else 'FAIL'}] TC-CONC-01: {detail_unlocked}")

        # TC-CONC-02: Có khóa dòng `SELECT ... FOR UPDATE` -> 0 Lost Update
        set_qty(1000.00)
        barrier_locked = threading.Barrier(n_threads)

        def worker_locked() -> None:
            c = psycopg2.connect(**test_cfg)
            try:
                barrier_locked.wait(timeout=10)
                with c.cursor() as cur:
                    cur.execute(
                        "SELECT quantity FROM available_ingredient WHERE user_id = 1 AND ingredient_id = 1 FOR UPDATE;"
                    )
                    current = cur.fetchone()[0]
                    time.sleep(0.005)
                    cur.execute(
                        "UPDATE available_ingredient SET quantity = %s WHERE user_id = 1 AND ingredient_id = 1;",
                        (current - deduct_each,),
                    )
                c.commit()
            finally:
                c.close()

        with ThreadPoolExecutor(max_workers=n_threads) as ex:
            list(ex.map(lambda _: worker_locked(), range(n_threads)))

        qty_locked = get_qty()
        ok_locked = qty_locked == Decimal("500.00")
        detail_locked = (
            f"10 luồng song song dùng `SELECT ... FOR UPDATE` trừ 50g/luồng từ 1000g: "
            f"kết quả cuối = {qty_locked}g (khớp chính xác 500.00g, 0 lost update)."
        )
        conc_results.append(("TC-CONC-02", "Khóa bi quan `SELECT ... FOR UPDATE` (10 luồng)", "PASS" if ok_locked else "FAIL", detail_locked))
        print(f" [{'PASS' if ok_locked else 'FAIL'}] TC-CONC-02: {detail_locked}")

        # TC-CONC-03: 5 luồng song song chèn trùng vào `meal_plan_item` dùng `ON CONFLICT DO UPDATE`
        n_upsert = 5
        barrier_upsert = threading.Barrier(n_upsert)
        upsert_errors: List[str] = []

        def worker_upsert(idx: int) -> None:
            c = psycopg2.connect(**test_cfg)
            try:
                barrier_upsert.wait(timeout=10)
                with c.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO meal_plan_item (user_id, plan_date, meal_type, recipe_id, dish_role, servings, sort_order)
                        VALUES (1, '2027-01-10', 'dinner', 1, 'main', %s, 0)
                        ON CONFLICT (user_id, plan_date, meal_type, recipe_id)
                        DO UPDATE SET servings = EXCLUDED.servings, updated_at = CURRENT_TIMESTAMP;
                        """,
                        (idx + 1,),
                    )
                c.commit()
            except Exception as exc:
                c.rollback()
                upsert_errors.append(str(exc))
            finally:
                c.close()

        with ThreadPoolExecutor(max_workers=n_upsert) as ex:
            list(ex.map(worker_upsert, range(n_upsert)))

        c = psycopg2.connect(**test_cfg)
        try:
            with c.cursor() as cur:
                cur.execute(
                    """
                    SELECT COUNT(*) FROM meal_plan_item
                    WHERE user_id = 1 AND plan_date = '2027-01-10' AND meal_type = 'dinner' AND recipe_id = 1;
                    """
                )
                row_count = cur.fetchone()[0]
        finally:
            c.close()

        ok_upsert = len(upsert_errors) == 0 and row_count == 1
        detail_upsert = (
            f"5 luồng chèn trùng `(user_id, plan_date, meal_type, recipe_id)` đồng thời: "
            f"số lỗi={len(upsert_errors)}, số bản ghi duy nhất trong DB={row_count}."
        )
        conc_results.append(("TC-CONC-03", "Upsert đồng thời `ON CONFLICT DO UPDATE` (5 luồng)", "PASS" if ok_upsert else "FAIL", detail_upsert))
        print(f" [{'PASS' if ok_upsert else 'FAIL'}] TC-CONC-03: {detail_upsert}")

    finally:
        drop_test_db(admin_cfg, test_db)

    all_rows = constraint_results + tx_results + conc_results
    all_pass = all(r[2] == "PASS" for r in all_rows)
    total = len(all_rows)
    print("\n" + "=" * 78)
    print(f" KẾT LUẬN: {'TẤT CẢ ' + str(total) + '/' + str(total) + ' TEST CASE ĐẠT (PASS)' if all_pass else 'CÓ TEST CASE THẤT BẠI (FAIL)'}")
    print("=" * 78)

    if report_path:
        out = Path(report_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            "# Minh chứng kiểm thử: Ràng buộc dữ liệu, Transaction/Rollback & Xử lý đồng thời",
            "",
            f"- **Thời điểm chạy:** `{now_str}`",
            f"- **Môi trường:** PostgreSQL 16 (`dailymeal-db`), database thử nghiệm tách biệt `{test_db}`",
            "- **Script thực thi:** `database/benchmarks/03_test_constraints_tx_concurrency.py`",
            f"- **Kết luận chung:** **{'PASS (' + str(total) + '/' + str(total) + ')' if all_pass else 'FAIL'}**",
            "",
            "## 1. Kiểm thử ràng buộc toàn vẹn dữ liệu (Constraints)",
            "",
            "| Mã TC | Loại ràng buộc | Kết quả | Chi tiết thực thi |",
            "|---|---|---|---|",
        ]
        for tc, kind, st, dt in constraint_results:
            lines.append(f"| `{tc}` | {kind} | **{st}** | {dt} |")

        lines.extend(
            [
                "",
                "## 2. Kiểm thử Transaction / Rollback (Tính nguyên tử - Atomicity)",
                "",
                "| Mã TC | Kịch bản | Kết quả | Chi tiết thực thi |",
                "|---|---|---|---|",
            ]
        )
        for tc, kind, st, dt in tx_results:
            lines.append(f"| `{tc}` | {kind} | **{st}** | {dt} |")

        lines.extend(
            [
                "",
                "## 3. Kiểm thử xử lý đồng thời (Concurrency Control)",
                "",
                "| Mã TC | Kịch bản | Kết quả | Chi tiết thực thi |",
                "|---|---|---|---|",
            ]
        )
        for tc, kind, st, dt in conc_results:
            lines.append(f"| `{tc}` | {kind} | **{st}** | {dt} |")

        lines.extend(
            [
                "",
                "## 4. Lệnh tái lập kiểm thử",
                "",
                "```bash",
                "python database/benchmarks/03_test_constraints_tx_concurrency.py --report database/benchmarks/results/03_constraints_tx_concurrency.md",
                "```",
                "",
            ]
        )
        out.write_text("\n".join(lines), encoding="utf-8")
        print(f" Đã xuất báo cáo minh chứng tại: {out}")

    return 0 if all_pass else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="DailyMeal Constraints, TX & Concurrency Test Runner")
    parser.add_argument("--report", default=None, help="Đường dẫn file Markdown xuất kết quả")
    args = parser.parse_args()
    return run_all_tests(args.report)


if __name__ == "__main__":
    raise SystemExit(main())
