from datetime import date, datetime, time, timedelta, timezone
from typing import List, Optional, Tuple

from sqlalchemy import func, or_, select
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


def _history_load_options():
    """Tải sẵn quan hệ công thức + dinh dưỡng + đơn giá để tính kcal/chi phí không bị N+1."""
    return (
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


async def list_meal_histories(
    db: AsyncSession,
    user_id: int,
    days: int = 30,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    q: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[MealHistory], int]:
    """Lấy danh sách lịch sử bữa ăn của user theo bộ lọc ngày/từ khóa và phân trang."""
    conditions = [MealHistory.user_id == user_id]

    if from_date is not None or to_date is not None:
        if from_date is not None:
            conditions.append(MealHistory.cooked_at >= datetime.combine(from_date, time.min))
        if to_date is not None:
            next_day_start = datetime.combine(to_date + timedelta(days=1), time.min)
            conditions.append(MealHistory.cooked_at < next_day_start)
    else:
        cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
        conditions.append(MealHistory.cooked_at >= cutoff)

    keyword = (q or "").strip()
    if keyword:
        pattern = f"%{keyword}%"
        conditions.append(
            or_(
                MealHistory.meal_name.ilike(pattern),
                MealHistory.recipes.any(
                    MealHistoryRecipe.recipe.has(Recipe.recipe_name.ilike(pattern))
                ),
            )
        )

    count_stmt = select(func.count()).select_from(MealHistory).where(*conditions)
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    offset = (page - 1) * limit
    stmt = (
        select(MealHistory)
        .options(*_history_load_options())
        .where(*conditions)
        .order_by(MealHistory.cooked_at.desc(), MealHistory.history_id.desc())
        .offset(offset)
        .limit(limit)
    )
    result = await db.execute(stmt)
    return list(result.scalars().unique().all()), total


async def get_by_id_for_user(
    db: AsyncSession, history_id: int, user_id: int
) -> Optional[MealHistory]:
    """Lấy chi tiết một bản ghi lịch sử bữa ăn thuộc đúng user."""
    stmt = (
        select(MealHistory)
        .options(*_history_load_options())
        .where(
            MealHistory.history_id == history_id,
            MealHistory.user_id == user_id,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def find_same_day_by_name(
    db: AsyncSession,
    user_id: int,
    meal_name: str,
    target_date: date,
) -> List[MealHistory]:
    """Tìm các bản ghi cùng user_id, cùng ngày và cùng meal_name để kiểm tra idempotent."""
    day_start = datetime.combine(target_date, time.min)
    next_day_start = datetime.combine(target_date + timedelta(days=1), time.min)
    stmt = (
        select(MealHistory)
        .options(*_history_load_options())
        .where(
            MealHistory.user_id == user_id,
            MealHistory.meal_name == meal_name,
            MealHistory.cooked_at >= day_start,
            MealHistory.cooked_at < next_day_start,
        )
        .order_by(MealHistory.history_id.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().unique().all())


async def get_existing_recipe_ids(db: AsyncSession, recipe_ids: List[int]) -> set[int]:
    """Trả về tập hợp các recipe_id thực sự tồn tại trong bảng recipe."""
    if not recipe_ids:
        return set()
    stmt = select(Recipe.recipe_id).where(Recipe.recipe_id.in_(recipe_ids))
    result = await db.execute(stmt)
    return set(result.scalars().all())


async def create_meal_history(
    db: AsyncSession,
    user_id: int,
    meal_name: str,
    cooked_at: datetime,
    recipe_ids: List[int],
) -> MealHistory:
    """Tạo bản ghi meal_history kèm các liên kết meal_history_recipe."""
    history = MealHistory(
        user_id=user_id,
        meal_name=meal_name,
        cooked_at=cooked_at,
    )
    db.add(history)
    await db.flush()

    for rid in recipe_ids:
        db.add(MealHistoryRecipe(history_id=history.history_id, recipe_id=rid))

    await db.commit()
    loaded = await get_by_id_for_user(db, history_id=history.history_id, user_id=user_id)
    return loaded if loaded is not None else history


async def delete_meal_history(db: AsyncSession, history: MealHistory) -> None:
    """Xóa bản ghi lịch sử bữa ăn khỏi CSDL."""
    await db.delete(history)
    await db.commit()
