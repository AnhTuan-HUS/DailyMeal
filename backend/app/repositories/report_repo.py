from datetime import datetime, timedelta
from typing import List
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    Ingredient,
    IngredientNutrient,
    MealHistory,
    MealHistoryRecipe,
    Recipe,
    RecipeIngredient,
)


async def get_meal_histories_since(
    db: AsyncSession,
    user_id: int,
    days: int = 7,
) -> List[MealHistory]:
    """Lấy lịch sử bữa ăn của user trong `days` ngày gần nhất kèm đầy đủ dinh dưỡng/đơn giá."""
    cutoff = datetime.utcnow() - timedelta(days=days)
    stmt = (
        select(MealHistory)
        .options(
            selectinload(MealHistory.recipes)
            .selectinload(MealHistoryRecipe.recipe)
            .selectinload(Recipe.recipe_ingredients)
            .selectinload(RecipeIngredient.ingredient)
            .selectinload(Ingredient.nutrients)
            .selectinload(IngredientNutrient.nutrient),
            selectinload(MealHistory.recipes)
            .selectinload(MealHistoryRecipe.recipe)
            .selectinload(Recipe.recipe_ingredients)
            .selectinload(RecipeIngredient.ingredient)
            .selectinload(Ingredient.unit_conversions),
        )
        .where(
            MealHistory.user_id == user_id,
            MealHistory.cooked_at >= cutoff,
        )
        .order_by(MealHistory.cooked_at.asc(), MealHistory.history_id.asc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().unique().all())
