-- =========================================================================
-- Thiết lập phân quyền tầng CSDL PostgreSQL 16 theo nguyên tắc đặc quyền tối thiểu
-- Roles:
--   1. dailymeal_readonly   : Chỉ đọc (SELECT) phục vụ báo cáo / BI / đối soát
--   2. dailymeal_app_writer : Đọc toàn bộ + Ghi/Xóa bảng nghiệp vụ,
--                             KHÔNG được sửa danh mục gốc & KHÔNG có quyền DDL
-- =========================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dailymeal_readonly') THEN
        CREATE ROLE dailymeal_readonly LOGIN PASSWORD 'readonly_test_pass_123';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dailymeal_app_writer') THEN
        CREATE ROLE dailymeal_app_writer LOGIN PASSWORD 'writer_test_pass_123';
    END IF;
END $$;

-- Thu hồi quyền tạo đối tượng trên schema public để chặn DDL trái phép
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM dailymeal_readonly, dailymeal_app_writer;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM dailymeal_readonly, dailymeal_app_writer;

-- 1. Phân quyền cho dailymeal_readonly (chỉ đọc)
GRANT USAGE ON SCHEMA public TO dailymeal_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO dailymeal_readonly;

-- 2. Phân quyền cho dailymeal_app_writer (ứng dụng nghiệp vụ)
GRANT USAGE ON SCHEMA public TO dailymeal_app_writer;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO dailymeal_app_writer;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dailymeal_app_writer;

-- Chỉ cấp quyền ghi (INSERT/UPDATE/DELETE) trên các bảng nghiệp vụ
GRANT INSERT, UPDATE, DELETE ON
    users,
    eating_profile,
    profile_ingredient_restriction,
    ingredient,
    ingredient_nutrient,
    ingredient_unit_conversion,
    recipe,
    recipe_step,
    recipe_ingredient,
    available_ingredient,
    shopping_list,
    shopping_list_item,
    meal_history,
    meal_history_recipe,
    favorite_recipe,
    meal_plan_item
TO dailymeal_app_writer;

-- Bảo vệ các bảng danh mục gốc (Master/RBAC metadata): chỉ cho đọc, cấm ghi/xóa
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON
    role,
    permission,
    role_permission,
    dish_type,
    cooking_method,
    nutrient
FROM dailymeal_app_writer;
