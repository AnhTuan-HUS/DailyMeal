from datetime import date
from typing import Dict, List, Optional, Tuple

# Default meal energy shares (heuristic convention to split daily RDA into 1 meal)
MEAL_SHARE_MAP: Dict[str, float] = {
    "BREAKFAST": 0.25,
    "LUNCH": 0.35,
    "DINNER": 0.35,
    "FULL_DAY": 1.0,
}

# Vietnam RDA 2016 (SEAPHN_2023 Table 5) — Energy (kcal/day)
# Key: (age_group, sex) -> {"LIGHT": kcal, "MODERATE": kcal, "HEAVY": kcal}
# Note: adult/elderly rows (20+) match docs/research_papers/README.md Table 5 verbatim.
_EER_TABLE: Dict[Tuple[str, str], Dict[str, float]] = {
    ("1-2", "MALE"): {"LIGHT": 1000, "MODERATE": 1000, "HEAVY": 1000},
    ("1-2", "FEMALE"): {"LIGHT": 950, "MODERATE": 950, "HEAVY": 950},
    ("3-5", "MALE"): {"LIGHT": 1300, "MODERATE": 1300, "HEAVY": 1300},
    ("3-5", "FEMALE"): {"LIGHT": 1250, "MODERATE": 1250, "HEAVY": 1250},
    ("6-7", "MALE"): {"LIGHT": 1570, "MODERATE": 1570, "HEAVY": 1570},
    ("6-7", "FEMALE"): {"LIGHT": 1460, "MODERATE": 1460, "HEAVY": 1460},
    ("8-9", "MALE"): {"LIGHT": 1820, "MODERATE": 1820, "HEAVY": 1820},
    ("8-9", "FEMALE"): {"LIGHT": 1730, "MODERATE": 1730, "HEAVY": 1730},
    ("10-11", "MALE"): {"LIGHT": 2150, "MODERATE": 2150, "HEAVY": 2150},
    ("10-11", "FEMALE"): {"LIGHT": 1980, "MODERATE": 1980, "HEAVY": 1980},
    ("12-14", "MALE"): {"LIGHT": 2500, "MODERATE": 2500, "HEAVY": 2500},
    ("12-14", "FEMALE"): {"LIGHT": 2310, "MODERATE": 2310, "HEAVY": 2310},
    ("15-19", "MALE"): {"LIGHT": 2820, "MODERATE": 2820, "HEAVY": 3140},
    ("15-19", "FEMALE"): {"LIGHT": 2110, "MODERATE": 2110, "HEAVY": 2340},
    ("20-29", "MALE"): {"LIGHT": 2200, "MODERATE": 2570, "HEAVY": 2940},
    ("20-29", "FEMALE"): {"LIGHT": 1760, "MODERATE": 2050, "HEAVY": 2340},
    ("30-49", "MALE"): {"LIGHT": 2010, "MODERATE": 2350, "HEAVY": 2680},
    ("30-49", "FEMALE"): {"LIGHT": 1730, "MODERATE": 2010, "HEAVY": 2300},
    ("50-69", "MALE"): {"LIGHT": 2000, "MODERATE": 2330, "HEAVY": 2660},
    ("50-69", "FEMALE"): {"LIGHT": 1700, "MODERATE": 1980, "HEAVY": 2260},
    ("70+", "MALE"): {"LIGHT": 1870, "MODERATE": 2190, "HEAVY": 2520},
    ("70+", "FEMALE"): {"LIGHT": 1550, "MODERATE": 1820, "HEAVY": 2090},
}

