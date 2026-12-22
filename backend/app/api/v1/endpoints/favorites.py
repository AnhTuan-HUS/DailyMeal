from typing import List
from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ResponseEnvelope
from app.schemas.favorite import FavoriteRecipeOut
from app.services import favorite_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.get(
    "",
    response_model=ResponseEnvelope[List[FavoriteRecipeOut]],
    summary="Danh sách món ăn yêu thích",
    description="Lấy danh sách các món ăn người dùng đã lưu yêu thích (có phân trang, mới nhất trước)",
)
async def list_favorites(
    page: int = Query(1, ge=1, le=INT32_MAX, description="Trang hiện tại"),
    limit: int = Query(20, ge=1, le=100, description="Số lượng mỗi trang"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[List[FavoriteRecipeOut]]:
    items, meta = await favorite_service.list_favorites(
        db=db, user_id=current_user.user_id, page=page, limit=limit
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách món ăn yêu thích thành công",
        data=items,
        meta=meta,
    )


@router.post(
    "/{recipe_id}",
    response_model=ResponseEnvelope[FavoriteRecipeOut],
    status_code=status.HTTP_201_CREATED,
    summary="Thêm món ăn yêu thích",
    description="Lưu một công thức món ăn vào danh sách yêu thích của người dùng hiện tại",
)
async def add_favorite(
    recipe_id: int = Path(..., gt=0, le=INT32_MAX, description="ID công thức món ăn"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[FavoriteRecipeOut]:
    data = await favorite_service.add_favorite(
        db=db, user_id=current_user.user_id, recipe_id=recipe_id
    )
    return ResponseEnvelope(
        success=True,
        message="Đã thêm món ăn vào danh sách yêu thích",
        data=data,
    )


@router.delete(
    "/{recipe_id}",
    response_model=ResponseEnvelope[None],
    summary="Bỏ yêu thích món ăn",
    description="Xóa một công thức món ăn khỏi danh sách yêu thích của người dùng hiện tại",
)
async def remove_favorite(
    recipe_id: int = Path(..., gt=0, le=INT32_MAX, description="ID công thức món ăn"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[None]:
    await favorite_service.remove_favorite(
        db=db, user_id=current_user.user_id, recipe_id=recipe_id
    )
    return ResponseEnvelope(
        success=True,
        message="Đã xóa món ăn khỏi danh sách yêu thích",
        data=None,
    )
