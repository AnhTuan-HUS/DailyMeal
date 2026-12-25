from typing import List, Optional
from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.schemas.common import ResponseEnvelope
from app.schemas.recipe import RecipeCreate, RecipeOut, RecipeUpdate
from app.services import recipe_cache_service, recipe_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.post(
    "",
    response_model=ResponseEnvelope[RecipeOut],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))],
    summary="Thêm công thức món ăn mới",
    description="Tạo công thức món ăn kèm danh sách nguyên liệu và các bước làm (ADMIN, CONTENT_EDITOR)",
)
async def create_recipe(
    payload: RecipeCreate,
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[RecipeOut]:
    """
    Endpoint tạo mới một công thức món ăn kèm định lượng nguyên liệu và các bước chế biến.

    Đầu vào:
        payload (RecipeCreate): Thông tin công thức, danh sách nguyên liệu và bước làm.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[RecipeOut]: Thông tin công thức món ăn vừa được tạo.
    """
    recipe_out = await recipe_service.create_recipe(db, payload)
    return ResponseEnvelope(
        success=True,
        message="Thêm công thức món ăn thành công",
        data=recipe_out,
    )


@router.get(
    "",
    response_model=ResponseEnvelope[List[RecipeOut]],
    summary="Xem danh sách công thức món ăn",
    description="Tra cứu, tìm kiếm và lọc danh sách món ăn theo loại món, phương pháp chế biến, thời gian nấu",
)
async def list_recipes(
    q: Optional[str] = Query(None, description="Tìm kiếm theo tên món ăn"),
    dish_type_id: Optional[int] = Query(
        None, gt=0, le=INT32_MAX, description="Lọc theo ID loại món ăn"
    ),
    cooking_method_id: Optional[int] = Query(
        None, gt=0, le=INT32_MAX, description="Lọc theo ID phương pháp chế biến"
    ),
    max_cook_time: Optional[int] = Query(
        None, ge=0, le=INT32_MAX, description="Thời gian nấu tối đa (phút)"
    ),
    page: int = Query(1, ge=1, le=INT32_MAX, description="Trang hiện tại"),
    limit: int = Query(20, ge=1, le=100, description="Số lượng mỗi trang"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[List[RecipeOut]]:
    """
    Endpoint lấy danh sách công thức món ăn có tìm kiếm, lọc và phân trang.

    Đầu vào:
        q (Optional[str]): Từ khóa tìm kiếm trên `recipe_name`.
        dish_type_id (Optional[int]): Lọc theo loại món ăn.
        cooking_method_id (Optional[int]): Lọc theo phương pháp chế biến.
        max_cook_time (Optional[int]): Giới hạn thời gian nấu tối đa (phút).
        page (int): Số thứ tự trang hiện tại (bắt đầu từ 1).
        limit (int): Số bản ghi tối đa trên một trang.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[List[RecipeOut]]: Danh sách công thức và thông tin phân trang.
    """
    items, meta = await recipe_service.list_recipes(
        db=db,
        q=q,
        dish_type_id=dish_type_id,
        cooking_method_id=cooking_method_id,
        max_cook_time=max_cook_time,
        page=page,
        limit=limit,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách món ăn thành công",
        data=items,
        meta=meta,
    )


@router.post(
    "/cache/refresh",
    response_model=ResponseEnvelope[dict],
    dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))],
    summary="Làm mới chỉ mục công thức trên Redis",
    description="Dựng lại và ghi đè cache gợi ý món ăn trên Redis từ CSDL (ADMIN, CONTENT_EDITOR)",
)
async def refresh_recipe_cache(
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[dict]:
    count = await recipe_cache_service.warm_recipe_index_cache(db)
    return ResponseEnvelope(
        success=True,
        message="Đã làm mới chỉ mục công thức trên Redis",
        data={
            "cache_key": recipe_cache_service.RECIPE_REC_INDEX_KEY,
            "cached_recipes_count": count,
        },
    )


@router.get(
    "/{recipe_id}",
    response_model=ResponseEnvelope[RecipeOut],
    summary="Xem chi tiết công thức món ăn",
    description="Lấy thông tin chi tiết công thức, định lượng nguyên liệu và các bước chế biến",
)
async def get_recipe(
    recipe_id: int = Path(..., gt=0, le=INT32_MAX, description="ID công thức món ăn"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[RecipeOut]:
    """
    Endpoint lấy thông tin chi tiết của một công thức món ăn theo `recipe_id`.

    Đầu vào:
        recipe_id (int): ID công thức món ăn cần xem.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[RecipeOut]: Chi tiết công thức món ăn.
    """
    recipe_out = await recipe_service.get_recipe(db, recipe_id)
    return ResponseEnvelope(
        success=True,
        message="Lấy thông tin công thức món ăn thành công",
        data=recipe_out,
    )


@router.put(
    "/{recipe_id}",
    response_model=ResponseEnvelope[RecipeOut],
    dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))],
    summary="Cập nhật công thức món ăn",
    description="Cập nhật thông tin công thức, định lượng nguyên liệu và các bước (ADMIN, CONTENT_EDITOR)",
)
async def update_recipe(
    payload: RecipeUpdate,
    recipe_id: int = Path(..., gt=0, le=INT32_MAX, description="ID công thức món ăn"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[RecipeOut]:
    """
    Endpoint cập nhật thông tin công thức món ăn và đồng bộ nguyên liệu / bước làm.

    Đầu vào:
        recipe_id (int): ID công thức cần chỉnh sửa.
        payload (RecipeUpdate): Các trường dữ liệu cần cập nhật.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[RecipeOut]: Thông tin công thức món ăn sau khi cập nhật.
    """
    recipe_out = await recipe_service.update_recipe(db, recipe_id, payload)
    return ResponseEnvelope(
        success=True,
        message="Cập nhật công thức món ăn thành công",
        data=recipe_out,
    )


@router.delete(
    "/{recipe_id}",
    response_model=ResponseEnvelope[None],
    dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))],
    summary="Xóa công thức món ăn",
    description="Gỡ bỏ công thức món ăn khỏi hệ thống (ADMIN, CONTENT_EDITOR)",
)
async def delete_recipe(
    recipe_id: int = Path(..., gt=0, le=INT32_MAX, description="ID công thức món ăn"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[None]:
    """
    Endpoint xóa một công thức món ăn khỏi hệ thống theo `recipe_id`.

    Đầu vào:
        recipe_id (int): ID công thức cần xóa.
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
    Đầu ra:
        ResponseEnvelope[None]: Thông báo xóa thành công.
    """
    await recipe_service.delete_recipe(db, recipe_id)
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa công thức món ăn ID {recipe_id}",
        data=None,
    )
