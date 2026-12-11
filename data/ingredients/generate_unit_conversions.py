import csv
import re
from collections import Counter
from pathlib import Path
from typing import Dict, Tuple

# Mức 1 (VDD / USDA / EXACT) và Mức 2 (ESTIMATED_ITEM) cho các cặp (ingredient_id, unit) phổ biến
EXACT_CONVERSIONS: Dict[Tuple[int, str], Tuple[float, str]] = {
    # Nhóm chuẩn Viện Dinh dưỡng (VDD) & chính xác (EXACT)
    (9001, "quả"): (47.0, "VDD"),       # Trứng gà
    (9007, "quả"): (13.5, "VDD"),       # Trứng chim cút (4 quả = 54g)
    (4005, "quả"): (80.0, "VDD"),       # Cà chua
    (2014, "củ"): (100.0, "VDD"),       # Khoai tây
    (1007, "quả"): (117.0, "VDD"),      # Ngô bắp tươi
    (1007, "bắp"): (117.0, "VDD"),      # Ngô bắp tươi
    (5051, "quả"): (80.0, "VDD"),       # Táo tây
    (3025, "miếng"): (26.0, "VDD"),     # Đậu phụ (2 miếng = 52g)
    (14001, "lon"): (330.0, "EXACT"),   # Bia lon 330ml
    # Nhóm chuẩn USDA FoodData Central
    (9004, "quả"): (65.0, "USDA"),      # Trứng vịt
    (4103, "tép"): (5.0, "USDA"),       # Tỏi ta (1 tép)
    (4103, "củ"): (35.0, "USDA"),       # Tỏi ta (1 củ)
    (4039, "củ"): (150.0, "USDA"),      # Hành tây
    (4007, "củ"): (100.0, "USDA"),      # Cà rốt
    (4062, "quả"): (100.0, "USDA"),     # Ớt ngọt (ớt chuông)
    (4027, "quả"): (150.0, "USDA"),     # Dưa chuột
    (4038, "cây"): (15.0, "USDA"),      # Hành lá
    (4123, "cái"): (15.0, "USDA"),      # Nấm hương tươi
    (4099, "cái"): (400.0, "USDA"),     # Súp lơ trắng
    # Nhóm ước lượng theo nguyên liệu cụ thể (ESTIMATED_ITEM - chuẩn chợ Việt Nam)
    (5055, "quả"): (250.0, "ESTIMATED_ITEM"),   # Xoài chín
    (3025, "bìa"): (150.0, "ESTIMATED_ITEM"),   # Đậu phụ (1 bìa)
    (4103, "nhánh"): (5.0, "ESTIMATED_ITEM"),   # Tỏi ta (nhánh)
    (4037, "củ"): (15.0, "ESTIMATED_ITEM"),     # Hành củ tươi (hành tím)
    (4037, "tép"): (5.0, "ESTIMATED_ITEM"),     # Hành củ tươi (tép)
    (5003, "quả"): (35.0, "ESTIMATED_ITEM"),    # Chanh
    (4126, "cây"): (20.0, "ESTIMATED_ITEM"),    # Sả tươi
    (4126, "củ"): (20.0, "ESTIMATED_ITEM"),     # Sả tươi
    (4126, "nhánh"): (15.0, "ESTIMATED_ITEM"),  # Sả tươi
    (4126, "tép"): (10.0, "ESTIMATED_ITEM"),    # Sả tươi
    (13003, "củ"): (40.0, "ESTIMATED_ITEM"),    # Gừng tươi
    (13003, "nhánh"): (15.0, "ESTIMATED_ITEM"), # Gừng tươi
    (13003, "lát"): (5.0, "ESTIMATED_ITEM"),    # Gừng tươi
    (13003, "tép"): (10.0, "ESTIMATED_ITEM"),   # Gừng tươi
    (13003, "cái"): (25.0, "ESTIMATED_ITEM"),   # Gừng tươi
    (4038, "nhánh"): (10.0, "ESTIMATED_ITEM"),  # Hành lá
    (4038, "tép"): (10.0, "ESTIMATED_ITEM"),    # Hành lá
    (7013, "con"): (1200.0, "ESTIMATED_ITEM"),  # Thịt gà ta (nguyên con)
    (7013, "cái"): (120.0, "ESTIMATED_ITEM"),   # Thịt gà ta (1 đùi/cánh/miếng lớn)
    (7013, "miếng"): (40.0, "ESTIMATED_ITEM"),  # Thịt gà ta (1 miếng)
    (8018, "con"): (250.0, "ESTIMATED_ITEM"),   # Cá nạc
    (8029, "con"): (800.0, "ESTIMATED_ITEM"),   # Cá trắm cỏ
    (8012, "con"): (80.0, "ESTIMATED_ITEM"),    # Cá khô
    (7054, "cái"): (300.0, "ESTIMATED_ITEM"),   # Tai lợn
    (5014, "quả"): (600.0, "ESTIMATED_ITEM"),   # Dứa ta
    (4002, "quả"): (500.0, "ESTIMATED_ITEM"),   # Bí đao (bí xanh)
    (1010, "cái"): (10.0, "ESTIMATED_ITEM"),    # Bánh đa nem
    (14006, "quả"): (300.0, "ESTIMATED_ITEM"),  # Nước dừa non tươi
    (13036, "gói"): (150.0, "ESTIMATED_ITEM"),  # Bột chiên giòn / Bột chiên xù
    (13001, "gói"): (10.0, "ESTIMATED_ITEM"),   # Cary bột
    (13008, "quả"): (5.0, "ESTIMATED_ITEM"),    # Ớt khô bột (1 quả ớt)
    (13021, "quả"): (10.0, "ESTIMATED_ITEM"),   # Tương ớt
    (13004, "cái"): (2.0, "ESTIMATED_ITEM"),    # Hạt tiêu
    (4081, "nhánh"): (5.0, "ESTIMATED_ITEM"),   # Rau mùi
    (4088, "cái"): (5.0, "ESTIMATED_ITEM"),     # Rau răm
    (13029, "cái"): (40.0, "ESTIMATED_ITEM"),   # Hành boa-rô
    (13029, "gói"): (100.0, "ESTIMATED_ITEM"),  # Hành boa-rô
    (4016, "bắp"): (250.0, "ESTIMATED_ITEM"),   # Cải xanh
    (4016, "củ"): (150.0, "ESTIMATED_ITEM"),    # Cải xanh
    (4051, "cái"): (30.0, "ESTIMATED_ITEM"),    # Măng khô
    (3023, "miếng"): (30.0, "ESTIMATED_ITEM"),  # Bột đậu xanh
    (13031, "cái"): (10.0, "ESTIMATED_ITEM"),   # Rau thơm tổng hợp
    # Bổ sung sửa các ca sai lệch từ 5 lượt trở lên
    (4095, "quả"): (15.0, "ESTIMATED_ITEM"),    # Sấu xanh
    (8020, "con"): (120.0, "ESTIMATED_ITEM"),   # Cá nục
    (8026, "lát"): (120.0, "ESTIMATED_ITEM"),   # Cá thu (khứa/lát)
    (8018, "lát"): (100.0, "ESTIMATED_ITEM"),   # Cá nạc (khứa/lát)
    (8018, "miếng"): (80.0, "ESTIMATED_ITEM"),  # Cá nạc (miếng)
    (8051, "con"): (25.0, "ESTIMATED_ITEM"),    # Tôm biển
    (9002, "quả"): (18.0, "VDD"),               # Lòng đỏ trứng gà
    (9001, "cái"): (47.0, "VDD"),               # Trứng gà
    (4038, "củ"): (12.0, "ESTIMATED_ITEM"),     # Hành lá (phần củ)
    (4001, "quả"): (600.0, "ESTIMATED_ITEM"),   # Bầu
    (4033, "quả"): (600.0, "ESTIMATED_ITEM"),   # Đu đủ xanh
    (5017, "quả"): (600.0, "ESTIMATED_ITEM"),   # Đu đủ chín
    (4003, "quả"): (800.0, "ESTIMATED_ITEM"),   # Bí ngô
    (4003, "cái"): (200.0, "ESTIMATED_ITEM"),   # Bí ngô (miếng/khúc)
    (4054, "quả"): (200.0, "ESTIMATED_ITEM"),   # Mướp
    (4099, "cây"): (400.0, "USDA"),             # Súp lơ trắng
    (13030, "cái"): (2.0, "ESTIMATED_ITEM"),    # Hoa hồi / Vị thảo mộc
    (1003, "lon"): (250.0, "ESTIMATED_ITEM"),   # Gạo tẻ (lon đong)
    (4081, "cái"): (8.0, "ESTIMATED_ITEM"),     # Rau mùi
    (4081, "cây"): (8.0, "ESTIMATED_ITEM"),     # Rau mùi
    (4094, "cái"): (8.0, "ESTIMATED_ITEM"),     # Rau thơm
    (4090, "cây"): (150.0, "ESTIMATED_ITEM"),   # Rau xà lách
    (4090, "cái"): (150.0, "ESTIMATED_ITEM"),   # Rau xà lách
    (3025, "cái"): (150.0, "ESTIMATED_ITEM"),   # Đậu phụ
    (4007, "quả"): (100.0, "USDA"),             # Cà rốt
    (5002, "quả"): (150.0, "USDA"),             # Cam
    (4009, "quả"): (150.0, "ESTIMATED_ITEM"),   # Cà tím
    (4045, "quả"): (80.0, "ESTIMATED_ITEM"),    # Khế
    (4055, "quả"): (150.0, "ESTIMATED_ITEM"),   # Mướp đắng
    (4124, "cái"): (15.0, "USDA"),              # Nấm mỡ
    (1022, "gói"): (80.0, "ESTIMATED_ITEM"),    # Mỳ sợi
    (4096, "củ"): (250.0, "ESTIMATED_ITEM"),    # Su hào
    (1012, "cái"): (80.0, "ESTIMATED_ITEM"),    # Bánh mỳ
    (2008, "củ"): (150.0, "ESTIMATED_ITEM"),    # Khoai lang
    (4098, "quả"): (250.0, "ESTIMATED_ITEM"),   # Su su
    (4019, "quả"): (80.0, "VDD"),               # Chuối xanh
    (5043, "quả"): (40.0, "ESTIMATED_ITEM"),    # Quả cóc
    (4101, "cái"): (8.0, "ESTIMATED_ITEM"),     # Thìa là
    (4102, "cái"): (8.0, "ESTIMATED_ITEM"),     # Tía tô
    (4102, "cây"): (8.0, "ESTIMATED_ITEM"),     # Tía tô
    (7018, "miếng"): (50.0, "ESTIMATED_ITEM"),  # Thịt lợn nửa nạc nửa mỡ
    (4015, "cây"): (80.0, "ESTIMATED_ITEM"),    # Cải thìa
    (4016, "cây"): (80.0, "ESTIMATED_ITEM"),    # Cải xanh
    (4016, "bó"): (300.0, "ESTIMATED_ITEM"),    # Cải xanh
    (4016, "cái"): (80.0, "ESTIMATED_ITEM"),    # Cải xanh
    (4043, "cái"): (300.0, "ESTIMATED_ITEM"),   # Hoa chuối
    (3001, "quả"): (300.0, "ESTIMATED_ITEM"),   # Cùi dừa già
    (8062, "gói"): (250.0, "ESTIMATED_ITEM"),   # Sứa biển
    (5003, "tép"): (5.0, "ESTIMATED_ITEM"),     # Chanh (múi/tép)
    (13003, "miếng"): (15.0, "ESTIMATED_ITEM"), # Gừng tươi (miếng)
    (13024, "cái"): (5.0, "ESTIMATED_ITEM"),    # Hạt nêm
    (13035, "gói"): (50.0, "ESTIMATED_ITEM"),   # Nước sốt trộn
    (4124, "gói"): (150.0, "ESTIMATED_ITEM"),   # Nấm mỡ (gói)
    (4018, "nhánh"): (25.0, "ESTIMATED_ITEM"),  # Cần tây
    (4018, "cây"): (40.0, "ESTIMATED_ITEM"),    # Cần tây
    (5014, "cái"): (600.0, "ESTIMATED_ITEM"),   # Dứa ta
    (4103, "cái"): (35.0, "USDA"),              # Tỏi ta
    (6001, "quả"): (200.0, "ESTIMATED_ITEM"),   # Quả bơ (bị map vào mã Bơ)
    # Nhóm quy đổi thể tích ml -> g (g/ml theo USDA / đặc trưng nguyên liệu)
    (14008, "ml"): (1.00, "EXACT"),             # Nước khoáng
    (14006, "ml"): (1.00, "USDA"),              # Nước dừa non tươi
    (14005, "ml"): (1.04, "USDA"),              # Nước cam tươi
    (14001, "ml"): (1.01, "USDA"),              # Bia (cồn 4,5 g)
    (14004, "ml"): (1.04, "USDA"),              # Coca cola
    (14012, "ml"): (0.95, "USDA"),              # Rượu trắng (cồn 39 g)
    (13033, "ml"): (0.98, "ESTIMATED_ITEM"),    # Rượu nấu ăn / Rượu trắng
    (13015, "ml"): (1.20, "USDA"),              # Nước mắm loại I
    (13022, "ml"): (1.15, "USDA"),              # Xì dầu
    (13027, "ml"): (1.20, "USDA"),              # Dầu hào
    (13021, "ml"): (1.15, "USDA"),              # Tương ớt
    (13028, "ml"): (1.15, "USDA"),              # Tương cà
    (13026, "ml"): (1.01, "USDA"),              # Giấm ăn
    (13035, "ml"): (1.10, "ESTIMATED_ITEM"),    # Nước sốt trộn / Sốt ướp
    (13023, "ml"): (0.95, "USDA"),              # Sốt mayonnaise
    (13038, "ml"): (1.20, "USDA"),              # Tương đen / Tương ngọt
    (13019, "ml"): (1.15, "ESTIMATED_ITEM"),    # Tương ngô
    (13020, "ml"): (1.15, "ESTIMATED_ITEM"),    # Tương nếp
    (13034, "ml"): (1.05, "USDA"),              # Mù tạt
    (13037, "ml"): (0.95, "ESTIMATED_ITEM"),    # Sa tế / Ớt chưng
    (6002, "ml"): (0.92, "USDA"),               # Dầu thảo mộc (Lạc, vừng, cám)
    (6012, "ml"): (0.92, "USDA"),               # Dầu mè
    (6014, "ml"): (0.92, "USDA"),               # Dầu oliu
    (6004, "ml"): (0.92, "USDA"),               # Mỡ lợn nước
    (6009, "ml"): (0.92, "USDA"),               # Dầu dừa
    (6001, "ml"): (0.91, "USDA"),               # Bơ
    (10001, "ml"): (1.03, "USDA"),              # Sữa bò tươi
    (12026, "ml"): (1.42, "USDA"),              # Mật ong
    (12027, "ml"): (1.40, "USDA"),              # Mật mía
    (12014, "ml"): (0.85, "USDA"),              # Đường kính
    (13005, "ml"): (1.20, "USDA"),              # Muối
    (13024, "ml"): (1.00, "ESTIMATED_ITEM"),    # Hạt nêm / Bột nêm
    (13025, "ml"): (1.00, "ESTIMATED_ITEM"),    # Bột canh / Muối tiêu gia vị
    (5003, "ml"): (1.03, "USDA"),               # Chanh (nước cốt chanh)
    (1003, "ml"): (0.80, "USDA"),               # Gạo tẻ
    (1001, "ml"): (0.80, "USDA"),               # Gạo nếp
    (2020, "ml"): (0.55, "ESTIMATED_ITEM"),     # Bột sắn
    (3023, "ml"): (0.55, "ESTIMATED_ITEM"),     # Bột đậu xanh
    (13036, "ml"): (0.55, "ESTIMATED_ITEM"),    # Bột chiên giòn / Bột chiên xù
    (13001, "ml"): (0.50, "ESTIMATED_ITEM"),    # Cary bột
    (13004, "ml"): (0.50, "ESTIMATED_ITEM"),    # Hạt tiêu
    (13008, "ml"): (0.50, "ESTIMATED_ITEM"),    # Ớt khô bột
}

