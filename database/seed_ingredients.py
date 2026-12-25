import csv
import os

import psycopg2


STALL_MAP = {
    "Thịt và sản phẩm chế biến": "Quầy thịt cá",
    "Thủy sản và sản phẩm chế biến": "Quầy thịt cá",
    "Trứng và sản phẩm chế biến": "Quầy thịt cá",
    "Rau, quả, củ dùng làm rau": "Quầy rau củ",
    "Quả chín": "Quầy rau củ",
    "Khoai củ và sản phẩm chế biến": "Quầy rau củ",
    "Gia vị, nước chấm": "Quầy gia vị & đồ khô",
    "Dầu, mỡ, bơ": "Quầy gia vị & đồ khô",
    "Hạt, quả giàu đạm, béo và sản phẩm chế biến": "Quầy gia vị & đồ khô",
    "Ngũ cốc và sản phẩm chế biến": "Quầy gia vị & đồ khô",
    "Đồ ngọt (đường, bánh, mứt, kẹo)": "Quầy gia vị & đồ khô",
    "Nước giải khát, bia, rượu": "Quầy gia vị & đồ khô",
    "Đồ hộp": "Quầy đậu phụ & chế biến",
    "Sữa và sản phẩm chế biến": "Quầy đậu phụ & chế biến",
}


def load_ingredients():
    with open("/ingredients.csv", encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        required_columns = {
            "code",
            "name_vi",
            "group_name",
            "waste_rate_percent",
            "name_en",
        }
        if not required_columns.issubset(reader.fieldnames or []):
            raise ValueError("Ingredient CSV is missing required columns")

        ingredients = []
        for row in reader:
            code = row["code"].strip()
            food_group = row["group_name"].strip()
            ingredients.append(
                (
                    int(code),
                    code,
                    row["name_vi"].strip(),
                    food_group,
                    STALL_MAP.get(food_group, "Quầy gia vị & đồ khô"),
                    float(row["waste_rate_percent"] or 0),
                    row["name_en"].strip() or None,
                )
            )
    return ingredients


def seed_ingredients():
    ingredients = load_ingredients()
    connection = psycopg2.connect(
        **{
            "host": os.environ["POSTGRES_SERVER"],
            "port": os.environ["POSTGRES_PORT"],
            "user": os.environ["POSTGRES_USER"],
            "password": os.environ["POSTGRES_PASSWORD"],
            "dbname": os.environ["POSTGRES_DB"],
        }
    )
    try:
        with connection:
            with connection.cursor() as cursor:
                cursor.executemany(
                    """
                    INSERT INTO ingredient (
                        ingredient_id, code, ingredient_name, food_group,
                        market_stall, waste_rate_percent, description
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (code) DO UPDATE SET
                        ingredient_name = EXCLUDED.ingredient_name,
                        food_group = EXCLUDED.food_group,
                        market_stall = EXCLUDED.market_stall,
                        waste_rate_percent = EXCLUDED.waste_rate_percent,
                        description = EXCLUDED.description
                    """,
                    ingredients,
                )
                cursor.execute(
                    """
                    SELECT setval(
                        pg_get_serial_sequence('ingredient', 'ingredient_id'),
                        COALESCE(MAX(ingredient_id), 1)
                    )
                    FROM ingredient
                    """
                )
        with connection.cursor() as cursor:
            with open("/seed_prices.sql", encoding="utf-8") as file:
                cursor.execute(file.read())
    finally:
        connection.close()


if __name__ == "__main__":
    seed_ingredients()
