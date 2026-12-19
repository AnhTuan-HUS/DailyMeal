from datetime import date
from typing import Dict, List, Optional, Set, Tuple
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
)
from app.services.recipe_service import map_recipe_to_out

_NUTRIENT_KEY_MAP = {
    "energy_kcal": "kcal",
    "protein_g": "protein",
    "carb_g": "carb",
    "fat_g": "fat",
}

_BASE_UNIT_TO_GRAMS = {
    "g": 1.0,
    "gr": 1.0,
    "gram": 1.0,
    "kg": 1000.0,
}


_HARD_RESTRICTION_TYPES = frozenset({"ALLERGY", "CANNOT_EAT"})


def _extract_profile_context(profiles: List[EatingProfile]) -> Dict:
    """
    Tách thông tin từ danh sách `EatingProfile` để vừa lọc cứng nguyên liệu kiêng
    (`ALLERGY`, `CANNOT_EAT`), vừa giữ đủ đầu vào cho bước chấm điểm dinh dưỡng & khẩu vị.
    """
    current_year = date.today().year
    hard_excluded_ids: Set[int] = set()
    disliked_ids: Set[int] = set()
    spice_levels: List[int] = []
    member_inputs: List[Dict] = []
    has_incomplete_profile = False

    for p in profiles:
        for r in p.restrictions:
            if r.restriction_type in _HARD_RESTRICTION_TYPES:
                hard_excluded_ids.add(r.ingredient_id)
            elif r.restriction_type == "DISLIKE":
                disliked_ids.add(r.ingredient_id)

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
        "disliked_ids": disliked_ids,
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


def _calculate_meal_set_nutrition(
    recipes: List[Recipe], person_count: int = 1
) -> Dict[str, float]:
    """
    Tính tổng dinh dưỡng (`kcal`, `protein`, `carb`, `fat`) của bộ công thức
    dựa trên `ingredient_nutrient` (hàm lượng trên 100g) nhân với định lượng đã quy đổi sang gram.
    """
    totals = {"kcal": 0.0, "protein": 0.0, "carb": 0.0, "fat": 0.0}
    for recipe in recipes:
        scale = _recipe_scale(recipe, person_count)
        for ri in recipe.recipe_ingredients:
            if ri.ingredient is None:
                continue
            grams = _estimate_grams(
                float(ri.quantity) * scale,
                ri.unit,
                ri.ingredient.unit_conversions,
            )
            qty_factor = grams / 100.0
            for ing_nut in ri.ingredient.nutrients:
                if ing_nut.nutrient is None:
                    continue
                key = _NUTRIENT_KEY_MAP.get(ing_nut.nutrient.nutrient_name)
                if key:
                    totals[key] += float(ing_nut.nutrient_amount) * qty_factor
    return {k: round(v, 1) for k, v in totals.items()}


