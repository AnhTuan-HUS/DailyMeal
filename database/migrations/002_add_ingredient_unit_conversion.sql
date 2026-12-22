-- Tạo bảng quy đổi đơn vị tính nguyên liệu sang gram
CREATE TABLE IF NOT EXISTS ingredient_unit_conversion (
    ingredient_id INTEGER NOT NULL,
    unit VARCHAR(30) NOT NULL,
    grams_per_unit DECIMAL(10,2) NOT NULL,
    CONSTRAINT pk_ingredient_unit_conversion
        PRIMARY KEY (ingredient_id, unit),
    CONSTRAINT chk_grams_per_unit
        CHECK (grams_per_unit > 0),
    CONSTRAINT fk_ingredient_unit_conversion_ingredient
        FOREIGN KEY (ingredient_id)
        REFERENCES ingredient(ingredient_id)
        ON DELETE CASCADE
);
