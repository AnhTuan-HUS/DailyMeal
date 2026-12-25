-- Minimal non-sensitive baseline seed data for CI/pytest runs.
-- Keeps real/private recipe & ingredient datasets out of version control.

BEGIN;

INSERT INTO role (role_id, role_name, description) VALUES
(1, 'ADMIN', 'Quản trị viên toàn quyền hệ thống'),
(2, 'CONTENT_EDITOR', 'Biên tập viên quản lý công thức món ăn'),
(3, 'GENERAL_USER', 'Người dùng thông thường ứng dụng DailyMeal')
ON CONFLICT (role_id) DO NOTHING;

INSERT INTO permission (permission_id, permission_name, description) VALUES
(1, 'manage_users', 'Quản lý tài khoản người dùng'),
(2, 'manage_recipes', 'Thêm, sửa, xóa công thức nấu ăn'),
(3, 'view_ingredients', 'Tra cứu danh mục nguyên liệu và thành phần dinh dưỡng'),
(4, 'view_recipes', 'Tra cứu công thức và gợi ý mâm cơm'),
(5, 'manage_favorites', 'Lưu và quản lý món ăn yêu thích'),
(6, 'manage_fridge', 'Quản lý nguyên liệu trong tủ lạnh gia đình'),
(7, 'manage_shopping_list', 'Tạo và chia sẻ danh sách đi chợ')
ON CONFLICT (permission_id) DO NOTHING;

INSERT INTO role_permission (role_id, permission_id) VALUES
(1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6), (1, 7),
(2, 2), (2, 3), (2, 4), (2, 5),
(3, 3), (3, 4), (3, 5), (3, 6), (3, 7)
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO users (user_id, email, password_hash, user_name, role_id) VALUES
(1, 'admin@dailymeal.vn', '$2b$12$ciTestPlaceholderHashNotForProduction000000000000000000000', 'Admin DailyMeal', 1),
(2, 'user@dailymeal.vn', '$2b$12$ciTestPlaceholderHashNotForProduction000000000000000000000', 'User DailyMeal', 3)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO dish_type (dish_type_id, dish_type_name) VALUES
(1, 'main'),
(2, 'soup'),
(3, 'side'),
(4, 'staple'),
(5, 'appetizer_condiment'),
(6, 'dessert')
ON CONFLICT (dish_type_id) DO NOTHING;

INSERT INTO cooking_method (cooking_method_id, method_code, method_name, description) VALUES
(1, 'braised', 'Kho / Rim', 'Kho / Rim'),
(2, 'boiled_soup', 'Nấu canh / Hầm', 'Nấu canh / Hầm'),
(3, 'boiled_steamed', 'Luộc / Hấp', 'Luộc / Hấp'),
(4, 'stir_fried', 'Xào', 'Xào'),
(5, 'pan_fried', 'Rán / Chiên', 'Rán / Chiên'),
(6, 'stewed', 'Hầm nhừ / Tiềm', 'Hầm nhừ / Tiềm'),
(7, 'grilled', 'Nướng', 'Nướng'),
(8, 'tossed_salad', 'Nộm / Trộn / Gỏi', 'Nộm / Trộn / Gỏi')
ON CONFLICT (cooking_method_id) DO NOTHING;

INSERT INTO nutrient (nutrient_id, nutrient_name, unit, description) VALUES
(1, 'water_g', 'g', 'Water per 100g'),
(2, 'energy_kcal', 'kcal', 'Energy per 100g'),
(3, 'energy_kj', 'kj', 'Energy (kJ) per 100g'),
(4, 'protein_g', 'g', 'Protein per 100g'),
(5, 'fat_g', 'g', 'Fat per 100g'),
(6, 'carb_g', 'g', 'Carbohydrate per 100g'),
(7, 'fiber_g', 'g', 'Fiber per 100g')
ON CONFLICT (nutrient_id) DO NOTHING;

INSERT INTO ingredient (ingredient_id, code, ingredient_name, food_group, market_stall, waste_rate_percent, price_per_100g) VALUES
(1, 'CI_ING_01', 'Nguyên liệu mẫu CI 1', 'Rau củ', 'Quầy rau củ', 0.0, 5000.0),
(2, 'CI_ING_02', 'Nguyên liệu mẫu CI 2', 'Thịt', 'Quầy thịt', 0.0, 15000.0)
ON CONFLICT (ingredient_id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('role', 'role_id'), COALESCE(MAX(role_id), 1)) FROM role;
SELECT setval(pg_get_serial_sequence('permission', 'permission_id'), COALESCE(MAX(permission_id), 1)) FROM permission;
SELECT setval(pg_get_serial_sequence('users', 'user_id'), COALESCE(MAX(user_id), 1)) FROM users;
SELECT setval(pg_get_serial_sequence('dish_type', 'dish_type_id'), COALESCE(MAX(dish_type_id), 1)) FROM dish_type;
SELECT setval(pg_get_serial_sequence('cooking_method', 'cooking_method_id'), COALESCE(MAX(cooking_method_id), 1)) FROM cooking_method;
SELECT setval(pg_get_serial_sequence('nutrient', 'nutrient_id'), COALESCE(MAX(nutrient_id), 1)) FROM nutrient;
SELECT setval(pg_get_serial_sequence('ingredient', 'ingredient_id'), COALESCE(MAX(ingredient_id), 1)) FROM ingredient;

COMMIT;
