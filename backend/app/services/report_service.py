from collections import Counter, defaultdict
from datetime import date
from typing import Dict, List
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Recipe
from app.repositories import report_repo
from app.schemas.report import (
    DailyNutritionItem,
    NutritionReportOut,
    ProteinGroupShare,
)
from app.services.recommendation_service import (
    _NUTRIENT_KEYS,
    _calculate_recipe_nutrition,
    _estimate_grams,
    _estimate_recipe_price,
)

_PROTEIN_FOOD_GROUPS = (
    ("Thịt", "Thịt"),
    ("Thủy sản", "Thủy hải sản"),
    ("Trứng", "Trứng"),
    ("Sữa", "Sữa & chế phẩm"),
    ("Đậu", "Đậu & hạt"),
    ("Hạt", "Đậu & hạt"),
)


def _classify_protein_group(recipe: Recipe) -> str:
    """Phân loại nhóm đạm chính của món ăn theo nguyên liệu có khối lượng lớn nhất trong nhóm đạm."""
    best_group = "Rau củ / Khác"
    best_grams = 0.0

    for ri in recipe.recipe_ingredients:
        ing = ri.ingredient
        if ing is None:
            continue
        food_group = (getattr(ing, "food_group", "") or "").strip()
        matched_label = None
        for keyword, label in _PROTEIN_FOOD_GROUPS:
            if keyword.lower() in food_group.lower():
                matched_label = label
                break
        if matched_label is None:
            continue

        grams = _estimate_grams(
            float(ri.quantity),
            ri.unit,
            getattr(ing, "unit_conversions", None),
        )
        if grams > best_grams:
            best_grams = grams
            # Tách chi tiết thịt heo/bò/gà khi tên nguyên liệu rõ ràng để biểu đồ trực quan hơn
            name_lower = (getattr(ing, "ingredient_name", "") or "").lower()
            if matched_label == "Thịt":
                if "lợn" in name_lower or "heo" in name_lower:
                    best_group = "Thịt lợn"
                elif "bò" in name_lower:
                    best_group = "Thịt bò"
                elif "gà" in name_lower or "vịt" in name_lower:
                    best_group = "Gia cầm"
                else:
                    best_group = "Thịt khác"
            else:
                best_group = matched_label

    return best_group


async def get_nutrition_report(
    db: AsyncSession,
    user_id: int,
    days: int = 7,
    person_count: int = 1,
) -> NutritionReportOut:
    """Tổng hợp dinh dưỡng, chi phí ước tính và phân bổ nhóm đạm từ lịch sử bữa ăn."""
    histories = await report_repo.get_meal_histories_since(db, user_id=user_id, days=days)

    daily_meals: Dict[date, int] = defaultdict(int)
    daily_cost: Dict[date, float] = defaultdict(float)
    daily_nut: Dict[date, Dict[str, float]] = defaultdict(
        lambda: {k: 0.0 for k in _NUTRIENT_KEYS}
    )
    protein_counts: Counter[str] = Counter()
    total_recipes = 0
    total_cost = 0.0
    total_nut = {k: 0.0 for k in _NUTRIENT_KEYS}

    for history in histories:
        day = history.cooked_at.date()
        daily_meals[day] += 1
        for mhr in history.recipes:
            recipe = mhr.recipe
            if recipe is None:
                continue
            total_recipes += 1
            r_cost = _estimate_recipe_price(recipe, person_count=person_count)
            r_nut = _calculate_recipe_nutrition(recipe, person_count=person_count)

            daily_cost[day] += r_cost
            total_cost += r_cost
            for k in _NUTRIENT_KEYS:
                val = float(r_nut.get(k, 0.0))
                daily_nut[day][k] += val
                total_nut[k] += val

            protein_counts[_classify_protein_group(recipe)] += 1

    active_days = len(daily_meals)
    daily_breakdown: List[DailyNutritionItem] = [
        DailyNutritionItem(
            date=d,
            meals_count=daily_meals[d],
            estimated_cost=round(daily_cost[d], 0),
            nutrition={k: round(daily_nut[d][k], 1) for k in _NUTRIENT_KEYS},
        )
        for d in sorted(daily_meals.keys())
    ]

    if active_days > 0:
        avg_cost = round(total_cost / active_days, 0)
        avg_nut = {k: round(total_nut[k] / active_days, 1) for k in _NUTRIENT_KEYS}
    else:
        avg_cost = 0.0
        avg_nut = {k: 0.0 for k in _NUTRIENT_KEYS}

    protein_distribution = [
        ProteinGroupShare(
            protein_group=group,
            dish_count=cnt,
            percentage=round(100.0 * cnt / total_recipes, 1) if total_recipes > 0 else 0.0,
        )
        for group, cnt in protein_counts.most_common()
    ]

    return NutritionReportOut(
        days=days,
        person_count=person_count,
        total_meals=len(histories),
        total_recipes=total_recipes,
        total_estimated_cost=round(total_cost, 0),
        average_daily_cost=avg_cost,
        average_daily_nutrition=avg_nut,
        daily_breakdown=daily_breakdown,
        protein_distribution=protein_distribution,
    )
