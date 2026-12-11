import csv
import json
from collections import Counter
from pathlib import Path
from typing import Dict, List

CORE_10_NUTRIENTS: List[str] = [
    "energy_kcal",
    "protein_g",
    "carb_g",
    "fat_g",
    "fiber_g",
    "sodium_mg",
    "calcium_mg",
    "iron_mg",
    "sugar_total_g",
    "cholesterol_mg",
]

METADATA_COLS: List[str] = [
    "stt",
    "code",
    "name_vi",
    "name_en",
    "group_id",
    "group_name",
    "waste_rate_percent",
]

# 27 nguyên liệu Việt Nam bổ sung ngoài VTN_FCT_2007 (hàm lượng chuẩn trên 100g từ USDA / VTN_FCT)
EXTRA_INGREDIENTS: Dict[str, dict] = {
    "1024": {
        "name_vi": "Nui / Mì ống",
        "name_en": "Macaroni / Pasta, dry",
        "group_id": 1,
        "group_name": "Ngũ cốc và sản phẩm chế biến",
        "waste_rate_percent": 0.0,
        "energy_kcal": 371.0, "protein_g": 13.0, "carb_g": 74.7, "fat_g": 1.5, "fiber_g": 3.2,
        "sodium_mg": 6.0, "calcium_mg": 21.0, "iron_mg": 1.3, "sugar_total_g": 2.7, "cholesterol_mg": 0.0,
    },
    "4126": {
        "name_vi": "Sả tươi",
        "name_en": "Lemongrass, raw",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 10.0,
        "energy_kcal": 99.0, "protein_g": 1.8, "carb_g": 25.3, "fat_g": 0.5, "fiber_g": 0.0,
        "sodium_mg": 6.0, "calcium_mg": 65.0, "iron_mg": 8.17, "sugar_total_g": 0.0, "cholesterol_mg": 0.0,
    },
    "4127": {
        "name_vi": "Nấm đùi gà",
        "name_en": "King oyster mushroom, raw",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 5.0,
        "energy_kcal": 33.0, "protein_g": 3.3, "carb_g": 6.1, "fat_g": 0.4, "fiber_g": 2.3,
        "sodium_mg": 18.0, "calcium_mg": 3.0, "iron_mg": 1.33, "sugar_total_g": 1.1, "cholesterol_mg": 0.0,
    },
    "4128": {
        "name_vi": "Rau càng cua",
        "name_en": "Peperomia pellucida, raw",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 10.0,
        "energy_kcal": 21.0, "protein_g": 1.6, "carb_g": 3.6, "fat_g": 0.3, "fiber_g": 1.8,
        "sodium_mg": 25.0, "calcium_mg": 98.0, "iron_mg": 3.2, "sugar_total_g": 0.6, "cholesterol_mg": 0.0,
    },
    "4129": {
        "name_vi": "Rong biển / Rong sụn",
        "name_en": "Seaweed, dried",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 0.0,
        "energy_kcal": 45.0, "protein_g": 5.8, "carb_g": 5.1, "fat_g": 0.3, "fiber_g": 0.5,
        "sodium_mg": 48.0, "calcium_mg": 70.0, "iron_mg": 1.8, "sugar_total_g": 0.4, "cholesterol_mg": 0.0,
    },
    "4130": {
        "name_vi": "Rau mầm",
        "name_en": "Sprouts, raw",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 5.0,
        "energy_kcal": 30.0, "protein_g": 3.0, "carb_g": 5.9, "fat_g": 0.2, "fiber_g": 1.8,
        "sodium_mg": 6.0, "calcium_mg": 13.0, "iron_mg": 0.91, "sugar_total_g": 4.1, "cholesterol_mg": 0.0,
    },
    "4131": {
        "name_vi": "Kim chi",
        "name_en": "Kimchi",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 0.0,
        "energy_kcal": 15.0, "protein_g": 1.1, "carb_g": 2.4, "fat_g": 0.5, "fiber_g": 1.6,
        "sodium_mg": 498.0, "calcium_mg": 33.0, "iron_mg": 2.5, "sugar_total_g": 1.1, "cholesterol_mg": 0.0,
    },
    "4132": {
        "name_vi": "Khoai mỡ",
        "name_en": "Purple yam, raw",
        "group_id": 2,
        "group_name": "Khoai củ và sản phẩm chế biến",
        "waste_rate_percent": 15.0,
        "energy_kcal": 118.0, "protein_g": 1.5, "carb_g": 27.9, "fat_g": 0.2, "fiber_g": 4.1,
        "sodium_mg": 9.0, "calcium_mg": 17.0, "iron_mg": 0.54, "sugar_total_g": 0.5, "cholesterol_mg": 0.0,
    },
    "4133": {
        "name_vi": "Bông atiso",
        "name_en": "Artichoke, raw",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 20.0,
        "energy_kcal": 47.0, "protein_g": 3.3, "carb_g": 10.5, "fat_g": 0.2, "fiber_g": 5.4,
        "sodium_mg": 94.0, "calcium_mg": 44.0, "iron_mg": 1.28, "sugar_total_g": 1.0, "cholesterol_mg": 0.0,
    },
    "8062": {
        "name_vi": "Sứa biển",
        "name_en": "Jellyfish, salted/ready",
        "group_id": 8,
        "group_name": "Thủy sản và sản phẩm chế biến",
        "waste_rate_percent": 0.0,
        "energy_kcal": 36.0, "protein_g": 5.5, "carb_g": 0.0, "fat_g": 1.4, "fiber_g": 0.0,
        "sodium_mg": 969.0, "calcium_mg": 2.0, "iron_mg": 2.27, "sugar_total_g": 0.0, "cholesterol_mg": 5.0,
    },
    "9012": {
        "name_vi": "Lòng đỏ trứng muối",
        "name_en": "Salted duck egg yolk",
        "group_id": 9,
        "group_name": "Trứng và sản phẩm chế biến",
        "waste_rate_percent": 0.0,
        "energy_kcal": 340.0, "protein_g": 15.8, "carb_g": 3.6, "fat_g": 28.5, "fiber_g": 0.0,
        "sodium_mg": 850.0, "calcium_mg": 130.0, "iron_mg": 3.2, "sugar_total_g": 0.5, "cholesterol_mg": 1200.0,
    },
    "12027": {
        "name_vi": "Mật mía",
        "name_en": "Molasses / Sugar cane syrup",
        "group_id": 12,
        "group_name": "Đồ ngọt (đường, bánh, mứt, kẹo)",
        "waste_rate_percent": 0.0,
        "energy_kcal": 290.0, "protein_g": 0.0, "carb_g": 74.7, "fat_g": 0.1, "fiber_g": 0.0,
        "sodium_mg": 37.0, "calcium_mg": 205.0, "iron_mg": 4.72, "sugar_total_g": 74.7, "cholesterol_mg": 0.0,
    },
    "13024": {
        "name_vi": "Hạt nêm / Bột nêm",
        "name_en": "Seasoning powder",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 170.0, "protein_g": 12.0, "carb_g": 26.0, "fat_g": 2.0, "fiber_g": 0.0,
        "sodium_mg": 18500.0, "calcium_mg": 20.0, "iron_mg": 0.5, "sugar_total_g": 15.0, "cholesterol_mg": 0.0,
    },
    "13025": {
        "name_vi": "Bột canh / Muối tiêu gia vị",
        "name_en": "Spice salt mix",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 70.0, "protein_g": 2.5, "carb_g": 14.0, "fat_g": 0.4, "fiber_g": 0.8,
        "sodium_mg": 26000.0, "calcium_mg": 30.0, "iron_mg": 1.0, "sugar_total_g": 8.0, "cholesterol_mg": 0.0,
    },
    "13026": {
        "name_vi": "Giấm ăn",
        "name_en": "Vinegar",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 18.0, "protein_g": 0.0, "carb_g": 0.9, "fat_g": 0.0, "fiber_g": 0.0,
        "sodium_mg": 2.0, "calcium_mg": 7.0, "iron_mg": 0.03, "sugar_total_g": 0.4, "cholesterol_mg": 0.0,
    },
    "13027": {
        "name_vi": "Dầu hào",
        "name_en": "Oyster sauce",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 51.0, "protein_g": 1.4, "carb_g": 10.9, "fat_g": 0.2, "fiber_g": 0.0,
        "sodium_mg": 2733.0, "calcium_mg": 25.0, "iron_mg": 0.7, "sugar_total_g": 8.0, "cholesterol_mg": 0.0,
    },
    "13028": {
        "name_vi": "Tương cà",
        "name_en": "Tomato ketchup",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 112.0, "protein_g": 1.7, "carb_g": 25.8, "fat_g": 0.1, "fiber_g": 0.3,
        "sodium_mg": 907.0, "calcium_mg": 18.0, "iron_mg": 0.4, "sugar_total_g": 21.3, "cholesterol_mg": 0.0,
    },
    "13029": {
        "name_vi": "Hành boa-rô",
        "name_en": "Leek, raw",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 10.0,
        "energy_kcal": 61.0, "protein_g": 1.5, "carb_g": 14.2, "fat_g": 0.3, "fiber_g": 1.8,
        "sodium_mg": 20.0, "calcium_mg": 59.0, "iron_mg": 2.1, "sugar_total_g": 3.9, "cholesterol_mg": 0.0,
    },
    "13030": {
        "name_vi": "Hoa hồi / Vị thảo mộc",
        "name_en": "Star anise / Dried spices",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 337.0, "protein_g": 17.6, "carb_g": 50.0, "fat_g": 15.9, "fiber_g": 14.6,
        "sodium_mg": 16.0, "calcium_mg": 646.0, "iron_mg": 36.96, "sugar_total_g": 0.0, "cholesterol_mg": 0.0,
    },
    "13031": {
        "name_vi": "Rau thơm tổng hợp",
        "name_en": "Mixed aromatic herbs, raw",
        "group_id": 4,
        "group_name": "Rau, quả, củ dùng làm rau",
        "waste_rate_percent": 15.0,
        "energy_kcal": 25.0, "protein_g": 2.5, "carb_g": 4.0, "fat_g": 0.5, "fiber_g": 2.8,
        "sodium_mg": 40.0, "calcium_mg": 120.0, "iron_mg": 2.8, "sugar_total_g": 0.8, "cholesterol_mg": 0.0,
    },
    "13032": {
        "name_vi": "Kỷ tử",
        "name_en": "Goji berries, dried",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 349.0, "protein_g": 14.3, "carb_g": 77.1, "fat_g": 0.4, "fiber_g": 13.0,
        "sodium_mg": 298.0, "calcium_mg": 190.0, "iron_mg": 6.8, "sugar_total_g": 45.6, "cholesterol_mg": 0.0,
    },
    "13033": {
        "name_vi": "Rượu nấu ăn / Rượu trắng",
        "name_en": "Cooking wine",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 134.0, "protein_g": 0.5, "carb_g": 6.0, "fat_g": 0.0, "fiber_g": 0.0,
        "sodium_mg": 10.0, "calcium_mg": 5.0, "iron_mg": 0.1, "sugar_total_g": 3.0, "cholesterol_mg": 0.0,
    },
    "13034": {
        "name_vi": "Mù tạt",
        "name_en": "Mustard, prepared",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 60.0, "protein_g": 3.7, "carb_g": 5.8, "fat_g": 3.3, "fiber_g": 4.0,
        "sodium_mg": 1135.0, "calcium_mg": 63.0, "iron_mg": 1.6, "sugar_total_g": 0.9, "cholesterol_mg": 0.0,
    },
    "13035": {
        "name_vi": "Nước sốt trộn / Sốt ướp",
        "name_en": "Salad dressing / Marinade sauce",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 180.0, "protein_g": 1.5, "carb_g": 18.0, "fat_g": 11.0, "fiber_g": 0.3,
        "sodium_mg": 1200.0, "calcium_mg": 15.0, "iron_mg": 0.5, "sugar_total_g": 14.0, "cholesterol_mg": 5.0,
    },
    "13036": {
        "name_vi": "Bột chiên giòn / Bột chiên xù",
        "name_en": "Crispy frying batter / Breadcrumbs",
        "group_id": 1,
        "group_name": "Ngũ cốc và sản phẩm chế biến",
        "waste_rate_percent": 0.0,
        "energy_kcal": 360.0, "protein_g": 9.5, "carb_g": 76.0, "fat_g": 1.5, "fiber_g": 2.5,
        "sodium_mg": 550.0, "calcium_mg": 30.0, "iron_mg": 2.2, "sugar_total_g": 2.0, "cholesterol_mg": 0.0,
    },
    "13037": {
        "name_vi": "Sa tế / Ớt chưng",
        "name_en": "Satay chili paste",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 420.0, "protein_g": 4.0, "carb_g": 15.0, "fat_g": 38.0, "fiber_g": 4.5,
        "sodium_mg": 1400.0, "calcium_mg": 40.0, "iron_mg": 2.5, "sugar_total_g": 6.0, "cholesterol_mg": 0.0,
    },
    "13038": {
        "name_vi": "Tương đen / Tương ngọt",
        "name_en": "Hoisin sauce",
        "group_id": 13,
        "group_name": "Gia vị, nước chấm",
        "waste_rate_percent": 0.0,
        "energy_kcal": 220.0, "protein_g": 3.2, "carb_g": 44.1, "fat_g": 3.4, "fiber_g": 2.7,
        "sodium_mg": 1615.0, "calcium_mg": 30.0, "iron_mg": 1.5, "sugar_total_g": 26.8, "cholesterol_mg": 0.0,
    },
}


