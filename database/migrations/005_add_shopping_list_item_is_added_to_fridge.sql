-- Thêm cột is_added_to_fridge cho bảng shopping_list_item để đảm bảo mỗi mặt hàng chỉ cộng dồn vào tủ lạnh tối đa 1 lần
ALTER TABLE shopping_list_item
ADD COLUMN IF NOT EXISTS is_added_to_fridge BOOLEAN NOT NULL DEFAULT FALSE;
