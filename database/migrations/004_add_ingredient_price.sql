-- Bổ sung 3 cột lưu đơn giá tham chiếu của nguyên liệu vào bảng ingredient
-- - price_per_100g: Đơn giá bán lẻ tham chiếu trên 100g mua vào (VNĐ/100g)
-- - price_source: Nguồn giá (cooponline.vn | thitruongnongsan.gov.vn | google_search_market_avg)
-- - price_updated_at: Ngày thu thập / tìm kiếm giá tham chiếu

ALTER TABLE ingredient
    ADD COLUMN IF NOT EXISTS price_per_100g NUMERIC(12, 2) NOT NULL DEFAULT 0.0,
    ADD COLUMN IF NOT EXISTS price_source VARCHAR(100),
    ADD COLUMN IF NOT EXISTS price_updated_at DATE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_ingredient_price_per_100g'
    ) THEN
        ALTER TABLE ingredient
            ADD CONSTRAINT chk_ingredient_price_per_100g
            CHECK (price_per_100g >= 0);
    END IF;
END $$;
