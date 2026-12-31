from datetime import date
from typing import Dict, List, Optional, Sequence

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    Ingredient,
    IngredientNutrient,
    MealPlanItem,
    Recipe,
    RecipeIngredient,
    _utcnow_naive,
)
from app.schemas.meal_plan import MealPlanSlotItemIn, MealPlanWeekDayIn, MealType


_MEAL_PLAN_ADVISORY_LOCK_NS = 2101


async def _acquire_user_write_lock(db: AsyncSession, user_id: int) -> None:
    """Khóa transaction-level theo user_id để tuần tự hóa các thao tác ghi đồng thời."""
    await db.execute(
        select(func.pg_advisory_xact_lock(_MEAL_PLAN_ADVISORY_LOCK_NS, user_id))
    )


def _meal_plan_load_options():
    """Tải sẵn quan hệ công thức + dinh dưỡng + quy đổi đơn vị để tính macro không bị N+1."""
    return (
        selectinload(MealPlanItem.recipe)
        .selectinload(Recipe.recipe_ingredients)
        .selectinload(RecipeIngredient.ingredient)
        .selectinload(Ingredient.nutrients)
        .selectinload(IngredientNutrient.nutrient),
        selectinload(MealPlanItem.recipe)
        .selectinload(Recipe.recipe_ingredients)
        .selectinload(RecipeIngredient.ingredient)
        .selectinload(Ingredient.unit_conversions),
    )


async def list_by_date_range(
    db: AsyncSession,
    user_id: int,
    from_date: date,
    to_date: date,
) -> List[MealPlanItem]:
    """Lấy toàn bộ các món trong kế hoạch thực đơn của user trong khoảng [from_date, to_date]."""
    stmt = (
        select(MealPlanItem)
        .options(*_meal_plan_load_options())
        .where(
            MealPlanItem.user_id == user_id,
            MealPlanItem.plan_date >= from_date,
            MealPlanItem.plan_date <= to_date,
        )
        .order_by(
            MealPlanItem.plan_date.asc(),
            MealPlanItem.meal_type.asc(),
            MealPlanItem.sort_order.asc(),
            MealPlanItem.plan_item_id.asc(),
        )
    )
    result = await db.execute(stmt)
    return list(result.scalars().unique().all())


async def get_existing_recipe_ids(db: AsyncSession, recipe_ids: Sequence[int]) -> set[int]:
    """Trả về tập hợp các recipe_id thực sự tồn tại trong bảng recipe."""
    if not recipe_ids:
        return set()
    stmt = select(Recipe.recipe_id).where(Recipe.recipe_id.in_(set(recipe_ids)))
    result = await db.execute(stmt)
    return set(result.scalars().all())


