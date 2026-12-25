import math
from typing import List, Tuple
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import favorite_repo, recipe_repo
from app.schemas.common import PaginationMeta
from app.schemas.favorite import FavoriteRecipeOut
from app.services.recipe_service import map_recipe_to_out


async def list_favorites(
    db: AsyncSession,
    user_id: int,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[FavoriteRecipeOut], PaginationMeta]:
    """Lấy danh sách món ăn yêu thích của người dùng có phân trang."""
    rows, total = await favorite_repo.list_favorites(
        db, user_id=user_id, page=page, limit=limit
    )
    items = [
        FavoriteRecipeOut(
            recipe_id=fav.recipe_id,
            created_at=fav.created_at,
            recipe=map_recipe_to_out(fav.recipe),
        )
        for fav in rows
        if fav.recipe is not None
    ]
    total_pages = math.ceil(total / limit) if total > 0 else 0
    meta = PaginationMeta(
        page=page,
        limit=limit,
        total_items=total,
        total_pages=total_pages,
    )
    return items, meta


async def add_favorite(
    db: AsyncSession, user_id: int, recipe_id: int
) -> FavoriteRecipeOut:
    """Thêm một công thức vào danh sách yêu thích của người dùng."""
    recipe = await recipe_repo.get_by_id_full(db, recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức với recipe_id={recipe_id}",
        )

    existing = await favorite_repo.get_favorite(db, user_id=user_id, recipe_id=recipe_id)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Món ăn đã có trong danh sách yêu thích",
        )

    fav = await favorite_repo.add_favorite(db, user_id=user_id, recipe_id=recipe_id)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Món ăn đã có trong danh sách yêu thích",
        )

    await db.refresh(fav)
    return FavoriteRecipeOut(
        recipe_id=fav.recipe_id,
        created_at=fav.created_at,
        recipe=map_recipe_to_out(recipe),
    )


async def remove_favorite(
    db: AsyncSession, user_id: int, recipe_id: int
) -> None:
    """Xóa một công thức khỏi danh sách yêu thích của người dùng."""
    fav = await favorite_repo.get_favorite(db, user_id=user_id, recipe_id=recipe_id)
    if fav is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Món ăn không nằm trong danh sách yêu thích",
        )

    await favorite_repo.remove_favorite(db, fav)
    await db.commit()
