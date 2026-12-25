-- Tối ưu hệ thống chỉ mục trên PostgreSQL:
-- 1. Xóa 2 index trùng lặp với UNIQUE constraint sẵn có
-- 2. Bổ sung index cho các cột khóa ngoại hay truy vấn
-- 3. Bổ sung GIN trigram index (pg_trgm) tăng tốc tìm kiếm ILIKE '%...%'

CREATE EXTENSION IF NOT EXISTS "pg_trgm";

DROP INDEX IF EXISTS idx_ingredient_code;
DROP INDEX IF EXISTS idx_recipe_step_recipe_id;

CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_eating_profile_user_id ON eating_profile(user_id);
CREATE INDEX IF NOT EXISTS idx_recipe_ingredient_ingredient_id ON recipe_ingredient(ingredient_id);
CREATE INDEX IF NOT EXISTS idx_ingredient_name_trgm ON ingredient USING gin (ingredient_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_recipe_name_trgm ON recipe USING gin (recipe_name gin_trgm_ops);