def to_clean_num(val: object) -> float:
    if val is None:
        return 0.0
    s = str(val).strip().replace(",", ".")
    if not s or s == "-" or s.lower() == "nan":
        return 0.0
    try:
        num = float(s)
        return num if num >= 0 else 0.0
    except ValueError:
        return 0.0


def main() -> None:
    root_dir = Path(__file__).resolve().parents[2]
    ing_dir = Path(__file__).resolve().parent
    csv_path = ing_dir / "ingredients.csv"
    md_path = ing_dir / "ingredients.md"
    names_path = ing_dir / "ingredients_names.md"
    catalog_path = root_dir / "data" / "recipes" / "processed" / "catalog.json"

    # 1. Đọc danh sách nguyên liệu gốc từ ingredients.csv
    with csv_path.open("r", encoding="utf-8-sig") as f:
        raw_rows = list(csv.DictReader(f))

    by_code: Dict[str, dict] = {}
    for r in raw_rows:
        code = r["code"].strip()
        row = {
            "code": code,
            "name_vi": r["name_vi"].strip(),
            "name_en": r.get("name_en", "").strip(),
            "group_id": int(float(r.get("group_id") or (int(code) // 1000))),
            "group_name": r.get("group_name", "").strip(),
            "waste_rate_percent": to_clean_num(r.get("waste_rate_percent")),
        }
        for col in CORE_10_NUTRIENTS:
            row[col] = to_clean_num(r.get(col))
        by_code[code] = row

    # Gộp 27 nguyên liệu Việt Nam bổ sung
    for code, extra in EXTRA_INGREDIENTS.items():
        if code not in by_code:
            row = {"code": code}
            row.update(extra)
            by_code[code] = row

    # 2. Quét toàn bộ 2,496 công thức trong data/recipes/processed/
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    used_counts: Counter[str] = Counter()
    recipe_count = 0
    for item in catalog.get("recipes", []):
        rel_path = item.get("relative_path")
        if not rel_path:
            continue
        p = root_dir / rel_path
        if not p.exists():
            continue
        recipe_count += 1
        rec_obj = json.loads(p.read_text(encoding="utf-8"))
        for ing in rec_obj.get("ingredients", []):
            used_counts[str(ing.get("id")).strip()] += 1

    missing_in_dataset = sorted(c for c in used_counts if c not in by_code)
    if missing_in_dataset:
        raise RuntimeError(f"Thiếu nguyên liệu trong dataset: {missing_in_dataset}")

    # 3. Chỉ giữ nguyên liệu xuất hiện >= 1 lần, bỏ nguyên liệu không xuất hiện
    kept_rows = []
    dropped_rows = []
    for code in sorted(by_code.keys(), key=lambda c: int(c)):
        if used_counts[code] >= 1:
            kept_rows.append(by_code[code])
        else:
            dropped_rows.append(by_code[code])

    for idx, row in enumerate(kept_rows, start=1):
        row["stt"] = idx

    # 4. Xuất ingredients.csv (17 cột: 7 metadata + 10 dinh dưỡng)
    all_cols = METADATA_COLS + CORE_10_NUTRIENTS
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=all_cols)
        writer.writeheader()
        for row in kept_rows:
            out_row = {c: row[c] for c in all_cols}
            writer.writerow(out_row)

    # 5. Xuất ingredients.md đồng bộ
    md_lines = [
        f"# Danh Mục {len(kept_rows)} Nguyên Liệu & 10 Chỉ Tiêu Dinh Dưỡng Cốt Lõi (trên 100g)",
        "",
        f"- **Số công thức đã đối chiếu:** {recipe_count}",
        f"- **Giữ lại:** {len(kept_rows)} nguyên liệu (đều xuất hiện trong công thức, gồm VTN_FCT_2007 + {sum(1 for r in kept_rows if r['code'] in EXTRA_INGREDIENTS)} nguyên liệu VN bổ sung)",
        f"- **Đã loại bỏ:** {len(dropped_rows)} nguyên liệu không xuất hiện trong bất kỳ công thức nào",
        "",
        "| " + " | ".join(all_cols) + " |",
        "| " + " | ".join(["---"] * len(all_cols)) + " |",
    ]
    for row in kept_rows:
        vals = [str(row[c]).replace("|", "\\|") for c in all_cols]
        md_lines.append("| " + " | ".join(vals) + " |")
    md_path.write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    # 6. Xuất ingredients_names.md đồng bộ
    names_lines = [
        f"# Danh Sách {len(kept_rows)} Nguyên Liệu Đang Sử Dụng",
        "",
        "| STT | Mã | Tên nguyên liệu | Nhóm thực phẩm | Số lượt dùng |",
        "| :---: | :---: | :--- | :--- | :---: |",
    ]
    for row in kept_rows:
        code = row["code"]
        names_lines.append(
            f"| {row['stt']} | {code} | {row['name_vi']} | {row['group_name']} | {used_counts[code]} |"
        )
    names_path.write_text("\n".join(names_lines) + "\n", encoding="utf-8")

    print(f"Recipes scanned: {recipe_count}")
    print(f"Kept ingredients: {len(kept_rows)} | Dropped (0 usage): {len(dropped_rows)}")
    print(f"Nutrient columns: {len(CORE_10_NUTRIENTS)} -> {CORE_10_NUTRIENTS}")
    print(f"Updated: {csv_path}, {md_path}, {names_path}")


if __name__ == "__main__":
    main()
