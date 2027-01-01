import math
from datetime import date, datetime, timezone
from typing import List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import MealHistory
from app.repositories import meal_history_repo
from app.schemas.common import PaginationMeta
from app.schemas.meal_history import (
    MealHistoryCreate,
    MealHistoryOut,
    MealHistoryRecipeItem,
)
from app.services.recommendation_service import (
    _calculate_recipe_nutrition,
    _estimate_recipe_price,
)


def _map_history_to_out(history: MealHistory) -> MealHistoryOut:
    """Ánh xạ MealHistory ORM sang MealHistoryOut kèm tổng kcal và chi phí ước tính."""
    total_kcal = 0.0
    estimated_cost = 0.0
    recipes_out: List[MealHistoryRecipeItem] = []

    for mhr in history.recipes:
        recipe = mhr.recipe
        if recipe is None:
            continue
        r_nut = _calculate_recipe_nutrition(recipe, person_count=1)
        r_cost = _estimate_recipe_price(recipe, person_count=1)
        total_kcal += float(r_nut.get("kcal", 0.0))
        estimated_cost += float(r_cost)
        recipes_out.append(
            MealHistoryRecipeItem(
                recipe_id=recipe.recipe_id,
                recipe_name=recipe.recipe_name,
                image_url=recipe.image_url,
                cooking_time=recipe.cooking_time,
                dish_type_id=recipe.dish_type_id,
            )
        )

    return MealHistoryOut(
        history_id=history.history_id,
        meal_name=history.meal_name,
        cooked_at=history.cooked_at,
        total_kcal=round(total_kcal, 1),
        estimated_cost=round(estimated_cost, 0),
        recipes=recipes_out,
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
) -> Tuple[List[MealHistoryOut], PaginationMeta]:
    """Lấy danh sách lịch sử bữa ăn đã lưu của user có phân trang."""
    rows, total = await meal_history_repo.list_meal_histories(
        db=db,
        user_id=user_id,
        days=days,
        from_date=from_date,
        to_date=to_date,
        q=q,
        page=page,
        limit=limit,
    )
    items = [_map_history_to_out(h) for h in rows]
    total_pages = math.ceil(total / limit) if total > 0 else 0
    meta = PaginationMeta(
        page=page,
        limit=limit,
        total_items=total,
        total_pages=total_pages,
    )
    return items, meta


async def create_meal_history(
    db: AsyncSession,
    user_id: int,
    payload: MealHistoryCreate,
) -> Tuple[MealHistoryOut, bool]:
    """
    Lưu bữa ăn vào lịch sử (idempotent theo user_id + ngày + meal_name + tập recipe_ids).
    Trả về `(MealHistoryOut, created)` trong đó `created=False` nếu trả lại bản ghi đã tồn tại.
    """
    existing_ids = await meal_history_repo.get_existing_recipe_ids(db, payload.recipe_ids)
    missing_ids = [rid for rid in payload.recipe_ids if rid not in existing_ids]
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức với recipe_id: {missing_ids}",
        )

    cooked_at = payload.cooked_at or datetime.now(timezone.utc).replace(tzinfo=None)
    target_set = set(payload.recipe_ids)

    same_day_records = await meal_history_repo.find_same_day_by_name(
        db=db,
        user_id=user_id,
        meal_name=payload.meal_name,
        target_date=cooked_at.date(),
    )
    for rec in same_day_records:
        rec_recipe_ids = {mhr.recipe_id for mhr in rec.recipes}
        if rec_recipe_ids == target_set:
            return _map_history_to_out(rec), False

    created_history = await meal_history_repo.create_meal_history(
        db=db,
        user_id=user_id,
        meal_name=payload.meal_name,
        cooked_at=cooked_at,
        recipe_ids=payload.recipe_ids,
    )
    return _map_history_to_out(created_history), True


async def delete_meal_history(
    db: AsyncSession,
    user_id: int,
    history_id: int,
) -> None:
    """Xóa một bản ghi lịch sử bữa ăn thuộc người dùng hiện tại."""
    history = await meal_history_repo.get_by_id_for_user(
        db=db, history_id=history_id, user_id=user_id
    )
    if history is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bản ghi lịch sử bữa ăn",
        )
    await meal_history_repo.delete_meal_history(db, history)
