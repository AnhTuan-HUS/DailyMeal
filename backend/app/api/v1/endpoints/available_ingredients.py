from typing import List, Optional
from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.available_ingredient import (
    AvailableIngredientCreate,
    AvailableIngredientOut,
    AvailableIngredientUpdate,
)
from app.schemas.common import ResponseEnvelope
from app.services import available_ingredient_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.post(
    "",
    response_model=ResponseEnvelope[AvailableIngredientOut],
    status_code=status.HTTP_201_CREATED,
    summary="Thêm thực phẩm sẵn có vào tủ lạnh",
    description="Khai báo thực phẩm đang có trong nhà kèm số lượng, đơn vị và hạn sử dụng",
)
async def create_available_ingredient(
    payload: AvailableIngredientCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[AvailableIngredientOut]:
    """
    Endpoint thêm mới một thực phẩm sẵn có vào tủ lạnh của người dùng đang đăng nhập.
    """
    item_out = await available_ingredient_service.create_available_ingredient(
        db=db,
        user_id=current_user.user_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Thêm thực phẩm sẵn có thành công",
        data=item_out,
    )


@router.get(
    "",
    response_model=ResponseEnvelope[List[AvailableIngredientOut]],
    summary="Xem danh sách thực phẩm sẵn có",
    description="Lấy toàn bộ thực phẩm hiện có trong tủ lạnh của người dùng (hỗ trợ tìm kiếm và lọc theo nhóm thực phẩm)",
)
async def list_available_ingredients(
    q: Optional[str] = Query(
        None, description="Từ khóa tìm kiếm theo tên hoặc mã nguyên liệu"
    ),
    food_group: Optional[str] = Query(None, description="Lọc theo nhóm thực phẩm"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[List[AvailableIngredientOut]]:
    """
    Endpoint lấy danh sách thực phẩm sẵn có trong tủ lạnh của người dùng hiện tại.
    """
    items = await available_ingredient_service.list_available_ingredients(
        db=db,
        user_id=current_user.user_id,
        q=q,
        food_group=food_group,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách thực phẩm sẵn có thành công",
        data=items,
    )


@router.get(
    "/{ingredient_id}",
    response_model=ResponseEnvelope[AvailableIngredientOut],
    summary="Xem chi tiết thực phẩm sẵn có",
    description="Xem chi tiết thông tin và hạn sử dụng của thực phẩm trong tủ lạnh",
)
async def get_available_ingredient(
    ingredient_id: int = Path(..., gt=0, le=INT32_MAX, description="ID nguyên liệu"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[AvailableIngredientOut]:
    """
    Endpoint lấy chi tiết một thực phẩm sẵn có theo `ingredient_id` của người dùng hiện tại.
    """
    item_out = await available_ingredient_service.get_available_ingredient(
        db=db,
        user_id=current_user.user_id,
        ingredient_id=ingredient_id,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy thông tin thực phẩm sẵn có thành công",
        data=item_out,
    )


@router.put(
    "/{ingredient_id}",
    response_model=ResponseEnvelope[AvailableIngredientOut],
    summary="Cập nhật thực phẩm sẵn có",
    description="Điều chỉnh số lượng còn lại, đơn vị tính hoặc hạn sử dụng",
)
async def update_available_ingredient(
    payload: AvailableIngredientUpdate,
    ingredient_id: int = Path(..., gt=0, le=INT32_MAX, description="ID nguyên liệu"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[AvailableIngredientOut]:
    """
    Endpoint cập nhật số lượng, đơn vị hoặc hạn sử dụng của thực phẩm sẵn có.
    """
    item_out = await available_ingredient_service.update_available_ingredient(
        db=db,
        user_id=current_user.user_id,
        ingredient_id=ingredient_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Cập nhật thực phẩm sẵn có thành công",
        data=item_out,
    )


@router.delete(
    "/{ingredient_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa thực phẩm sẵn có",
    description="Xóa thực phẩm khỏi tủ lạnh khi đã nấu hết hoặc quá hạn",
)
async def delete_available_ingredient(
    ingredient_id: int = Path(..., gt=0, le=INT32_MAX, description="ID nguyên liệu"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[None]:
    """
    Endpoint xóa một thực phẩm sẵn có khỏi tủ lạnh của người dùng hiện tại.
    """
    await available_ingredient_service.delete_available_ingredient(
        db=db,
        user_id=current_user.user_id,
        ingredient_id=ingredient_id,
    )
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa thực phẩm ID {ingredient_id} khỏi tủ lạnh",
        data=None,
    )
