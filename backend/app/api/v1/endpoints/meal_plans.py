from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ResponseEnvelope
from app.schemas.meal_plan import (
    MealPlanDayOut,
    MealPlanDayUpsert,
    MealPlanDeleteOut,
    MealPlanRangeOut,
    MealPlanWeekUpsert,
    MealType,
)
from app.services import meal_plan_service

router = APIRouter()


@router.get(
    "",
    response_model=ResponseEnvelope[MealPlanRangeOut],
    summary="Lấy kế hoạch thực đơn theo khoảng ngày",
    description="Lấy kế hoạch thực đơn của người dùng hiện tại trong khoảng from_date..to_date (mặc định tuần hiện tại T2..CN theo UTC+7, tối đa 31 ngày)",
)
async def get_meal_plans(
    from_date: Optional[date] = Query(None, description="Ngày bắt đầu (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="Ngày kết thúc (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[MealPlanRangeOut]:
    data = await meal_plan_service.get_meal_plans(
        db=db,
        user_id=current_user.user_id,
        from_date=from_date,
        to_date=to_date,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy kế hoạch thực đơn thành công",
        data=data,
    )


@router.put(
    "/days/{plan_date}",
    response_model=ResponseEnvelope[MealPlanDayOut],
    summary="Lưu hoặc cập nhật thực đơn 1 ngày",
    description="Cập nhật toàn bộ hoặc từng bữa (breakfast/lunch/dinner) và số người ăn (servings) cho 1 ngày cụ thể",
)
async def upsert_day_meal_plan(
    payload: MealPlanDayUpsert,
    plan_date: date = Path(..., description="Ngày áp dụng thực đơn (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[MealPlanDayOut]:
    data = await meal_plan_service.upsert_day_meal_plan(
        db=db,
        user_id=current_user.user_id,
        plan_date=plan_date,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Lưu kế hoạch thực đơn ngày thành công",
        data=data,
    )


@router.put(
    "/week",
    response_model=ResponseEnvelope[MealPlanRangeOut],
    summary="Lưu hoặc đồng bộ hàng loạt thực đơn cả tuần",
    description="Lưu hoặc đồng bộ nhiều ngày trong 1 transaction (hỗ trợ replace_range=true để thay thế cả khoảng ngày)",
)
async def upsert_week_meal_plan(
    payload: MealPlanWeekUpsert,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[MealPlanRangeOut]:
    data = await meal_plan_service.upsert_week_meal_plan(
        db=db,
        user_id=current_user.user_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Đồng bộ kế hoạch thực đơn tuần thành công",
        data=data,
    )


@router.delete(
    "/days/{plan_date}",
    response_model=ResponseEnvelope[MealPlanDeleteOut],
    summary="Xóa thực đơn 1 ngày hoặc 1 bữa",
    description="Xóa toàn bộ thực đơn của ngày plan_date, hoặc chỉ 1 bữa khi truyền query meal_type",
)
async def delete_day_meal_plan(
    plan_date: date = Path(..., description="Ngày cần xóa thực đơn (YYYY-MM-DD)"),
    meal_type: Optional[MealType] = Query(
        None,
        description="Bữa ăn cần xóa (breakfast/lunch/dinner); bỏ trống để xóa cả ngày",
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[MealPlanDeleteOut]:
    data = await meal_plan_service.delete_day_meal_plan(
        db=db,
        user_id=current_user.user_id,
        plan_date=plan_date,
        meal_type=meal_type,
    )
    return ResponseEnvelope(
        success=True,
        message="Đã xóa kế hoạch thực đơn thành công",
        data=data,
    )
