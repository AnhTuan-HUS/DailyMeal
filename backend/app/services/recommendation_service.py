import random
from datetime import date
from typing import Any, Dict, List, Optional, Set, Tuple
from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AvailableIngredient, EatingProfile, Recipe
from app.repositories import recommendation_repo
from app.schemas.recipe import RecipeIngredientOut
from app.schemas.recommendation import (
    DishRecommendationFilter,
    DishRecommendationOut,
    DishSelectRequest,
    DishSelectResponse,
    MealSetComboOut,
    MealSetRecommendationFilter,
    MealSetSelectRequest,
    MealSetSwapRequest,
)
from app.services import recipe_cache_service
from app.services.nutrition_targets import (
    MEAL_SHARE_MAP,
    calculate_meal_target,
    score_meal_nutrition,
    subtract_rice_from_target,
)
from app.services.recipe_service import map_recipe_to_out

_NUTRIENT_KEY_MAP = {
    "energy_kcal": "kcal",
    "protein_g": "protein",
    "carb_g": "carb",
    "fat_g": "fat",
    "fiber_g": "fiber",
    "calcium_mg": "calcium",
    "iron_mg": "iron",
    "sodium_mg": "sodium",
    "sugar_total_g": "sugar",
}
_NUTRIENT_KEYS = tuple(_NUTRIENT_KEY_MAP.values())
_TOP_K_COMBOS = 24
_BUCKET_LIMITS = {"MAIN": 15, "SOUP": 10, "SIDE": 10}
_BUCKET_BUDGET_SHARE = {"MAIN": 0.65, "SOUP": 0.45, "SIDE": 0.40}
_RECENT_HISTORY_DAYS = 7
_RECENT_HISTORY_PENALTY = 20.0

_BASE_UNIT_TO_GRAMS = {
    "g": 1.0,
    "gr": 1.0,
    "gram": 1.0,
    "kg": 1000.0,
}


_HARD_RESTRICTION_TYPES = frozenset({"ALLERGY", "CANNOT_EAT", "DISLIKE"})

_NON_MAIN_PRICE_FOOD_GROUPS = frozenset({
    "Gia vị, nước chấm",
    "Dầu, mỡ, bơ",
    "Đồ ngọt (đường, bánh, mứt, kẹo)",
})
_NON_MAIN_PRICE_CODES = frozenset({"14008"})  # Nước khoáng / nước lọc nấu ăn


def _is_main_cost_ingredient(ingredient: Any) -> bool:
    """Trả về True nếu nguyên liệu được tính vào chi phí nguyên liệu chính của món ăn."""
    food_group = getattr(ingredient, "food_group", None)
    code = str(getattr(ingredient, "code", "") or "").strip()
    if food_group in _NON_MAIN_PRICE_FOOD_GROUPS or code in _NON_MAIN_PRICE_CODES:
        return False
    return True


def _extract_profile_context(profiles: List[EatingProfile]) -> Dict:
    """
    Tách thông tin từ danh sách `EatingProfile` để lọc cứng nguyên liệu hạn chế
    (`ALLERGY`, `CANNOT_EAT`, `DISLIKE`) và giữ đầu vào cho bước tính dinh dưỡng & khẩu vị.
    """
    current_year = date.today().year
    hard_excluded_ids: Set[int] = set()
    spice_levels: List[int] = []
    member_inputs: List[Dict] = []
    has_incomplete_profile = False

    for p in profiles:
        for r in p.restrictions:
            if r.restriction_type in _HARD_RESTRICTION_TYPES:
                hard_excluded_ids.add(r.ingredient_id)

        spice_levels.append(p.spice_level)
        age = max(0, current_year - p.birth_year) if p.birth_year is not None else None
        if p.birth_year is None or p.sex is None:
            has_incomplete_profile = True

        member_inputs.append(
            {
                "profile_id": p.profile_id,
                "birth_year": p.birth_year,
                "age": age,
                "sex": p.sex,
                "activity_level": p.activity_level,
                "is_child": p.is_child,
                "is_elderly": p.is_elderly,
                "spice_level": p.spice_level,
            }
        )

    return {
        "hard_excluded_ids": hard_excluded_ids,
        "min_spice_level": min(spice_levels) if spice_levels else None,
        "member_inputs": member_inputs,
        "has_incomplete_profile": has_incomplete_profile,
    }


def _recipe_scale(recipe: Recipe, target_servings: int) -> float:
    """Tính hệ số nhân khẩu phần dựa trên `recipe.servings` (mặc định chuẩn 1 người)."""
    base_servings = recipe.servings if recipe.servings and recipe.servings > 0 else 1
    return target_servings / float(base_servings)


def _estimate_grams(
    quantity: float,
    unit: str,
    unit_conversions: Optional[List] = None,
) -> float:
    """Quy đổi định lượng nguyên liệu sang gram từ bảng DB `ingredient_unit_conversion` (và g/kg chuẩn)."""
    u = (unit or "g").strip().lower()
    if unit_conversions:
        for conv in unit_conversions:
            if (conv.unit or "").strip().lower() == u and conv.grams_per_unit > 0:
                return quantity * float(conv.grams_per_unit)

    return quantity * _BASE_UNIT_TO_GRAMS.get(u, 0.0)


