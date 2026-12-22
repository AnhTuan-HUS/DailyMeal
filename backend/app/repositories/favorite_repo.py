from typing import List, Optional, Tuple
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import FavoriteRecipe, Recipe, RecipeIngredient


async def get_favorite(
    db: AsyncSession, user_id: int, recipe_id: int
) -> Optional[FavoriteRecipe]:
    """Lấy bản ghi `favorite_recipe` theo khóa chính ghép `(user_id, recipe_id)`."""
    stmt = select(FavoriteRecipe).where(
        FavoriteRecipe.user_id == user_id,
        FavoriteRecipe.recipe_id == recipe_id,
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def list_favorites(
    db: AsyncSession,
    user_id: int,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[FavoriteRecipe], int]:
    """Lấy danh sách món yêu thích của người dùng kèm phân trang và nạp sẵn quan hệ công thức."""
    count_stmt = (
        select(func.count())
        .select_from(FavoriteRecipe)
        .where(FavoriteRecipe.user_id == user_id)
    )
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    offset = (page - 1) * limit
    stmt = (
        select(FavoriteRecipe)
        .options(
            selectinload(FavoriteRecipe.recipe).selectinload(Recipe.dish_type),
            selectinload(FavoriteRecipe.recipe).selectinload(Recipe.cooking_method),
            selectinload(FavoriteRecipe.recipe)
            .selectinload(Recipe.recipe_ingredients)
            .selectinload(RecipeIngredient.ingredient),
            selectinload(FavoriteRecipe.recipe).selectinload(Recipe.steps),
        )
        .where(FavoriteRecipe.user_id == user_id)
        .order_by(FavoriteRecipe.created_at.desc(), FavoriteRecipe.recipe_id.desc())
        .offset(offset)
        .limit(limit)
    )
    result = await db.execute(stmt)
    return list(result.scalars().unique().all()), total


async def add_favorite(
    db: AsyncSession, user_id: int, recipe_id: int
) -> FavoriteRecipe:
    """Thêm bản ghi yêu thích mới vào session."""
    fav = FavoriteRecipe(user_id=user_id, recipe_id=recipe_id)
    db.add(fav)
    return fav


async def remove_favorite(db: AsyncSession, fav: FavoriteRecipe) -> None:
    """Xóa bản ghi yêu thích khỏi session."""
    await db.delete(fav)