# Vietnam RDA 2016 (SEAPHN_2023 Table 6, 23, 24 [10% bioavailability], 27)
# Key: (age_group, sex) -> (protein_g_min, calcium_mg, iron_mg, sodium_mg_max, fiber_g)
_NUTRIENT_TABLE: Dict[Tuple[str, str], Tuple[float, float, float, float, float]] = {
    ("1-2", "MALE"): (20.0, 500.0, 5.8, 900.0, 10.0),
    ("1-2", "FEMALE"): (20.0, 500.0, 5.8, 900.0, 10.0),
    ("3-5", "MALE"): (25.0, 600.0, 5.4, 1100.0, 14.0),
    ("3-5", "FEMALE"): (25.0, 600.0, 5.4, 1100.0, 14.0),
    ("6-7", "MALE"): (33.0, 650.0, 7.2, 1300.0, 16.0),
    ("6-7", "FEMALE"): (33.0, 650.0, 7.2, 1300.0, 16.0),
    ("8-9", "MALE"): (40.0, 700.0, 9.0, 1500.0, 17.0),
    ("8-9", "FEMALE"): (40.0, 700.0, 9.0, 1500.0, 17.0),
    ("10-11", "MALE"): (50.0, 1000.0, 11.2, 1700.0, 19.0),
    ("10-11", "FEMALE"): (48.0, 1000.0, 11.8, 1700.0, 19.0),
    ("12-14", "MALE"): (65.0, 1000.0, 14.6, 2000.0, 20.0),
    ("12-14", "FEMALE"): (60.0, 1000.0, 20.6, 2000.0, 20.0),
    ("15-19", "MALE"): (73.0, 1000.0, 18.8, 2000.0, 21.0),
    ("15-19", "FEMALE"): (60.0, 1000.0, 26.1, 2000.0, 21.0),
    ("20-29", "MALE"): (69.0, 800.0, 11.9, 2000.0, 21.0),
    ("20-29", "FEMALE"): (60.0, 800.0, 26.1, 2000.0, 21.0),
    ("30-49", "MALE"): (68.0, 800.0, 11.9, 2000.0, 21.0),
    ("30-49", "FEMALE"): (60.0, 800.0, 26.1, 2000.0, 21.0),
    ("50-69", "MALE"): (70.0, 900.0, 11.9, 2000.0, 21.0),
    ("50-69", "FEMALE"): (62.0, 900.0, 10.0, 2000.0, 21.0),
    ("70+", "MALE"): (68.0, 1000.0, 11.0, 2000.0, 21.0),
    ("70+", "FEMALE"): (59.0, 1000.0, 9.4, 2000.0, 21.0),
}


def resolve_age_group(age: int) -> str:
    """Ánh xạ tuổi sang 11 bậc tuổi của Vietnam RDA 2016."""
    if age <= 2:
        return "1-2"
    if age <= 5:
        return "3-5"
    if age <= 7:
        return "6-7"
    if age <= 9:
        return "8-9"
    if age <= 11:
        return "10-11"
    if age <= 14:
        return "12-14"
    if age <= 19:
        return "15-19"
    if age <= 29:
        return "20-29"
    if age <= 49:
        return "30-49"
    if age <= 69:
        return "50-69"
    return "70+"


def calculate_member_daily_target(
    birth_year: Optional[int] = None,
    sex: Optional[str] = None,
    activity_level: Optional[str] = "LIGHT",
    is_child: bool = False,
    is_elderly: bool = False,
) -> Dict:
    """
    Tính nhu cầu dinh dưỡng 1 ngày của 1 thành viên theo Vietnam RDA 2016.
    Nếu thiếu `birth_year` hoặc `sex` (hồ sơ cũ), dùng mức fallback và đánh dấu `is_estimated=True`.
    """
    is_estimated = birth_year is None or sex is None

    if birth_year is not None:
        age = max(1, date.today().year - birth_year)
    elif is_child:
        age = 7
    elif is_elderly:
        age = 65
    else:
        age = 35

    resolved_sex = sex if sex in ("MALE", "FEMALE") else "MALE"
    resolved_activity = (
        activity_level if activity_level in ("LIGHT", "MODERATE", "HEAVY") else "LIGHT"
    )
    age_group = resolve_age_group(age)

    kcal = _EER_TABLE[(age_group, resolved_sex)][resolved_activity]
    protein_min, calcium_mg, iron_mg, sodium_max, fiber_g = _NUTRIENT_TABLE[
        (age_group, resolved_sex)
    ]

    # Atwater ratios (SEAPHN_2023 Table 7–8): Carb 60–65% TEI, Fat 18–25% TEI, Sugar < 10% TEI
    return {
        "kcal": kcal,
        "protein_g_min": protein_min,
        "carb_g_min": round(kcal * 0.60 / 4.0, 1),
        "carb_g_max": round(kcal * 0.65 / 4.0, 1),
        "fat_g_min": round(kcal * 0.18 / 9.0, 1),
        "fat_g_max": round(kcal * 0.25 / 9.0, 1),
        "fiber_g": fiber_g,
        "calcium_mg": calcium_mg,
        "iron_mg": iron_mg,
        "sodium_mg_max": sodium_max,
        "sugar_g_max": round(kcal * 0.10 / 4.0, 1),
        "is_estimated": is_estimated,
    }