def _calculate_recipe_nutrition(recipe: Recipe, person_count: int = 1) -> Dict[str, float]:
    """Tính vector dinh dưỡng cho 1 công thức dựa trên `ingredient_nutrient`, `ingredient_unit_conversion` và `waste_rate_percent`."""
    totals = {k: 0.0 for k in _NUTRIENT_KEYS}
    scale = _recipe_scale(recipe, person_count)
    for ri in recipe.recipe_ingredients:
        if ri.ingredient is None:
            continue
        raw_grams = _estimate_grams(
            float(ri.quantity) * scale,
            ri.unit,
            ri.ingredient.unit_conversions,
        )
        waste_rate = float(getattr(ri.ingredient, "waste_rate_percent", 0.0) or 0.0)
        waste_rate = max(0.0, min(100.0, waste_rate))
        edible_grams = raw_grams * (1.0 - waste_rate / 100.0)
        qty_factor = edible_grams / 100.0
        for ing_nut in ri.ingredient.nutrients:
            if ing_nut.nutrient is None:
                continue
            key = _NUTRIENT_KEY_MAP.get(ing_nut.nutrient.nutrient_name)
            if key:
                totals[key] += float(ing_nut.nutrient_amount) * qty_factor
    return totals


def _calculate_meal_set_nutrition(
    recipes: List[Recipe], person_count: int = 1
) -> Dict[str, float]:
    """Tính tổng dinh dưỡng của bộ công thức đã quy đổi sang gram từ DB."""
    totals = {k: 0.0 for k in _NUTRIENT_KEYS}
    for recipe in recipes:
        dish_nut = _calculate_recipe_nutrition(recipe, person_count)
        for k in _NUTRIENT_KEYS:
            totals[k] += dish_nut[k]
    return {k: round(v, 1) for k, v in totals.items()}


def _weighted_sample_without_replacement(
    items: List[Tuple[float, Any]], count: int
) -> List[Any]:
    """Bốc ngẫu nhiên không lặp có trọng số từ nhóm Top-K ứng viên."""
    pool = list(items)
    selected: List[Any] = []
    while pool and len(selected) < count:
        weights = [max(score, 1.0) for score, _ in pool]
        chosen_idx = random.choices(range(len(pool)), weights=weights, k=1)[0]
        _, combo = pool.pop(chosen_idx)
        selected.append(combo)
    return selected


def _primary_ingredient_id(recipe: Recipe, person_count: int = 1) -> Optional[int]:
    """Trả về `ingredient_id` có khối lượng lớn nhất trong công thức (None nếu rỗng)."""
    scale = _recipe_scale(recipe, person_count)
    best_id: Optional[int] = None
    best_grams = -1.0
    for ri in recipe.recipe_ingredients:
        convs = ri.ingredient.unit_conversions if ri.ingredient is not None else None
        raw_grams = _estimate_grams(float(ri.quantity) * scale, ri.unit, convs)
        waste_rate = float(getattr(ri.ingredient, "waste_rate_percent", 0.0) or 0.0) if ri.ingredient is not None else 0.0
        waste_rate = max(0.0, min(100.0, waste_rate))
        edible_grams = raw_grams * (1.0 - waste_rate / 100.0)
        if edible_grams > best_grams:
            best_grams = edible_grams
            best_id = ri.ingredient_id
    return best_id