def _compute_ingredient_diff(
    recipe: Recipe,
    available_map: Dict[int, AvailableIngredient],
    scale: float = 1.0,
) -> Tuple[int, int, List[RecipeIngredientOut]]:
    """
    Đối chiếu nguyên liệu của một công thức với tủ lạnh của người dùng.
    Trả về `(available_count, missing_count, missing_ingredients)`.
    """
    available_count = 0
    missing_ingredients: List[RecipeIngredientOut] = []

    for ri in recipe.recipe_ingredients:
        required_qty = float(ri.quantity) * scale
        avail = available_map.get(ri.ingredient_id)
        avail_qty = float(avail.quantity) if avail else 0.0

        if avail_qty >= required_qty:
            available_count += 1
        else:
            missing_qty = round(required_qty - avail_qty, 2)
            ing_name = ri.ingredient.ingredient_name if ri.ingredient else f"Nguyên liệu #{ri.ingredient_id}"
            missing_ingredients.append(
                RecipeIngredientOut(
                    ingredient_id=ri.ingredient_id,
                    ingredient_name=ing_name,
                    quantity=missing_qty,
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


def _estimate_recipe_price(recipe: Recipe, scale: float = 1.0) -> float:
    """Ước tính chi phí món ăn dựa trên số lượng nguyên liệu (fallback nếu DB chưa có giá)."""
    base = sum(float(ri.quantity) for ri in recipe.recipe_ingredients)
    if base <= 0:
        return 35000.0 * scale
    return round(max(25000.0, len(recipe.recipe_ingredients) * 15000.0) * scale, 0)


async def recommend_dishes(
    db: AsyncSession,
    user_id: int,
    payload: DishRecommendationFilter,
) -> List[DishRecommendationOut]:
    """Gợi ý món ăn lẻ theo hồ sơ ăn uống, nguyên liệu sẵn có và bộ lọc."""
    profiles = await recommendation_repo.get_eating_profiles(
        db, user_id=user_id, profile_ids=payload.profile_ids
    )
    profile_ctx = _extract_profile_context(profiles)
    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)

    candidates = await recommendation_repo.get_candidate_recipes(
        db,
        excluded_ingredient_ids=profile_ctx["hard_excluded_ids"],
        dish_type_id=payload.dish_type_id,
        max_cook_time=payload.max_cook_time,
        exclude_recipe_ids=payload.exclude_recipe_ids,
    )

    scored: List[DishRecommendationOut] = []
    for recipe in candidates:
        avail_cnt, miss_cnt, miss_list = _compute_ingredient_diff(recipe, available_map)
        if payload.use_available_only and miss_cnt > 0:
            continue

        scored.append(
            DishRecommendationOut(
                recipe=map_recipe_to_out(recipe),
                missing_ingredients_count=miss_cnt,
                available_ingredients_count=avail_cnt,
                missing_ingredients=miss_list,
            )
        )

    scored.sort(
        key=lambda item: (item.missing_ingredients_count, -item.available_ingredients_count)
    )
    return scored[: payload.limit]


async def select_dish(
    db: AsyncSession,
    user_id: int,
    payload: DishSelectRequest,
) -> DishSelectResponse:
    """Chốt món ăn đã chọn và tự động thêm nguyên liệu còn thiếu vào danh sách mua sắm."""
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
        )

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
    """Gợi ý các combo mâm cơm 3 món (Mặn, Canh, Xào/Rau) cân bằng."""
    profiles = await recommendation_repo.get_eating_profiles(
        db, user_id=user_id, profile_ids=payload.profile_ids
    )
    profile_ctx = _extract_profile_context(profiles)
    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)

    candidates = await recommendation_repo.get_candidate_recipes(
        db,
        excluded_ingredient_ids=profile_ctx["hard_excluded_ids"],
    )

    mains: List[Recipe] = []
    soups: List[Recipe] = []
    sides: List[Recipe] = []

    for r in candidates:
        role = _classify_dish_role(r)
        if role == "SOUP":
            soups.append(r)
        elif role == "SIDE":
            sides.append(r)
        else:
            mains.append(r)

    if not mains or not soups or not sides:
        return []

    excluded_combos = set(payload.exclude_combo_ids or [])
    scale = payload.person_count / 4.0
    combos: List[MealSetComboOut] = []

    for main in mains[:5]:
        for soup in soups[:4]:
            for side in sides[:4]:
                if len({main.recipe_id, soup.recipe_id, side.recipe_id}) < 3:
                    continue

                combo_id = f"combo_{main.recipe_id}_{soup.recipe_id}_{side.recipe_id}"
                if combo_id in excluded_combos:
                    continue

                total_time = (
                    main.cooking_time + soup.cooking_time + side.cooking_time
                )
                if payload.max_cook_time is not None and total_time > payload.max_cook_time:
                    continue

                est_price = (
                    _estimate_recipe_price(main, scale)
                    + _estimate_recipe_price(soup, scale)
                    + _estimate_recipe_price(side, scale)
                )
                if payload.budget is not None and est_price > payload.budget:
                    continue

                _, m_miss, _ = _compute_ingredient_diff(
                    main, available_map, _recipe_scale(main, payload.person_count)
                )
                _, s_miss, _ = _compute_ingredient_diff(
                    soup, available_map, _recipe_scale(soup, payload.person_count)
                )
                _, sd_miss, _ = _compute_ingredient_diff(
                    side, available_map, _recipe_scale(side, payload.person_count)
                )
                total_missing = m_miss + s_miss + sd_miss

                nutrition_summary = _calculate_meal_set_nutrition(
                    [main, soup, side], payload.person_count
                )

                combos.append(
                    MealSetComboOut(
                        combo_id=combo_id,
                        title=f"Mâm cơm {main.recipe_name}",
                        tag="Cân bằng & Đủ chất" if total_missing <= 3 else "Đa dạng khẩu vị",
                        tag_color="#4CAF50" if total_missing <= 3 else "#2196F3",
                        total_cook_time_minutes=total_time,
                        estimated_price=est_price,
                        nutrition_summary=nutrition_summary,
                        main_dish=map_recipe_to_out(main),
                        soup_dish=map_recipe_to_out(soup),
                        side_dish=map_recipe_to_out(side),
                        missing_ingredients_count=total_missing,
                    )
                )

                if len(combos) >= 10:
                    break
            if len(combos) >= 10:
                break
        if len(combos) >= 10:
            break

    combos.sort(key=lambda c: c.missing_ingredients_count)
    return combos[:5]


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

    scale = payload.person_count / 4.0
    available_map = await recommendation_repo.get_available_ingredient_map(db, user_id=user_id)

    all_missing: Dict[int, Tuple[float, str]] = {}
    for dish in (main, soup, side):
        dish_scale = _recipe_scale(dish, payload.person_count)
        _, _, miss_list = _compute_ingredient_diff(dish, available_map, scale=dish_scale)
        for item in miss_list:
            if item.ingredient_id in all_missing:
                prev_qty, unit = all_missing[item.ingredient_id]
                all_missing[item.ingredient_id] = (round(prev_qty + float(item.quantity), 2), unit)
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
        )

    total_time = main.cooking_time + soup.cooking_time + side.cooking_time
    est_price = (
        _estimate_recipe_price(main, scale)
        + _estimate_recipe_price(soup, scale)
        + _estimate_recipe_price(side, scale)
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