# Mức 3: Quy đổi fallback theo đơn vị mặc định
UNIT_TO_GRAMS_DEFAULT: Dict[str, float] = {
    "ml": 1.0,
    "tép": 5.0,
    "nhánh": 10.0,
    "lát": 10.0,
    "cây": 20.0,
    "cái": 40.0,
    "miếng": 50.0,
    "củ": 50.0,
    "gói": 50.0,
    "quả": 60.0,
    "con": 80.0,
    "bìa": 150.0,
    "hộp": 150.0,
    "bắp": 200.0,
    "bó": 250.0,
    "lon": 330.0,
}


def estimate_by_group(unit: str, food_group: str, ingredient_name: str = "") -> float:
    """Quy đổi fallback theo `(ingredient_name, food_group, unit)` -> `UNIT_TO_GRAMS_DEFAULT`."""
    u = unit.strip().lower()
    fg = food_group.strip().lower()
    name = ingredient_name.strip().lower()

    if u == "con":
        if "gà" in name or "vịt" in name or "ngan" in name:
            return 1200.0
        if "cá" in name or "lươn" in name or "ếch" in name:
            return 150.0
        if "tôm" in name or "cua" in name or "mực" in name or "thủy sản" in fg:
            return 30.0
    elif u == "lát":
        if "cá" in name or "thịt" in name or "chả" in name:
            return 120.0
        return 10.0
    elif u == "quả":
        if "lòng đỏ" in name:
            return 18.0
        if "sấu" in name or "ớt" in name or "tắc" in name or "quất" in name or "chanh" in name:
            return 15.0
        if "bầu" in name or "bí" in name or "đu đủ" in name or "dưa hấu" in name or "dứa" in name:
            return 600.0
        if "mướp" in name or "dưa chuột" in name or "cà tím" in name or "su su" in name:
            return 180.0
        if "bơ" in name:
            return 200.0
        if "trứng" in fg or "trứng" in name:
            return 55.0
        if "gia vị" in fg:
            return 15.0
        if "rau" in fg or "quả" in fg:
            return 100.0
    elif u == "củ":
        if "hành lá" in name:
            return 12.0
        if "hành" in name or "tỏi" in name or "gừng" in name or "nghệ" in name or "riềng" in name or "gia vị" in fg:
            return 25.0
        if "khoai" in name or "cà rốt" in name or "su hào" in name or "củ cải" in name or "khoai" in fg:
            return 120.0
    elif u == "cái":
        if "hoa hồi" in name or "thảo quả" in name or "quế" in name or "tiêu" in name or "ớt" in name:
            return 2.0
        if any(k in name for k in ("rau", "thìa là", "tía tô", "húng", "mùi", "lá")):
            return 8.0
        if "súp lơ" in name or "bắp cải" in name:
            return 400.0
    elif u == "cây":
        if "súp lơ" in name:
            return 400.0
        if "xà lách" in name or "cải" in name:
            return 150.0
    elif u == "lon":
        if "gạo" in name:
            return 250.0
        return 330.0
    elif u == "ml":
        if "dầu" in fg or "mỡ" in fg or "dầu" in name or "mỡ" in name:
            return 0.92
        if "mật" in name:
            return 1.40
        if "sữa" in fg or "sữa" in name:
            return 1.03
        if any(k in name for k in ("nước mắm", "dầu hào", "xì dầu", "tương")):
            return 1.15
        if "rượu" in name:
            return 0.97
        if "bột" in name:
            return 0.55
        if "gạo" in name:
            return 0.80
        return 1.0

    return UNIT_TO_GRAMS_DEFAULT.get(u, 50.0)


