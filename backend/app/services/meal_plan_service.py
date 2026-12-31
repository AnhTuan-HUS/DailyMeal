from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import MealPlanItem
from app.repositories import meal_plan_repo
from app.schemas.meal_plan import (
    MealPlanDayOut,
    MealPlanDayUpsert,
    MealPlanDeleteOut,
    MealPlanRangeOut,
    MealPlanSlotItemIn,
    MealPlanSlotItemOut,
    MealPlanWeekUpsert,
    MealType,
)
from app.services.recommendation_service import _calculate_recipe_nutrition

VN_TZ = timezone(timedelta(hours=7))
MEAL_TYPES: tuple[MealType, ...] = ("breakfast", "lunch", "dinner")
MAX_RANGE_DAYS = 31


def today_vn() -> date:
    """Trả về ngày hiện tại theo múi giờ Việt Nam (UTC+7)."""
    return datetime.now(VN_TZ).date()


def _resolve_date_range(
    from_date: Optional[date],
    to_date: Optional[date],
) -> Tuple[date, date]:
    """Chuẩn hóa & kiểm tra khoảng ngày truy vấn [from_date, to_date] (tối đa 31 ngày)."""
    if from_date is None and to_date is None:
        today = today_vn()
        monday = today - timedelta(days=today.weekday())
        from_date = monday
        to_date = monday + timedelta(days=6)
    elif from_date is not None and to_date is None:
        to_date = from_date + timedelta(days=6)
    elif from_date is None and to_date is not None:
        from_date = to_date - timedelta(days=6)

    assert from_date is not None and to_date is not None
    if from_date > to_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="from_date phải nhỏ hơn hoặc bằng to_date",
        )
    if (to_date - from_date).days + 1 > MAX_RANGE_DAYS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Khoảng ngày truy vấn không được vượt quá {MAX_RANGE_DAYS} ngày",
        )
    return from_date, to_date


async def _validate_recipes_exist(db: AsyncSession, recipe_ids: List[int]) -> None:
    """Kiểm tra toàn bộ recipe_id gửi lên có tồn tại trong bảng recipe không."""
    if not recipe_ids:
        return
    unique_ids = list(dict.fromkeys(recipe_ids))
    existing_ids = await meal_plan_repo.get_existing_recipe_ids(db, unique_ids)
    missing_ids = [rid for rid in unique_ids if rid not in existing_ids]
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức với recipe_id: {missing_ids}",
        )


def _map_item_to_out(
    item: MealPlanItem,
    nutrition_cache: Optional[Dict[int, Dict[str, float]]] = None,
) -> MealPlanSlotItemOut:
    """Ánh xạ MealPlanItem ORM sang MealPlanSlotItemOut kèm 5 chỉ số macro (1 khẩu phần)."""
    recipe = item.recipe
    if recipe is None:
        nut: Dict[str, float] = {}
    elif nutrition_cache is not None:
        cached = nutrition_cache.get(item.recipe_id)
        if cached is None:
            cached = _calculate_recipe_nutrition(recipe, person_count=1)
            nutrition_cache[item.recipe_id] = cached
        nut = cached
    else:
        nut = _calculate_recipe_nutrition(recipe, person_count=1)

    return MealPlanSlotItemOut(
        recipe_id=item.recipe_id,
        dish_role=item.dish_role,
        sort_order=item.sort_order,
        recipe_name=recipe.recipe_name if recipe is not None else "",
        image_url=recipe.image_url if recipe is not None else None,
        cook_time_minutes=recipe.cooking_time if recipe is not None else None,
        dish_type_id=recipe.dish_type_id if recipe is not None else None,
        calories=round(float(nut.get("kcal", 0.0)), 1),
        protein_g=round(float(nut.get("protein", 0.0)), 1),
        carbs_g=round(float(nut.get("carb", 0.0)), 1),
        fat_g=round(float(nut.get("fat", 0.0)), 1),
        fiber_g=round(float(nut.get("fiber", 0.0)), 1),
    )