def _select_bucket_candidates(
    items: List[Dict],
    limit: int,
    has_available: bool,
    budget: Optional[float] = None,
    role: Optional[str] = None,
    effective_persons: int = 1,
) -> List[Dict]:
    """
    Rút gọn ứng viên trong một rổ vai trò món:
    1. Lọc cứng theo ngân sách `budget` (ưu tiên phần ngân sách hợp lý theo vai trò món).
    2. Lọc mềm các món có giá ngoại lệ cực đoan do lỗi dữ liệu crawl gốc.
    3. Ưu tiên món có kcal > 0, >= 2 nguyên liệu và đa dạng lựa chọn.
    """
    working = list(items)
    persons = max(1, int(effective_persons or 1))

    # 1. Hard budget pre-filter trước khi lấy mẫu
    if budget is not None:
        within_total = [d for d in working if d.get("price", 0.0) <= budget]
        if not within_total:
            return []
        max_role_price = budget * _BUCKET_BUDGET_SHARE.get(role or "", 0.6)
        within_role = [d for d in within_total if d.get("price", 0.0) <= max_role_price]
        if len(within_role) >= min(limit, 3):
            working = within_role
        else:
            within_total.sort(key=lambda d: d.get("price", 0.0))
            working = within_total

    # 2. Soft filter loại ngoại lệ giá do lỗi đơn vị crawl (VD: 14đ hoặc 5.6 triệu/người)
    min_sane = 1000.0 * persons
    max_sane = 200000.0 * persons
    sane = [d for d in working if min_sane <= d.get("price", 0.0) <= max_sane]
    if len(sane) >= limit:
        working = sane

    # 3. Quality filter hiện có
    with_kcal_and_multi = [
        d for d in working if d["nutrition"]["kcal"] > 0 and d["total_ing"] >= 2
    ]
    if len(with_kcal_and_multi) >= limit:
        pool = with_kcal_and_multi
    else:
        with_kcal = [d for d in working if d["nutrition"]["kcal"] > 0]
        pool = with_kcal if len(with_kcal) >= limit else working

    if len(pool) <= limit:
        return pool

    # 4. Sampling có ưu tiên phù hợp
    if has_available:
        pool.sort(
            key=lambda d: (
                -d["available"] / max(1, d["total_ing"]),
                d["missing"],
                d.get("price", 0.0) if budget is not None else 0.0,
                -d["available"],
            )
        )
        top_n = max(1, limit // 2)
        selected = pool[:top_n]
        remaining = pool[top_n:]
        need = limit - len(selected)
        if need > 0 and remaining:
            selected.extend(random.sample(remaining, min(need, len(remaining))))
        return selected

    if budget is not None:
        pool.sort(key=lambda d: d.get("price", 0.0))
        top_n = max(1, limit // 2)
        cheaper_window = pool[: min(len(pool), max(limit * 2, top_n))]
        selected = random.sample(cheaper_window, min(top_n, len(cheaper_window)))
        selected_ids = {id(x) for x in selected}
        remaining = [d for d in pool if id(d) not in selected_ids]
        need = limit - len(selected)
        if need > 0 and remaining:
            selected.extend(random.sample(remaining, min(need, len(remaining))))
        return selected

    return random.sample(pool, limit)


def _compute_ingredient_diff(
    recipe: Recipe,
    available_map: Dict[int, AvailableIngredient],
    scale: float = 1.0,
) -> Tuple[int, int, List[RecipeIngredientOut]]:
    """
    Đối chiếu nguyên liệu của một công thức với tủ lạnh của người dùng (có quy đổi đơn vị qua gram khi khác đơn vị).
    Trả về `(available_count, missing_count, missing_ingredients)`.
    """
    available_count = 0
    missing_ingredients: List[RecipeIngredientOut] = []

    for ri in recipe.recipe_ingredients:
        required_qty = float(ri.quantity) * scale
        avail = available_map.get(ri.ingredient_id)
        req_unit_norm = (ri.unit or "g").strip().lower()
        ing_name = ri.ingredient.ingredient_name if ri.ingredient else f"Nguyên liệu #{ri.ingredient_id}"

        if avail is None or float(avail.quantity) <= 0:
            missing_ingredients.append(
                RecipeIngredientOut(
                    ingredient_id=ri.ingredient_id,
                    ingredient_name=ing_name,
                    quantity=round(required_qty, 2),
                    unit=ri.unit,
                )
            )
            continue

        avail_qty = float(avail.quantity)
        avail_unit_norm = (getattr(avail, "unit", None) or "g").strip().lower()

        if avail_unit_norm == req_unit_norm:
            if avail_qty >= required_qty:
                available_count += 1
            else:
                missing_ingredients.append(
                    RecipeIngredientOut(
                        ingredient_id=ri.ingredient_id,
                        ingredient_name=ing_name,
                        quantity=round(required_qty - avail_qty, 2),
                        unit=ri.unit,
                    )
                )
        else:
            convs = ri.ingredient.unit_conversions if ri.ingredient is not None else None
            req_grams = _estimate_grams(required_qty, ri.unit, convs)
            avail_grams = _estimate_grams(avail_qty, avail.unit, convs)
            if req_grams > 0 and avail_grams > 0:
                if avail_grams >= req_grams:
                    available_count += 1
                else:
                    missing_ingredients.append(
                        RecipeIngredientOut(
                            ingredient_id=ri.ingredient_id,
                            ingredient_name=ing_name,
                            quantity=round(req_grams - avail_grams, 2),
                            unit="g",
                        )
                    )
            else:
                missing_ingredients.append(
                    RecipeIngredientOut(
                        ingredient_id=ri.ingredient_id,
                        ingredient_name=ing_name,
                        quantity=round(required_qty, 2),
                        unit=ri.unit,
                    )
                )

    return available_count, len(missing_ingredients), missing_ingredients


def _classify_dish_role(recipe: Recipe) -> str:
    """Phân loại vai trò món ăn trong mâm cơm: MAIN, SOUP, hoặc SIDE."""
    name = (recipe.dish_type.dish_type_name if recipe.dish_type else "").lower()
    if any(k in name for k in ("canh", "súp", "soup")):
        return "SOUP"
    if any(k in name for k in ("xào", "rau", "luộc", "nộm", "gỏi", "side")):
        return "SIDE"
    return "MAIN"


def _estimate_grams_from_map(
    quantity: float,
    unit: str,
    conv_map: Optional[Dict[str, float]] = None,
) -> float:
    """Quy đổi định lượng nguyên liệu sang gram từ dict `{unit_lower: grams_per_unit}`."""
    u = (unit or "g").strip().lower()
    if conv_map:
        grams_per_unit = conv_map.get(u)
        if grams_per_unit and grams_per_unit > 0:
            return quantity * float(grams_per_unit)

    return quantity * _BASE_UNIT_TO_GRAMS.get(u, 0.0)


def _compute_cached_ingredient_diff(
    ingredients_1p: List[List[Any]],
    available_map: Dict[int, AvailableIngredient],
    effective_persons: int,
    unit_conversions: Dict[str, Dict[str, float]],
) -> Tuple[int, int]:
    """
    Đối chiếu nhanh nguyên liệu từ chỉ mục Redis với tủ lạnh của người dùng.
    Trả về `(available_count, missing_count)`.
    """
    if not available_map:
        return 0, len(ingredients_1p)

    available_count = 0
    missing_count = 0

    for ing_id, qty_1p, req_unit in ingredients_1p:
        required_qty = float(qty_1p) * effective_persons
        avail = available_map.get(ing_id)
        if avail is None or float(avail.quantity) <= 0:
            missing_count += 1
            continue

        req_unit_norm = (req_unit or "g").strip().lower()
        avail_qty = float(avail.quantity)
        avail_unit_norm = (getattr(avail, "unit", None) or "g").strip().lower()

        if avail_unit_norm == req_unit_norm:
            if avail_qty >= required_qty:
                available_count += 1
            else:
                missing_count += 1
        else:
            conv_map = unit_conversions.get(str(ing_id))
            req_grams = _estimate_grams_from_map(required_qty, req_unit, conv_map)
            avail_grams = _estimate_grams_from_map(avail_qty, avail.unit, conv_map)
            if req_grams > 0 and avail_grams > 0 and avail_grams >= req_grams:
                available_count += 1
            else:
                missing_count += 1

    return available_count, missing_count


def _estimate_recipe_price_raw(recipe: Recipe, person_count: int = 1) -> float:
    """
    Tính chi phí ước tính chưa làm tròn của một công thức cho `person_count` khẩu phần
    chỉ dựa trên các nguyên liệu chính (bỏ qua gia vị/nước chấm, dầu/mỡ/bơ, đồ ngọt và nước lọc `14008`).
    Nếu món chỉ gồm gia vị (VD: nước chấm), fallback tính trên toàn bộ nguyên liệu có giá.
    Nếu chưa có nguyên liệu nào có đơn giá > 0 (dữ liệu test/cũ), fallback về công thức tạm.
    """
    scale = _recipe_scale(recipe, person_count)
    main_cost = 0.0
    main_priced_count = 0
    all_cost = 0.0
    all_priced_count = 0

    for ri in recipe.recipe_ingredients:
        ing = ri.ingredient
        if ing is None:
            continue
        price_per_100g = float(getattr(ing, "price_per_100g", 0.0) or 0.0)
        if price_per_100g <= 0:
            continue
        raw_grams = _estimate_grams(
            float(ri.quantity) * scale,
            ri.unit,
            getattr(ing, "unit_conversions", None),
        )
        if raw_grams > 0:
            item_cost = (raw_grams / 100.0) * price_per_100g
            all_cost += item_cost
            all_priced_count += 1
            if _is_main_cost_ingredient(ing):
                main_cost += item_cost
                main_priced_count += 1

    if main_priced_count > 0:
        return main_cost
    if all_priced_count > 0:
        return all_cost

    fallback_scale = person_count / 4.0
    base = sum(float(ri.quantity) for ri in recipe.recipe_ingredients)
    if base <= 0:
        return 35000.0 * fallback_scale
    return max(25000.0, len(recipe.recipe_ingredients) * 15000.0) * fallback_scale


def _estimate_recipe_price(recipe: Recipe, person_count: int = 1) -> float:
    """Tính chi phí ước tính đã làm tròn (VNĐ) của một công thức cho `person_count` khẩu phần."""
    return round(_estimate_recipe_price_raw(recipe, person_count), 0)


def _build_scaled_entry(
    entry: Dict[str, Any],
    available_map: Dict[int, AvailableIngredient],
    effective_persons: int,
    unit_conversions: Dict[str, Dict[str, float]],
) -> Dict[str, Any]:
    """Scale dinh dưỡng, chi phí và đối chiếu tủ lạnh cho 1 entry công thức từ Redis."""
    avail_cnt, miss_cnt = _compute_cached_ingredient_diff(
        entry["ingredients_1p"],
        available_map,
        effective_persons,
        unit_conversions,
    )
    nut_1p = entry["nutrition_1p"]
    return {
        "recipe_id": entry["recipe_id"],
        "recipe_name": entry["recipe_name"],
        "cooking_method_id": entry["cooking_method_id"],
        "nutrition": {k: nut_1p[k] * effective_persons for k in _NUTRIENT_KEYS},
        "missing": miss_cnt,
        "available": avail_cnt,
        "total_ing": entry["total_ing"],
        "top_ing_id": entry["top_ing_id"],
        "price": round(entry["price_1p"] * effective_persons, 0),
        "time": entry["cooking_time"],
    }


def _score_combo_candidate(
    m: Dict[str, Any],
    s: Dict[str, Any],
    sd: Dict[str, Any],
    dish_target: Dict[str, Any],
    is_estimated: bool,
    recent_ids: Set[int],
) -> Tuple[float, Dict[str, Any]]:
    """Chấm điểm chung cho 1 combo 3 món (dinh dưỡng, sẵn có, đa dạng và phạt lặp)."""
    mr_id, sr_id, sdr_id = m["recipe_id"], s["recipe_id"], sd["recipe_id"]
    total_time = m["time"] + s["time"] + sd["time"]
    est_price = m["price"] + s["price"] + sd["price"]

    combo_nut = {
        k: round(m["nutrition"][k] + s["nutrition"][k] + sd["nutrition"][k], 1)
        for k in _NUTRIENT_KEYS
    }
    nut_score, nut_coverage = score_meal_nutrition(combo_nut, dish_target)

    total_ing = m["total_ing"] + s["total_ing"] + sd["total_ing"]
    total_available = m["available"] + s["available"] + sd["available"]
    total_missing = m["missing"] + s["missing"] + sd["missing"]
    avail_score = 100.0 * total_available / max(1, total_ing)

    diversity_penalty = 0.0
    if (
        m["cooking_method_id"] is not None
        and m["cooking_method_id"] == sd["cooking_method_id"]
    ):
        diversity_penalty += 10.0
    if m["top_ing_id"] is not None and m["top_ing_id"] in (
        s["top_ing_id"],
        sd["top_ing_id"],
    ):
        diversity_penalty += 12.0

    repeat_count = sum(1 for rid in (mr_id, sr_id, sdr_id) if rid in recent_ids)
    repeat_penalty = repeat_count * _RECENT_HISTORY_PENALTY

    total_score = round(
        max(0.0, 0.65 * nut_score + 0.35 * avail_score - diversity_penalty - repeat_penalty),
        2,
    )
    tag = "Cân bằng & Đủ chất" if nut_score >= 70 else "Đa dạng khẩu vị"
    tag_color = "#4CAF50" if nut_score >= 70 else "#2196F3"

    return total_score, {
        "combo_id": f"combo_{mr_id}_{sr_id}_{sdr_id}",
        "title": f"Mâm cơm {m['recipe_name']}",
        "tag": tag,
        "tag_color": tag_color,
        "total_cook_time_minutes": total_time,
        "estimated_price": est_price,
        "nutrition_summary": combo_nut,
        "nutrition_target": dish_target,
        "nutrition_score": nut_score,
        "nutrition_coverage": nut_coverage,
        "is_estimated": is_estimated,
        "mr_id": mr_id,
        "sr_id": sr_id,
        "sdr_id": sdr_id,
        "missing_ingredients_count": total_missing,
    }


async def recommend_dishes(
    db: AsyncSession,
    user_id: int,
    payload: DishRecommendationFilter,
) -> List[DishRecommendationOut]:
    """Gợi ý món ăn lẻ theo hồ sơ ăn uống, nguyên liệu sẵn có và bộ lọc từ chỉ mục Redis."""
    profiles = await recommendation_repo.get_eating_profiles(
        db, user_id=user_id, profile_ids=payload.profile_ids
    )
    profile_ctx = _extract_profile_context(profiles)
    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)
    recent_ids = await recommendation_repo.get_recent_cooked_recipe_ids(
        db, user_id=user_id, days=_RECENT_HISTORY_DAYS
    )

    index_data = await recipe_cache_service.get_recipe_index(db)
    indexed_recipes = index_data.get("recipes", [])
    unit_conversions = index_data.get("unit_conversions", {})

    excluded_ing_ids = profile_ctx["hard_excluded_ids"]
    excluded_recipe_ids = set(payload.exclude_recipe_ids or [])

    entries: List[Dict[str, Any]] = []
    for entry in indexed_recipes:
        rid = entry["recipe_id"]
        if rid in excluded_recipe_ids:
            continue
        if payload.dish_type_id is not None and entry["dish_type_id"] != payload.dish_type_id:
            continue
        if payload.max_cook_time is not None and entry["cooking_time"] > payload.max_cook_time:
            continue
        if excluded_ing_ids and any(iid in excluded_ing_ids for iid in entry["ingredient_ids"]):
            continue

        # Truyền `entry["servings"]` để khớp chính xác `scale=1.0` gốc vì `ingredients_1p` đã chia theo servings.
        avail_cnt, miss_cnt = _compute_cached_ingredient_diff(
            entry["ingredients_1p"],
            available_map,
            entry["servings"],
            unit_conversions,
        )
        if payload.use_available_only and miss_cnt > 0:
            continue

        entries.append(
            {
                "recipe_id": rid,
                "available": avail_cnt,
                "missing": miss_cnt,
                "total_ing": entry["total_ing"],
            }
        )

    if recent_ids:
        fresh = [e for e in entries if e["recipe_id"] not in recent_ids]
        if len(fresh) >= payload.limit:
            entries = fresh

    multi_ing = [e for e in entries if e["total_ing"] >= 2]
    pool = multi_ing if len(multi_ing) >= payload.limit else entries

    if len(pool) <= payload.limit:
        chosen = pool
    elif available_map:
        pool.sort(
            key=lambda e: (
                -e["available"] / max(1, e["total_ing"]),
                e["missing"],
                -e["available"],
            )
        )
        top_n = max(1, payload.limit // 2)
        chosen = pool[:top_n]
        remaining = pool[top_n:]
        need = payload.limit - len(chosen)
        if need > 0 and remaining:
            chosen.extend(random.sample(remaining, min(need, len(remaining))))
    else:
        chosen = random.sample(pool, payload.limit)

    winning_ids = [e["recipe_id"] for e in chosen]
    recipes_map = await recommendation_repo.get_recipes_by_ids(db, winning_ids)

    results: List[DishRecommendationOut] = []
    cache_stale = False
    for e in chosen:
        recipe = recipes_map.get(e["recipe_id"])
        if recipe is None:
            cache_stale = True
            continue
        avail_cnt, miss_cnt, miss_list = _compute_ingredient_diff(recipe, available_map)
        results.append(
            DishRecommendationOut(
                recipe=map_recipe_to_out(recipe),
                missing_ingredients_count=miss_cnt,
                available_ingredients_count=avail_cnt,
                missing_ingredients=miss_list,
            )
        )

    if cache_stale:
        await recipe_cache_service.invalidate_recipe_index()

    return results


async def select_dish(
    db: AsyncSession,
    user_id: int,
    payload: DishSelectRequest,
) -> DishSelectResponse:
    """Chốt món ăn đã chọn, thêm đồ thiếu vào danh sách mua sắm và ghi lịch sử trong 1 transaction."""
    recipes_map = await recommendation_repo.get_recipes_by_ids(db, [payload.recipe_id])
    recipe = recipes_map.get(payload.recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức với recipe_id={payload.recipe_id}",
        )

    scale = _recipe_scale(recipe, payload.servings)
    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)
    _, _, missing_ingredients = _compute_ingredient_diff(recipe, available_map, scale=scale)

    added_count = 0
    shopping_list_id = payload.shopping_list_id
    if payload.auto_add_missing_to_shopping_list and missing_ingredients:
        items_to_add = [
            (item.ingredient_id, float(item.quantity), item.unit)
            for item in missing_ingredients
        ]
        shopping_list_id, added_count = await recommendation_repo.upsert_shopping_list_items(
            db,
            user_id=user_id,
            shopping_list_id=payload.shopping_list_id,
            items=items_to_add,
            default_list_name=f"Mua sắm cho món {recipe.recipe_name}",
            commit=False,
        )

    await recommendation_repo.create_meal_history(
        db,
        user_id=user_id,
        meal_name=recipe.recipe_name,
        recipe_ids=[recipe.recipe_id],
        commit=False,
    )
    await db.commit()

    return DishSelectResponse(
        recipe_id=recipe.recipe_id,
        recipe_name=recipe.recipe_name,
        added_to_shopping_list_items_count=added_count,
        shopping_list_id=shopping_list_id,
    )


async def recommend_meal_sets(
    db: AsyncSession,
    user_id: int,
    payload: MealSetRecommendationFilter,
) -> List[MealSetComboOut]:
    """Gợi ý các combo mâm cơm 3 món (Mặn, Canh, Xào/Rau) cân bằng từ chỉ mục Redis."""
    profiles = await recommendation_repo.get_eating_profiles(
        db, user_id=user_id, profile_ids=payload.profile_ids
    )
    profile_ctx = _extract_profile_context(profiles)
    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)
    recent_ids = await recommendation_repo.get_recent_cooked_recipe_ids(
        db, user_id=user_id, days=_RECENT_HISTORY_DAYS
    )

    index_data = await recipe_cache_service.get_recipe_index(db)
    indexed_recipes = index_data.get("recipes", [])
    unit_conversions = index_data.get("unit_conversions", {})

    effective_persons = (
        len(profile_ctx["member_inputs"])
        if (payload.profile_ids and profile_ctx["member_inputs"])
        else payload.person_count
    )

    meal_share = MEAL_SHARE_MAP.get(payload.meal_type, 0.35)
    meal_target = calculate_meal_target(
        profile_ctx["member_inputs"],
        person_count=effective_persons,
        meal_share=meal_share,
    )
    dish_target = subtract_rice_from_target(meal_target, effective_persons)
    is_estimated = bool(meal_target["is_estimated"] or profile_ctx["has_incomplete_profile"])

    excluded_ing_ids = profile_ctx["hard_excluded_ids"]
    buckets: Dict[str, List[Dict]] = {"MAIN": [], "SOUP": [], "SIDE": []}

    # Lọc cứng & scale dinh dưỡng/chi phí hoàn toàn trong RAM theo 1 khẩu phần chuẩn trong Redis
    for entry in indexed_recipes:
        if excluded_ing_ids and any(iid in excluded_ing_ids for iid in entry["ingredient_ids"]):
            continue
        if payload.max_cook_time is not None and entry["cooking_time"] > payload.max_cook_time:
            continue

        role = entry["role"]
        if role not in buckets:
            continue

        buckets[role].append(
            _build_scaled_entry(entry, available_map, effective_persons, unit_conversions)
        )

    if not buckets["MAIN"] or not buckets["SOUP"] or not buckets["SIDE"]:
        return []

    has_available = bool(available_map)
    for role, limit in _BUCKET_LIMITS.items():
        role_candidates = buckets[role]
        if recent_ids:
            fresh = [c for c in role_candidates if c["recipe_id"] not in recent_ids]
            if len(fresh) >= 3:
                role_candidates = fresh
        buckets[role] = _select_bucket_candidates(
            role_candidates,
            limit,
            has_available=has_available,
            budget=payload.budget,
            role=role,
            effective_persons=effective_persons,
        )

    if not buckets["MAIN"] or not buckets["SOUP"] or not buckets["SIDE"]:
        return []

    excluded_combos = set(payload.exclude_combo_ids or [])
    scored_combos: List[Tuple[float, Dict[str, Any]]] = []

    for m in buckets["MAIN"]:
        for s in buckets["SOUP"]:
            for sd in buckets["SIDE"]:
                mr_id, sr_id, sdr_id = m["recipe_id"], s["recipe_id"], sd["recipe_id"]
                if len({mr_id, sr_id, sdr_id}) < 3:
                    continue

                combo_id = f"combo_{mr_id}_{sr_id}_{sdr_id}"
                if combo_id in excluded_combos:
                    continue

                total_time = m["time"] + s["time"] + sd["time"]
                if payload.max_cook_time is not None and total_time > payload.max_cook_time:
                    continue

                est_price = m["price"] + s["price"] + sd["price"]
                if payload.budget is not None and est_price > payload.budget:
                    continue

                scored_combos.append(
                    _score_combo_candidate(m, s, sd, dish_target, is_estimated, recent_ids)
                )

    if not scored_combos:
        return []

    scored_combos.sort(key=lambda pair: pair[0], reverse=True)
    top_k = scored_combos[:_TOP_K_COMBOS]
    chosen = _weighted_sample_without_replacement(top_k, payload.limit)

    winning_ids: Set[int] = set()
    for c in chosen:
        winning_ids.update((c["mr_id"], c["sr_id"], c["sdr_id"]))

    recipes_map = await recommendation_repo.get_recipes_by_ids(db, winning_ids)

    results: List[MealSetComboOut] = []
    cache_stale = False
    for c in chosen:
        mr = recipes_map.get(c["mr_id"])
        sr = recipes_map.get(c["sr_id"])
        sdr = recipes_map.get(c["sdr_id"])
        if mr is None or sr is None or sdr is None:
            cache_stale = True
            continue
        results.append(
            MealSetComboOut(
                combo_id=c["combo_id"],
                title=c["title"],
                tag=c["tag"],
                tag_color=c["tag_color"],
                total_cook_time_minutes=c["total_cook_time_minutes"],
                estimated_price=c["estimated_price"],
                nutrition_summary=c["nutrition_summary"],
                nutrition_target=c["nutrition_target"],
                nutrition_score=c["nutrition_score"],
                nutrition_coverage=c["nutrition_coverage"],
                is_estimated=c["is_estimated"],
                main_dish=map_recipe_to_out(mr),
                soup_dish=map_recipe_to_out(sr),
                side_dish=map_recipe_to_out(sdr),
                missing_ingredients_count=c["missing_ingredients_count"],
            )
        )

    if cache_stale:
        await recipe_cache_service.invalidate_recipe_index()

    return results