def calculate_meal_target(
    member_inputs: List[Dict],
    person_count: int = 1,
    meal_share: float = 0.35,
) -> Dict:
    """
    Cộng tổng nhu cầu ngày của các thành viên rồi nhân hệ số bữa ăn `meal_share` (mặc định bữa chính 35%).
    Nếu chưa có `member_inputs`, fallback `person_count` người trưởng thành trung bình.
    """
    if member_inputs:
        daily_targets = [
            calculate_member_daily_target(
                birth_year=m.get("birth_year"),
                sex=m.get("sex"),
                activity_level=m.get("activity_level"),
                is_child=m.get("is_child", False),
                is_elderly=m.get("is_elderly", False),
            )
            for m in member_inputs
        ]
        # Nếu truyền person_count lớn hơn số profile thì nhân phần chênh bằng người trưởng thành mặc định
        if person_count > len(daily_targets):
            extra = person_count - len(daily_targets)
            daily_targets.extend(
                [calculate_member_daily_target(is_child=False, is_elderly=False)] * extra
            )
        is_estimated = any(t["is_estimated"] for t in daily_targets)
    else:
        count = max(1, person_count)
        daily_targets = [calculate_member_daily_target() for _ in range(count)]
        is_estimated = True

    keys = (
        "kcal",
        "protein_g_min",
        "carb_g_min",
        "carb_g_max",
        "fat_g_min",
        "fat_g_max",
        "fiber_g",
        "calcium_mg",
        "iron_mg",
        "sodium_mg_max",
        "sugar_g_max",
    )
    meal_target: Dict = {
        k: round(sum(t[k] for t in daily_targets) * meal_share, 1) for k in keys
    }
    meal_target["meal_share"] = meal_share
    meal_target["member_count"] = len(daily_targets)
    meal_target["is_estimated"] = is_estimated
    return meal_target


# Mức dinh dưỡng ước tính của cơm trắng ăn kèm 1 người / bữa chính (~1.5 bát)
RICE_PER_PERSON_MAIN_MEAL: Dict[str, float] = {
    "kcal": 270.0,
    "protein": 5.7,
    "carb": 60.0,
    "fat": 0.6,
    "fiber": 0.6,
    "calcium": 15.0,
    "iron": 0.6,
    "sodium": 5.0,
    "sugar": 0.0,
}


def subtract_rice_from_target(meal_target: Dict, person_count: int) -> Dict:
    """Trừ phần cơm trắng ăn kèm ra khỏi mục tiêu 1 bữa để lấy mục tiêu cho 3 món."""
    if meal_target.get("meal_share", 0.35) < 0.30:
        return dict(meal_target)

    p = max(1, person_count)
    rice = RICE_PER_PERSON_MAIN_MEAL
    adjusted = dict(meal_target)
    adjusted["kcal"] = max(100.0, round(meal_target["kcal"] - rice["kcal"] * p, 1))
    adjusted["protein_g_min"] = max(5.0, round(meal_target["protein_g_min"] - rice["protein"] * p, 1))
    adjusted["carb_g_min"] = max(10.0, round(meal_target["carb_g_min"] - rice["carb"] * p, 1))
    adjusted["carb_g_max"] = max(adjusted["carb_g_min"], round(meal_target["carb_g_max"] - rice["carb"] * p, 1))
    adjusted["fat_g_min"] = max(2.0, round(meal_target["fat_g_min"] - rice["fat"] * p, 1))
    adjusted["fat_g_max"] = max(adjusted["fat_g_min"], round(meal_target["fat_g_max"] - rice["fat"] * p, 1))
    adjusted["fiber_g"] = max(1.0, round(meal_target["fiber_g"] - rice["fiber"] * p, 1))
    adjusted["calcium_mg"] = max(20.0, round(meal_target["calcium_mg"] - rice["calcium"] * p, 1))
    adjusted["iron_mg"] = max(0.5, round(meal_target["iron_mg"] - rice["iron"] * p, 1))
    adjusted["sodium_mg_max"] = max(100.0, round(meal_target["sodium_mg_max"] - rice["sodium"] * p, 1))
    adjusted["sugar_g_max"] = max(5.0, round(meal_target["sugar_g_max"] - rice["sugar"] * p, 1))
    return adjusted