def main() -> None:
    root_dir = Path(__file__).resolve().parents[2]
    seed_path = root_dir / "database" / "seeds" / "seed_data.sql"
    out_dir = Path(__file__).resolve().parent
    out_path = out_dir / "unit_conversions.csv"
    md_path = out_dir / "unit_conversions.md"

    text = seed_path.read_text(encoding="utf-8")

    # 1. Trích danh sách nguyên liệu từ seed_data.sql
    ing_map: Dict[int, Tuple[str, str]] = {}
    for m in re.finditer(
        r"INSERT INTO ingredient \(.*?\) VALUES \((\d+),\s*'[^']*',\s*'([^']+)',\s*'([^']+)'",
        text,
    ):
        ing_map[int(m.group(1))] = (m.group(2), m.group(3))

    # 2. Đếm tần suất mọi cặp (ingredient_id, unit) khác 'g' trong recipe_ingredient
    start = text.index("INSERT INTO recipe_ingredient")
    sub = text[start:]
    counts: Counter[Tuple[int, str]] = Counter()
    for iid_str, unit in re.findall(
        r"\(\d+,\s*(\d+),\s*[\d\.]+,\s*'([^']+)'\)", sub
    ):
        if unit != "g":
            counts[(int(iid_str), unit)] += 1

    # 3. Gán hệ số quy đổi và sắp xếp theo tần suất giảm dần
    rows = []
    source_counter: Counter[str] = Counter()
    exact_usage = 0
    total_usage = sum(counts.values())

    sorted_pairs = sorted(counts.items(), key=lambda x: (-x[1], x[0][0], x[0][1]))
    for (iid, unit), usage_count in sorted_pairs:
        ing_name, food_group = ing_map.get(iid, ("Unknown", "Unknown"))
        if (iid, unit) in EXACT_CONVERSIONS:
            grams, source_type = EXACT_CONVERSIONS[(iid, unit)]
            exact_usage += usage_count
        else:
            grams = estimate_by_group(unit, food_group, ing_name)
            source_type = "ESTIMATED_GROUP"

        if grams <= 0:
            raise ValueError(f"Invalid grams_per_unit <= 0 for ({iid}, {unit}): {grams}")

        source_counter[source_type] += 1
        rows.append(
            {
                "ingredient_id": iid,
                "ingredient_name": ing_name,
                "food_group": food_group,
                "unit": unit,
                "grams_per_unit": grams,
                "source_type": source_type,
                "usage_count": usage_count,
            }
        )

    # 4. Xuất CSV UTF-8 with BOM để mở chuẩn trên Excel và Python
    with out_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "ingredient_id",
                "ingredient_name",
                "food_group",
                "unit",
                "grams_per_unit",
                "source_type",
                "usage_count",
            ],
        )
        writer.writeheader()
        writer.writerows(rows)

    pct = (exact_usage / total_usage * 100.0) if total_usage else 0.0

    # 5. Xuất bản Markdown dễ đọc
    md_lines = [
        "# Bảng Quy Đổi Đơn Vị Nguyên Liệu Sang Gram",
        "",
        f"- **Tổng số cặp `(ingredient_id, unit)` (ngoài `g`):** {len(rows)}",
        f"- **Tổng số lượt xuất hiện trong `recipe_ingredient`:** {total_usage}",
        f"- **Tỷ lệ lượt dùng được chuẩn hóa riêng (`VDD` / `USDA` / `EXACT` / `ESTIMATED_ITEM`):** {exact_usage}/{total_usage} ({pct:.1f}%)",
        "",
        "## Quy ước nguồn (`source_type`)",
        f"- `VDD` ({source_counter['VDD']} cặp): Theo tài liệu Đơn vị chuyển đổi thực phẩm của Viện Dinh dưỡng Quốc gia.",
        f"- `USDA` ({source_counter['USDA']} cặp): Theo dữ liệu khẩu phần USDA FoodData Central.",
        f"- `EXACT` ({source_counter['EXACT']} cặp): Quy đổi định lượng chuẩn đóng gói.",
        f"- `ESTIMATED_ITEM` ({source_counter['ESTIMATED_ITEM']} cặp): Ước lượng theo nguyên liệu cụ thể (chuẩn chợ Việt Nam).",
        f"- `ESTIMATED_GROUP` ({source_counter['ESTIMATED_GROUP']} cặp): Ước lượng fallback theo `(nhóm thực phẩm, đơn vị)`.",
        "",
        "## Bảng chi tiết",
        "",
        "| STT | ID | Nguyên liệu | Nhóm thực phẩm | Đơn vị | Gram / 1 đơn vị | Nguồn | Số lượt dùng |",
        "| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: |",
    ]
    for idx, row in enumerate(rows, start=1):
        name = str(row["ingredient_name"]).replace("|", "\\|")
        fg = str(row["food_group"]).replace("|", "\\|")
        md_lines.append(
            f"| {idx} | {row['ingredient_id']} | {name} | {fg} | {row['unit']} | {row['grams_per_unit']} | {row['source_type']} | {row['usage_count']} |"
        )
    md_path.write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    print(f"Generated: {out_path}")
    print(f"Generated: {md_path}")
    print(f"Total pairs: {len(rows)} (Total usages: {total_usage})")
    print(f"By source_type: {dict(source_counter)}")
    print(f"Level 1+2 usage coverage: {exact_usage}/{total_usage} ({pct:.1f}%)")


if __name__ == "__main__":
    main()
