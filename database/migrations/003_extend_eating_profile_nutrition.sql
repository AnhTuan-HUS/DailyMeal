-- Bổ sung 3 trường cá nhân hoá phục vụ tính nhu cầu dinh dưỡng cho bảng eating_profile
-- - birth_year: năm sinh (cho phép NULL để giữ tương thích hồ sơ cũ)
-- - sex: giới tính sinh học MALE | FEMALE (cho phép NULL để giữ tương thích hồ sơ cũ)
-- - activity_level: mức độ vận động LIGHT | MODERATE | HEAVY (mặc định 'LIGHT')

ALTER TABLE eating_profile
    ADD COLUMN IF NOT EXISTS birth_year INTEGER,
    ADD COLUMN IF NOT EXISTS sex VARCHAR(10),
    ADD COLUMN IF NOT EXISTS activity_level VARCHAR(20) NOT NULL DEFAULT 'LIGHT';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_eating_profile_birth_year'
    ) THEN
        ALTER TABLE eating_profile
            ADD CONSTRAINT chk_eating_profile_birth_year
            CHECK (birth_year IS NULL OR (birth_year >= 1900 AND birth_year <= 2100));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_eating_profile_sex'
    ) THEN
        ALTER TABLE eating_profile
            ADD CONSTRAINT chk_eating_profile_sex
            CHECK (sex IS NULL OR sex IN ('MALE', 'FEMALE'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_eating_profile_activity_level'
    ) THEN
        ALTER TABLE eating_profile
            ADD CONSTRAINT chk_eating_profile_activity_level
            CHECK (activity_level IN ('LIGHT', 'MODERATE', 'HEAVY'));
    END IF;
END $$;