def _range_score(actual: float, low: float, high: float) -> float:
    if low <= actual <= high:
        return 100.0
    if actual < low and low > 0:
        return max(0.0, 100.0 * actual / low)
    if actual > high and high > 0:
        return max(0.0, 100.0 * (1.0 - (actual - high) / high))
    return 0.0


def _upper_limit_score(actual: float, limit: float) -> float:
    if limit <= 0 or actual <= limit:
        return 100.0
    return max(0.0, 100.0 * (1.0 - (actual - limit) / limit))


def score_meal_nutrition(
    actual: Dict[str, float], target: Dict
) -> Tuple[float, Dict[str, float]]:
    """
    Chấm điểm cân bằng dinh dưỡng (thang 0–100) và trả kèm % đáp ứng từng chỉ số.
    Công thức heuristic DailyMeal: 35% kcal + 30% macro (P/C/F) + 20% micro (xơ/Ca/Fe) + 15% ngưỡng trần (Na/đường).
    """
    kcal_t = target.get("kcal", 0.0) or 1.0
    kcal_a = actual.get("kcal", 0.0)
    r_e = abs(kcal_a - kcal_t) / kcal_t
    s_kcal = 100.0 * max(0.0, min(1.0, 1.0 - max(0.0, r_e - 0.10) / 0.40))

    p_t = target.get("protein_g_min", 0.0) or 1.0
    p_a = actual.get("protein", 0.0)
    s_protein = 100.0 if p_a >= p_t else max(0.0, 100.0 * p_a / p_t)
    s_carb = _range_score(actual.get("carb", 0.0), target.get("carb_g_min", 0.0), target.get("carb_g_max", 0.0))
    s_fat = _range_score(actual.get("fat", 0.0), target.get("fat_g_min", 0.0), target.get("fat_g_max", 0.0))
    s_macro = (s_protein + s_carb + s_fat) / 3.0

    fiber_t = target.get("fiber_g", 0.0) or 1.0
    ca_t = target.get("calcium_mg", 0.0) or 1.0
    fe_t = target.get("iron_mg", 0.0) or 1.0
    s_micro = (
        min(100.0, 100.0 * actual.get("fiber", 0.0) / fiber_t)
        + min(100.0, 100.0 * actual.get("calcium", 0.0) / ca_t)
        + min(100.0, 100.0 * actual.get("iron", 0.0) / fe_t)
    ) / 3.0

    na_t = target.get("sodium_mg_max", 0.0) or 1.0
    su_t = target.get("sugar_g_max", 0.0) or 1.0
    s_limit = (
        _upper_limit_score(actual.get("sodium", 0.0), na_t)
        + _upper_limit_score(actual.get("sugar", 0.0), su_t)
    ) / 2.0

    score = 0.35 * s_kcal + 0.30 * s_macro + 0.20 * s_micro + 0.15 * s_limit
    na_ratio = actual.get("sodium", 0.0) / na_t
    if na_ratio > 1.2:
        score = max(0.0, score - min(40.0, (na_ratio - 1.2) * 20.0))
    score = round(score, 1)
    coverage = {
        "kcal": round(100.0 * kcal_a / kcal_t, 1),
        "protein": round(100.0 * p_a / p_t, 1),
        "carb": round(100.0 * actual.get("carb", 0.0) / max(1.0, (target.get("carb_g_min", 0.0) + target.get("carb_g_max", 0.0)) / 2.0), 1),
        "fat": round(100.0 * actual.get("fat", 0.0) / max(1.0, (target.get("fat_g_min", 0.0) + target.get("fat_g_max", 0.0)) / 2.0), 1),
        "fiber": round(100.0 * actual.get("fiber", 0.0) / fiber_t, 1),
        "calcium": round(100.0 * actual.get("calcium", 0.0) / ca_t, 1),
        "iron": round(100.0 * actual.get("iron", 0.0) / fe_t, 1),
        "sodium": round(100.0 * actual.get("sodium", 0.0) / na_t, 1),
        "sugar": round(100.0 * actual.get("sugar", 0.0) / su_t, 1),
    }
    return score, coverage