async def swap_meal_set_dish(
    db: AsyncSession,
    user_id: int,
    payload: MealSetSwapRequest,
) -> MealSetComboOut:
    """Đổi 1 món (`MAIN`/`SOUP`/`SIDE`) trong mâm cơm nhưng giữ nguyên 2 món còn lại."""
    profiles = await recommendation_repo.get_eating_profiles(
        db, user_id=user_id, profile_ids=payload.profile_ids
    )
    profile_ctx = _extract_profile_context(profiles)
    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)
    recent_ids = await recommendation_repo.get_recent_cooked_recipe_ids(
        db, user_id=user_id, days=_RECENT_HISTORY_DAYS
    )

    index_data = await recipe_cache_service.get_recipe_index(db)
    indexed_recipes = index_data.get("recipes", [])
    unit_conversions = dict(index_data.get("unit_conversions", {}))
    by_id = {entry["recipe_id"]: entry for entry in indexed_recipes}

    effective_persons = (
        len(profile_ctx["member_inputs"])
        if (payload.profile_ids and profile_ctx["member_inputs"])
        else payload.person_count
    )

    kept_ids = {
        "MAIN": payload.main_dish_id,
        "SOUP": payload.soup_dish_id,
        "SIDE": payload.side_dish_id,
    }
    needed_kept = [rid for role, rid in kept_ids.items() if role != payload.slot]
    missing_from_cache = [rid for rid in needed_kept if rid not in by_id]
    if missing_from_cache:
        fallback_map = await recommendation_repo.get_recipes_by_ids(db, missing_from_cache)
        still_missing = [rid for rid in missing_from_cache if rid not in fallback_map]
        if still_missing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy công thức với ID: {still_missing}",
            )
        rebuilt = recipe_cache_service.build_recipe_index_from_recipes(list(fallback_map.values()))
        for entry in rebuilt["recipes"]:
            by_id[entry["recipe_id"]] = entry
        for ing_key, conv_map in rebuilt["unit_conversions"].items():
            unit_conversions.setdefault(ing_key, {}).update(conv_map)

    meal_share = MEAL_SHARE_MAP.get(payload.meal_type, 0.35)
    meal_target = calculate_meal_target(
        profile_ctx["member_inputs"],
        person_count=effective_persons,
        meal_share=meal_share,
    )
    dish_target = subtract_rice_from_target(meal_target, effective_persons)
    is_estimated = bool(meal_target["is_estimated"] or profile_ctx["has_incomplete_profile"])

    kept_scaled = {
        role: _build_scaled_entry(by_id[rid], available_map, effective_persons, unit_conversions)
        for role, rid in kept_ids.items()
        if role != payload.slot
    }

    excluded_ing_ids = profile_ctx["hard_excluded_ids"]
    excluded_recipe_ids = {
        payload.main_dish_id,
        payload.soup_dish_id,
        payload.side_dish_id,
    } | set(payload.exclude_recipe_ids or [])

    scored_combos: List[Tuple[float, Dict[str, Any]]] = []
    for entry in indexed_recipes:
        if entry["role"] != payload.slot:
            continue
        if entry["recipe_id"] in excluded_recipe_ids:
            continue
        if excluded_ing_ids and any(iid in excluded_ing_ids for iid in entry["ingredient_ids"]):
            continue

        cand = _build_scaled_entry(entry, available_map, effective_persons, unit_conversions)
        combo_parts = dict(kept_scaled)
        combo_parts[payload.slot] = cand
        m, s, sd = combo_parts["MAIN"], combo_parts["SOUP"], combo_parts["SIDE"]

        if payload.max_cook_time is not None and (m["time"] + s["time"] + sd["time"]) > payload.max_cook_time:
            continue
        if payload.budget is not None and (m["price"] + s["price"] + sd["price"]) > payload.budget:
            continue

        scored_combos.append(
            _score_combo_candidate(m, s, sd, dish_target, is_estimated, recent_ids)
        )

    if not scored_combos:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy món thay thế phù hợp với bộ lọc hiện tại",
        )

    scored_combos.sort(key=lambda pair: pair[0], reverse=True)
    chosen = _weighted_sample_without_replacement(scored_combos[:5], 1)[0]

    winning_ids = {chosen["mr_id"], chosen["sr_id"], chosen["sdr_id"]}
    recipes_map = await recommendation_repo.get_recipes_by_ids(db, winning_ids)
    mr = recipes_map.get(chosen["mr_id"])
    sr = recipes_map.get(chosen["sr_id"])
    sdr = recipes_map.get(chosen["sdr_id"])
    if mr is None or sr is None or sdr is None:
        await recipe_cache_service.invalidate_recipe_index()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dữ liệu món ăn vừa thay đổi, vui lòng thử đổi món lại",
        )

    return MealSetComboOut(
        combo_id=chosen["combo_id"],
        title=chosen["title"],
        tag=chosen["tag"],
        tag_color=chosen["tag_color"],
        total_cook_time_minutes=chosen["total_cook_time_minutes"],
        estimated_price=chosen["estimated_price"],
        nutrition_summary=chosen["nutrition_summary"],
        nutrition_target=chosen["nutrition_target"],
        nutrition_score=chosen["nutrition_score"],
        nutrition_coverage=chosen["nutrition_coverage"],
        is_estimated=chosen["is_estimated"],
        main_dish=map_recipe_to_out(mr),
        soup_dish=map_recipe_to_out(sr),
        side_dish=map_recipe_to_out(sdr),
        missing_ingredients_count=chosen["missing_ingredients_count"],
    )


