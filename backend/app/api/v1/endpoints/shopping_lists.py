from typing import List, Optional
from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ResponseEnvelope
from app.schemas.shopping_list import (
    PurchaseStatusUpdate,
    ShoppingListCreate,
    ShoppingListDetailOut,
    ShoppingListItemCreate,
    ShoppingListItemOut,
    ShoppingListItemUpdate,
    ShoppingListOut,
    ShoppingListUpdate,
)
from app.services import shopping_list_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.post(
    "",
    response_model=ResponseEnvelope[ShoppingListOut],
    status_code=status.HTTP_201_CREATED,
    summary="Tạo danh sách mua sắm mới",
    description="Khởi tạo một danh sách đi chợ mới (có thể gửi kèm danh sách nguyên liệu ban đầu)",
)
async def create_shopping_list(
    payload: ShoppingListCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ShoppingListOut]:
    """
    Endpoint tạo mới một danh sách mua sắm cho người dùng đang đăng nhập.
    """
    list_out = await shopping_list_service.create_shopping_list(
        db=db,
        user_id=current_user.user_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Tạo danh sách mua sắm thành công",
        data=list_out,
    )


@router.get(
    "",
    response_model=ResponseEnvelope[List[ShoppingListOut]],
    summary="Xem danh sách các đợt mua sắm",
    description="Lấy tất cả các danh sách mua sắm của người dùng hiện tại (hỗ trợ tìm kiếm và phân trang)",
)
async def list_shopping_lists(
    q: Optional[str] = Query(None, description="Từ khóa tìm kiếm theo tên danh sách"),
    page: int = Query(1, ge=1, le=INT32_MAX, description="Trang hiện tại"),
    limit: int = Query(20, ge=1, le=100, description="Số lượng mỗi trang"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[List[ShoppingListOut]]:
    """
    Endpoint lấy danh sách các đợt mua sắm của người dùng hiện tại.
    """
    items, meta = await shopping_list_service.list_shopping_lists(
        db=db,
        user_id=current_user.user_id,
        q=q,
        page=page,
        limit=limit,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách các đợt mua sắm thành công",
        data=items,
        meta=meta,
    )


@router.get(
    "/{shopping_list_id}",
    response_model=ResponseEnvelope[ShoppingListDetailOut],
    summary="Xem chi tiết danh sách mua sắm",
    description="Xem các mặt hàng cần mua kèm trạng thái đã mua/chưa mua và phân loại theo quầy",
)
async def get_shopping_list(
    shopping_list_id: int = Path(
        ..., gt=0, le=INT32_MAX, description="ID danh sách mua sắm"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ShoppingListDetailOut]:
    """
    Endpoint xem chi tiết một danh sách mua sắm kèm các mặt hàng và gom nhóm theo quầy.
    """
    detail_out = await shopping_list_service.get_shopping_list(
        db=db,
        user_id=current_user.user_id,
        shopping_list_id=shopping_list_id,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy chi tiết danh sách mua sắm thành công",
        data=detail_out,
    )


@router.put(
    "/{shopping_list_id}",
    response_model=ResponseEnvelope[ShoppingListOut],
    summary="Cập nhật tên danh sách mua sắm",
    description="Đổi tên danh sách mua sắm của người dùng hiện tại",
)
async def update_shopping_list(
    payload: ShoppingListUpdate,
    shopping_list_id: int = Path(
        ..., gt=0, le=INT32_MAX, description="ID danh sách mua sắm"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ShoppingListOut]:
    """
    Endpoint cập nhật thông tin (tên) của danh sách mua sắm.
    """
    updated_out = await shopping_list_service.update_shopping_list(
        db=db,
        user_id=current_user.user_id,
        shopping_list_id=shopping_list_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Cập nhật danh sách mua sắm thành công",
        data=updated_out,
    )


@router.post(
    "/{shopping_list_id}/items",
    response_model=ResponseEnvelope[ShoppingListItemOut],
    status_code=status.HTTP_201_CREATED,
    summary="Thêm nguyên liệu vào danh sách mua sắm",
    description="Bổ sung nguyên liệu cần mua vào danh sách",
)
async def add_item_to_shopping_list(
    payload: ShoppingListItemCreate,
    shopping_list_id: int = Path(
        ..., gt=0, le=INT32_MAX, description="ID danh sách mua sắm"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ShoppingListItemOut]:
    """
    Endpoint thêm một nguyên liệu cần mua vào danh sách mua sắm.
    """
    item_out = await shopping_list_service.add_item_to_shopping_list(
        db=db,
        user_id=current_user.user_id,
        shopping_list_id=shopping_list_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Thêm nguyên liệu vào danh sách mua sắm thành công",
        data=item_out,
    )


@router.put(
    "/{shopping_list_id}/items/{ingredient_id}",
    response_model=ResponseEnvelope[ShoppingListItemOut],
    summary="Cập nhật nguyên liệu cần mua",
    description="Chỉnh sửa số lượng hoặc đơn vị của món đồ cần mua",
)
async def update_shopping_list_item(
    payload: ShoppingListItemUpdate,
    shopping_list_id: int = Path(
        ..., gt=0, le=INT32_MAX, description="ID danh sách mua sắm"
    ),
    ingredient_id: int = Path(..., gt=0, le=INT32_MAX, description="ID nguyên liệu"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ShoppingListItemOut]:
    """
    Endpoint chỉnh sửa số lượng hoặc đơn vị tính của một mặt hàng trong danh sách mua sắm.
    """
    item_out = await shopping_list_service.update_shopping_list_item(
        db=db,
        user_id=current_user.user_id,
        shopping_list_id=shopping_list_id,
        ingredient_id=ingredient_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Cập nhật nguyên liệu trong danh sách mua sắm thành công",
        data=item_out,
    )


@router.patch(
    "/{shopping_list_id}/items/{ingredient_id}/purchase",
    response_model=ResponseEnvelope[ShoppingListItemOut],
    summary="Đánh dấu đã mua nguyên liệu",
    description="Đánh dấu đã mua nguyên liệu; tùy chọn tự động cộng dồn vào thực phẩm sẵn có trong tủ lạnh",
)
async def update_purchase_status(
    payload: PurchaseStatusUpdate,
    shopping_list_id: int = Path(
        ..., gt=0, le=INT32_MAX, description="ID danh sách mua sắm"
    ),
    ingredient_id: int = Path(..., gt=0, le=INT32_MAX, description="ID nguyên liệu"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ShoppingListItemOut]:
    """
    Endpoint đánh dấu trạng thái đã mua/chưa mua và tự động cộng dồn vào tủ lạnh nếu bật `auto_add_to_fridge`.
    """
    item_out = await shopping_list_service.update_purchase_status(
        db=db,
        user_id=current_user.user_id,
        shopping_list_id=shopping_list_id,
        ingredient_id=ingredient_id,
        payload=payload,
    )
    suffix = (
        " và tự động cộng dồn vào tủ lạnh"
        if payload.is_purchased and payload.auto_add_to_fridge
        else ""
    )
    return ResponseEnvelope(
        success=True,
        message=f"Đã cập nhật trạng thái mua nguyên liệu{suffix}",
        data=item_out,
    )


@router.delete(
    "/{shopping_list_id}/items/{ingredient_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa nguyên liệu khỏi danh sách mua sắm",
    description="Xóa nguyên liệu cần mua",
)
async def delete_shopping_list_item(
    shopping_list_id: int = Path(
        ..., gt=0, le=INT32_MAX, description="ID danh sách mua sắm"
    ),
    ingredient_id: int = Path(..., gt=0, le=INT32_MAX, description="ID nguyên liệu"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[None]:
    """
    Endpoint xóa một nguyên liệu khỏi danh sách mua sắm.
    """
    await shopping_list_service.delete_shopping_list_item(
        db=db,
        user_id=current_user.user_id,
        shopping_list_id=shopping_list_id,
        ingredient_id=ingredient_id,
    )
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa nguyên liệu ID {ingredient_id} khỏi danh sách mua sắm",
        data=None,
    )


@router.delete(
    "/{shopping_list_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa cả danh sách mua sắm",
    description="Xóa toàn bộ một danh sách mua sắm cùng các mặt hàng bên trong",
)
async def delete_shopping_list(
    shopping_list_id: int = Path(
        ..., gt=0, le=INT32_MAX, description="ID danh sách mua sắm"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[None]:
    """
    Endpoint xóa toàn bộ một danh sách mua sắm cùng các mặt hàng bên trong.
    """
    await shopping_list_service.delete_shopping_list(
        db=db,
        user_id=current_user.user_id,
        shopping_list_id=shopping_list_id,
    )
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa danh sách mua sắm ID {shopping_list_id}",
        data=None,
    )
