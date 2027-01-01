from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, Path, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ResponseEnvelope
from app.schemas.meal_history import MealHistoryCreate, MealHistoryOut
from app.services import meal_history_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.get(
    "",
    response_model=ResponseEnvelope[List[MealHistoryOut]],
    summary="Lấy danh sách lịch sử bữa ăn đã lưu",
    description="Lấy lịch sử các bữa ăn đã lưu của người dùng hiện tại, hỗ trợ lọc theo ngày, tìm kiếm và phân trang",
)
async def list_meal_history(
    days: int = Query(30, ge=1, le=365, description="Số ngày gần nhất (bỏ qua nếu có from_date/to_date)"),
    from_date: Optional[date] = Query(None, description="Lọc từ ngày (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="Lọc đến hết ngày (YYYY-MM-DD)"),
    q: Optional[str] = Query(None, description="Tìm theo tên bữa ăn hoặc tên món ăn"),
    page: int = Query(1, ge=1, le=INT32_MAX, description="Trang hiện tại"),
    limit: int = Query(20, ge=1, le=100, description="Số bản ghi mỗi trang"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[List[MealHistoryOut]]:
    items, meta = await meal_history_service.list_meal_histories(
        db=db,
        user_id=current_user.user_id,
        days=days,
        from_date=from_date,
        to_date=to_date,
        q=q,
        page=page,
        limit=limit,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy lịch sử bữa ăn thành công",
        data=items,
        meta=meta,
    )


@router.post(
    "",
    response_model=ResponseEnvelope[MealHistoryOut],
    status_code=status.HTTP_201_CREATED,
    summary="Lưu bữa ăn đã qua ngày vào lịch sử",
    description="Lưu bữa ăn vào lịch sử của người dùng hiện tại (idempotent theo ngày, tên bữa và tập món ăn)",
)
async def create_meal_history(
    payload: MealHistoryCreate,
    response: Response,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[MealHistoryOut]:
    data, created = await meal_history_service.create_meal_history(
        db=db,
        user_id=current_user.user_id,
        payload=payload,
    )
    if not created:
        response.status_code = status.HTTP_200_OK
    return ResponseEnvelope(
        success=True,
        message="Đã lưu bữa ăn vào lịch sử",
        data=data,
    )


@router.delete(
    "/{history_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa một bản ghi lịch sử bữa ăn",
    description="Xóa bản ghi lịch sử bữa ăn thuộc người dùng hiện tại theo history_id",
)
async def delete_meal_history(
    history_id: int = Path(..., gt=0, le=INT32_MAX, description="ID bản ghi lịch sử bữa ăn"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[None]:
    await meal_history_service.delete_meal_history(
        db=db,
        user_id=current_user.user_id,
        history_id=history_id,
    )
    return ResponseEnvelope(
        success=True,
        message="Đã xóa bữa ăn khỏi lịch sử",
        data=None,
    )
