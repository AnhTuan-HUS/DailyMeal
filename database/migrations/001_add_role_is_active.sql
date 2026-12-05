-- Thêm cột is_active cho bảng role để hỗ trợ xóa mềm và khôi phục vai trò
ALTER TABLE role
ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
