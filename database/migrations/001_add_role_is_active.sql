-- Thêm cột is_active cho bảng role và bảng permission để hỗ trợ xóa mềm và khôi phục
ALTER TABLE role
ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE permission
ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