def _group_items_to_days(items: List[MealPlanItem]) -> List[MealPlanDayOut]:
    """Nhóm các dòng MealPlanItem theo ngày (tăng dần) và phân loại vào 3 bữa."""
    grouped: Dict[date, List[MealPlanItem]] = defaultdict(list)
    for item in items:
        grouped[item.plan_date].append(item)

    nutrition_cache: Dict[int, Dict[str, float]] = {}
    days_out: List[MealPlanDayOut] = []
    for plan_date in sorted(grouped.keys()):
        day_items = grouped[plan_date]
        slots: Dict[MealType, List[MealPlanSlotItemOut]] = {
            "breakfast": [],
            "lunch": [],
            "dinner": [],
        }
        for item in day_items:
            if item.meal_type in slots:
                slots[item.meal_type].append(_map_item_to_out(item, nutrition_cache))

        for meal_type in MEAL_TYPES:
            slots[meal_type].sort(key=lambda x: x.sort_order)

        days_out.append(
            MealPlanDayOut(
                plan_date=plan_date,
                servings=day_items[0].servings,
                breakfast=slots["breakfast"],
                lunch=slots["lunch"],
                dinner=slots["dinner"],
            )
        )
    return days_out


async def get_meal_plans(
    db: AsyncSession,
    user_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
) -> MealPlanRangeOut:
    """Lấy kế hoạch thực đơn theo khoảng ngày (mặc định tuần hiện tại T2..CN theo UTC+7)."""
    resolved_from, resolved_to = _resolve_date_range(from_date, to_date)
    items = await meal_plan_repo.list_by_date_range(
        db=db,
        user_id=user_id,
        from_date=resolved_from,
        to_date=resolved_to,
    )
    return MealPlanRangeOut(
        from_date=resolved_from,
        to_date=resolved_to,
        days=_group_items_to_days(items),
    )


async def get_day_meal_plan(
    db: AsyncSession,
    user_id: int,
    plan_date: date,
) -> Optional[MealPlanDayOut]:
    """Lấy kế hoạch thực đơn của đúng 1 ngày (trả None nếu ngày đó chưa có món)."""
    items = await meal_plan_repo.list_by_date_range(
        db=db,
        user_id=user_id,
        from_date=plan_date,
        to_date=plan_date,
    )
    days = _group_items_to_days(items)
    return days[0] if days else None


async def upsert_day_meal_plan(
    db: AsyncSession,
    user_id: int,
    plan_date: date,
    payload: MealPlanDayUpsert,
) -> MealPlanDayOut:
    """Lưu hoặc cập nhật một phần thực đơn của 1 ngày."""
    meal_slots_to_replace: Dict[MealType, List[MealPlanSlotItemIn]] = {}
    all_recipe_ids: List[int] = []

    for meal_type in MEAL_TYPES:
        slot_value = getattr(payload, meal_type)
        if slot_value is not None:
            meal_slots_to_replace[meal_type] = slot_value
            all_recipe_ids.extend(item.recipe_id for item in slot_value)

    await _validate_recipes_exist(db, all_recipe_ids)

    items = await meal_plan_repo.upsert_day_plan(
        db=db,
        user_id=user_id,
        plan_date=plan_date,
        requested_servings=payload.servings,
        meal_slots_to_replace=meal_slots_to_replace,
    )
    days = _group_items_to_days(items)
    if days:
        return days[0]
    if not meal_slots_to_replace and payload.servings is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Ngày này chưa có món ăn nào để cập nhật số người ăn (servings)",
        )
    return MealPlanDayOut(
        plan_date=plan_date,
        servings=1,
        breakfast=[],
        lunch=[],
        dinner=[],
    )


async def upsert_week_meal_plan(
    db: AsyncSession,
    user_id: int,
    payload: MealPlanWeekUpsert,
) -> MealPlanRangeOut:
    """Lưu/đồng bộ hàng loạt thực đơn cả tuần trong 1 DB transaction."""
    all_recipe_ids: List[int] = []
    for day in payload.days:
        for meal_type in MEAL_TYPES:
            all_recipe_ids.extend(item.recipe_id for item in getattr(day, meal_type))

    await _validate_recipes_exist(db, all_recipe_ids)

    items = await meal_plan_repo.upsert_week_plan(
        db=db,
        user_id=user_id,
        from_date=payload.from_date,
        to_date=payload.to_date,
        replace_range=payload.replace_range,
        days_payload=payload.days,
    )
    return MealPlanRangeOut(
        from_date=payload.from_date,
        to_date=payload.to_date,
        days=_group_items_to_days(items),
    )


async def delete_day_meal_plan(
    db: AsyncSession,
    user_id: int,
    plan_date: date,
    meal_type: Optional[MealType] = None,
) -> MealPlanDeleteOut:
    """Xóa thực đơn 1 ngày hoặc 1 bữa cụ thể của người dùng hiện tại."""
    deleted_count = await meal_plan_repo.delete_day_plan(
        db=db,
        user_id=user_id,
        plan_date=plan_date,
        meal_type=meal_type,
    )
    return MealPlanDeleteOut(
        plan_date=plan_date,
        meal_type=meal_type,
        deleted_count=deleted_count,
    )