async def get_day_servings(
    db: AsyncSession,
    user_id: int,
    plan_date: date,
) -> Optional[int]:
    """Lấy số người ăn (servings) hiện đang lưu cho một ngày cụ thể."""
    stmt = (
        select(MealPlanItem.servings)
        .where(
            MealPlanItem.user_id == user_id,
            MealPlanItem.plan_date == plan_date,
        )
        .order_by(MealPlanItem.plan_item_id.asc())
        .limit(1)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def upsert_day_plan(
    db: AsyncSession,
    user_id: int,
    plan_date: date,
    requested_servings: Optional[int],
    meal_slots_to_replace: Dict[MealType, List[MealPlanSlotItemIn]],
) -> List[MealPlanItem]:
    """
    Cập nhật thực đơn 1 ngày trong 1 transaction có advisory lock theo user_id:
    - Chỉ thay thế các bữa có mặt trong `meal_slots_to_replace`.
    - Nếu `requested_servings` được truyền, đồng bộ `servings` cho toàn bộ các món thuộc ngày đó;
      nếu bỏ trống, đọc `servings` hiện có ngay sau lock để tránh lệch giữa các bữa.
    """
    await _acquire_user_write_lock(db, user_id)

    if requested_servings is not None:
        effective_servings = requested_servings
        update_all_servings = True
    else:
        existing_servings = await get_day_servings(
            db=db, user_id=user_id, plan_date=plan_date
        )
        effective_servings = existing_servings if existing_servings is not None else 1
        update_all_servings = False

    now = _utcnow_naive()

    if meal_slots_to_replace:
        target_meals = list(meal_slots_to_replace.keys())
        await db.execute(
            delete(MealPlanItem).where(
                MealPlanItem.user_id == user_id,
                MealPlanItem.plan_date == plan_date,
                MealPlanItem.meal_type.in_(target_meals),
            )
        )

        new_rows: List[MealPlanItem] = []
        for meal_type, items in meal_slots_to_replace.items():
            for idx, item in enumerate(items):
                new_rows.append(
                    MealPlanItem(
                        user_id=user_id,
                        plan_date=plan_date,
                        meal_type=meal_type,
                        recipe_id=item.recipe_id,
                        dish_role=item.dish_role,
                        servings=effective_servings,
                        sort_order=idx,
                        created_at=now,
                        updated_at=now,
                    )
                )
        if new_rows:
            db.add_all(new_rows)
            await db.flush()

    if update_all_servings:
        await db.execute(
            update(MealPlanItem)
            .where(
                MealPlanItem.user_id == user_id,
                MealPlanItem.plan_date == plan_date,
            )
            .values(servings=effective_servings, updated_at=now)
        )

    await db.commit()
    return await list_by_date_range(db, user_id=user_id, from_date=plan_date, to_date=plan_date)


async def upsert_week_plan(
    db: AsyncSession,
    user_id: int,
    from_date: date,
    to_date: date,
    replace_range: bool,
    days_payload: List[MealPlanWeekDayIn],
) -> List[MealPlanItem]:
    """Lưu/đồng bộ hàng loạt thực đơn nhiều ngày trong 1 transaction duy nhất."""
    await _acquire_user_write_lock(db, user_id)
    now = _utcnow_naive()

    if replace_range:
        await db.execute(
            delete(MealPlanItem).where(
                MealPlanItem.user_id == user_id,
                MealPlanItem.plan_date >= from_date,
                MealPlanItem.plan_date <= to_date,
            )
        )
    elif days_payload:
        target_dates = [day.plan_date for day in days_payload]
        await db.execute(
            delete(MealPlanItem).where(
                MealPlanItem.user_id == user_id,
                MealPlanItem.plan_date.in_(target_dates),
            )
        )

    new_rows: List[MealPlanItem] = []
    for day in days_payload:
        for meal_type in ("breakfast", "lunch", "dinner"):
            slot_items: List[MealPlanSlotItemIn] = getattr(day, meal_type)
            for idx, item in enumerate(slot_items):
                new_rows.append(
                    MealPlanItem(
                        user_id=user_id,
                        plan_date=day.plan_date,
                        meal_type=meal_type,
                        recipe_id=item.recipe_id,
                        dish_role=item.dish_role,
                        servings=day.servings,
                        sort_order=idx,
                        created_at=now,
                        updated_at=now,
                    )
                )

    if new_rows:
        db.add_all(new_rows)

    await db.commit()
    return await list_by_date_range(db, user_id=user_id, from_date=from_date, to_date=to_date)


async def delete_day_plan(
    db: AsyncSession,
    user_id: int,
    plan_date: date,
    meal_type: Optional[MealType] = None,
) -> int:
    """Xóa thực đơn 1 ngày (hoặc 1 bữa cụ thể trong ngày) và trả về số dòng đã xóa."""
    await _acquire_user_write_lock(db, user_id)
    conditions = [
        MealPlanItem.user_id == user_id,
        MealPlanItem.plan_date == plan_date,
    ]
    if meal_type is not None:
        conditions.append(MealPlanItem.meal_type == meal_type)

    result = await db.execute(delete(MealPlanItem).where(*conditions))
    await db.commit()
    return int(result.rowcount or 0)
