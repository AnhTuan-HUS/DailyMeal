from typing import List, Optional
from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.schemas.common import ResponseEnvelope
from app.schemas.dish_type import DishTypeCreate, DishTypeOut, DishTypeUpdate
from app.services import dish_type_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.post(
    "",
    response_model=ResponseEnvelope[DishTypeOut],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))],
    summary="Thêm loại món ăn mới",
    description="Thêm loại món ăn mới vào danh mục (ADMIN, CONTENT_EDITOR)",
)
async def create_dish_type(
    payload: DishTypeCreate,
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[DishTypeOut]:
    """
    Endpoint tạo mới một loại món ăn trong danh mục.

    Đầu vào:
        payload (DishTypeCreate): Thông tin loại món ăn mới.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[DishTypeOut]: Thông tin loại món ăn vừa được tạo.
    """
    dish_type_out = await dish_type_service.create_dish_type(db, payload)
    return ResponseEnvelope(
        success=True,
        message="Thêm loại món ăn thành công",
        data=dish_type_out,
    )


@router.get(
    "",
    response_model=ResponseEnvelope[List[DishTypeOut]],
    summary="Lấy danh mục loại món ăn",
    description="Lấy danh sách các loại món ăn (Món mặn, Món canh, Món xào, Món chay,...), hỗ trợ tìm kiếm theo tên",
)
async def list_dish_types(
    q: Optional[str] = Query(None, description="Từ khóa tìm kiếm theo tên loại món ăn"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[List[DishTypeOut]]:
    """
    Endpoint lấy danh sách loại món ăn có hỗ trợ tìm kiếm theo tên.

    Đầu vào:
        q (Optional[str]): Từ khóa tìm kiếm trên `dish_type_name`.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[List[DishTypeOut]]: Danh sách loại món ăn.
    """
    dish_types = await dish_type_service.list_dish_types(db=db, q=q)
    return ResponseEnvelope(
        success=True,
        message="Lấy danh mục loại món ăn thành công",
        data=dish_types,
    )


@router.get(
    "/{dish_type_id}",
    response_model=ResponseEnvelope[DishTypeOut],
    summary="Xem chi tiết loại món ăn",
    description="Lấy thông tin chi tiết của một loại món ăn theo ID",
)
async def get_dish_type(
    dish_type_id: int = Path(..., gt=0, le=INT32_MAX, description="ID loại món ăn"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[DishTypeOut]:
    """
    Endpoint lấy thông tin chi tiết của một loại món ăn theo `dish_type_id`.

    Đầu vào:
        dish_type_id (int): ID loại món ăn cần tra cứu.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[DishTypeOut]: Thông tin chi tiết loại món ăn.
    """
    dish_type_out = await dish_type_service.get_dish_type(db, dish_type_id)
    return ResponseEnvelope(
        success=True,
        message="Lấy thông tin loại món ăn thành công",
        data=dish_type_out,
    )


@router.put(
    "/{dish_type_id}",
    response_model=ResponseEnvelope[DishTypeOut],
    dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))],
    summary="Cập nhật loại món ăn",
    description="Chỉnh sửa tên loại món ăn (ADMIN, CONTENT_EDITOR)",
)
async def update_dish_type(
    payload: DishTypeUpdate,
    dish_type_id: int = Path(..., gt=0, le=INT32_MAX, description="ID loại món ăn"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[DishTypeOut]:
    """
    Endpoint cập nhật thông tin loại món ăn theo `dish_type_id`.

    Đầu vào:
        dish_type_id (int): ID loại món ăn cần chỉnh sửa.
        payload (DishTypeUpdate): Dữ liệu cần cập nhật.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[DishTypeOut]: Thông tin loại món ăn sau khi cập nhật.
    """
    dish_type_out = await dish_type_service.update_dish_type(db, dish_type_id, payload)
    return ResponseEnvelope(
        success=True,
        message="Cập nhật loại món ăn thành công",
        data=dish_type_out,
    )


@router.delete(
    "/{dish_type_id}",
    response_model=ResponseEnvelope[None],
    dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))],
    summary="Xóa loại món ăn",
    description="Xóa loại món ăn khỏi danh mục nếu không bị ràng buộc bởi công thức món ăn (ADMIN, CONTENT_EDITOR)",
)
async def delete_dish_type(
    dish_type_id: int = Path(..., gt=0, le=INT32_MAX, description="ID loại món ăn"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[None]:
    """
    Endpoint xóa một loại món ăn khỏi danh mục nếu không bị ràng buộc bởi công thức.

    Đầu vào:
        dish_type_id (int): ID loại món ăn cần xóa.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[None]: Thông báo xóa thành công.
    """
    await dish_type_service.delete_dish_type(db, dish_type_id)
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa loại món ăn ID {dish_type_id}",
        data=None,
    )