async def get_or_select_meal_set_details(
    db: AsyncSession,
    user_id: int,
    payload: MealSetSelectRequest,
) -> MealSetComboOut:
    """Xem chi tiết mâm cơm 3 món và chốt mâm cơm (đẩy đồ thiếu vào danh sách mua sắm)."""
    dish_ids = [payload.main_dish_id, payload.soup_dish_id, payload.side_dish_id]
    recipes_map = await recommendation_repo.get_recipes_by_ids(db, dish_ids)

    missing_ids = [rid for rid in dish_ids if rid not in recipes_map]
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức với ID: {missing_ids}",
        )

    main = recipes_map[payload.main_dish_id]
    soup = recipes_map[payload.soup_dish_id]
    side = recipes_map[payload.side_dish_id]

    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)

    ing_convs_map: Dict[int, Optional[List]] = {}
    for dish in (main, soup, side):
        for ri in dish.recipe_ingredients:
            if ri.ingredient is not None and ri.ingredient_id not in ing_convs_map:
                ing_convs_map[ri.ingredient_id] = ri.ingredient.unit_conversions

    all_missing: Dict[int, Tuple[float, str]] = {}
    for dish in (main, soup, side):
        dish_scale = _recipe_scale(dish, payload.person_count)
        _, _, miss_list = _compute_ingredient_diff(dish, available_map, scale=dish_scale)
        for item in miss_list:
            if item.ingredient_id in all_missing:
                prev_qty, prev_unit = all_missing[item.ingredient_id]
                if prev_unit.strip().lower() == item.unit.strip().lower():
                    all_missing[item.ingredient_id] = (
                        round(prev_qty + float(item.quantity), 2),
                        prev_unit,
                    )
                else:
                    convs = ing_convs_map.get(item.ingredient_id)
                    prev_g = _estimate_grams(prev_qty, prev_unit, convs)
                    cur_g = _estimate_grams(float(item.quantity), item.unit, convs)
                    if prev_g > 0 and cur_g > 0:
                        all_missing[item.ingredient_id] = (round(prev_g + cur_g, 2), "g")
                    else:
                        all_missing[item.ingredient_id] = (
                            round(prev_qty + float(item.quantity), 2),
                            prev_unit,
                        )
            else:
                all_missing[item.ingredient_id] = (float(item.quantity), item.unit)

    if payload.auto_add_to_shopping_list and all_missing:
        items_to_add = [
            (ing_id, qty, unit) for ing_id, (qty, unit) in all_missing.items()
        ]
        await recommendation_repo.upsert_shopping_list_items(
            db,
            user_id=user_id,
            shopping_list_id=payload.shopping_list_id,
            items=items_to_add,
            default_list_name=f"Mua sắm mâm cơm {main.recipe_name}",
            commit=False,
        )

    await recommendation_repo.create_meal_history(
        db,
        user_id=user_id,
        meal_name=f"Mâm cơm {main.recipe_name}",
        recipe_ids=[main.recipe_id, soup.recipe_id, side.recipe_id],
        commit=False,
    )
    await db.commit()

    total_time = main.cooking_time + soup.cooking_time + side.cooking_time
    est_price = (
        _estimate_recipe_price(main, payload.person_count)
        + _estimate_recipe_price(soup, payload.person_count)
        + _estimate_recipe_price(side, payload.person_count)
    )
    nutrition_summary = _calculate_meal_set_nutrition([main, soup, side], payload.person_count)

    return MealSetComboOut(
        combo_id=payload.combo_id,
        title=f"Mâm cơm {main.recipe_name}",
        tag="Đã chốt mâm cơm",
        tag_color="#4CAF50",
        total_cook_time_minutes=total_time,
        estimated_price=est_price,
        nutrition_summary=nutrition_summary,
        main_dish=map_recipe_to_out(main),
        soup_dish=map_recipe_to_out(soup),
        side_dish=map_recipe_to_out(side),
        missing_ingredients_count=len(all_missing),
    )
