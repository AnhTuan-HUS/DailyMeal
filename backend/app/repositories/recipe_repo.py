from typing import List, Optional, Tuple
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    CookingMethod,
    DishType,
    Ingredient,
    Recipe,
    RecipeIngredient,
    RecipeStep,
)


async def get_by_id(db: AsyncSession, recipe_id: int) -> Optional[Recipe]:
    """
    Truy vấn một công thức món ăn cơ bản theo khóa chính `recipe_id`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        recipe_id (int): Khóa chính của công thức món ăn.
    Đầu ra:
        Optional[Recipe]: Đối tượng Recipe hoặc None nếu không tồn tại.
    """
    stmt = select(Recipe).where(Recipe.recipe_id == recipe_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_by_id_full(db: AsyncSession, recipe_id: int) -> Optional[Recipe]:
    """
    Truy vấn chi tiết một công thức món ăn theo ID kèm nạp trước (eager load)
    các quan hệ: `dish_type`, `cooking_method`, `recipe_ingredients.ingredient` và `steps`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        recipe_id (int): Khóa chính của công thức cần tải.
    Đầu ra:
        Optional[Recipe]: Đối tượng Recipe đầy đủ quan hệ hoặc None nếu không tìm thấy.
    """
    stmt = (
        select(Recipe)
        .options(
            selectinload(Recipe.dish_type),
            selectinload(Recipe.cooking_method),
            selectinload(Recipe.recipe_ingredients).selectinload(
                RecipeIngredient.ingredient
            ),
            selectinload(Recipe.steps),
        )
        .where(Recipe.recipe_id == recipe_id)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def dish_type_exists(db: AsyncSession, dish_type_id: int) -> bool:
    """
    Kiểm tra `dish_type_id` có tồn tại trong bảng `dish_type` hay không.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        dish_type_id (int): ID loại món ăn cần kiểm tra.
    Đầu ra:
        bool: True nếu tồn tại, ngược lại False.
    """
    stmt = select(DishType.dish_type_id).where(DishType.dish_type_id == dish_type_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


async def cooking_method_exists(db: AsyncSession, cooking_method_id: int) -> bool:
    """
    Kiểm tra `cooking_method_id` có tồn tại trong bảng `cooking_method` hay không.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        cooking_method_id (int): ID phương pháp chế biến cần kiểm tra.
    Đầu ra:
        bool: True nếu tồn tại, ngược lại False.
    """
    stmt = select(CookingMethod.cooking_method_id).where(
        CookingMethod.cooking_method_id == cooking_method_id
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


async def get_existing_ingredient_ids(
    db: AsyncSession, ingredient_ids: List[int]
) -> set[int]:
    """
    Lấy tập hợp các `ingredient_id` thực sự tồn tại trong bảng `ingredient`
    từ danh sách ID đầu vào.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        ingredient_ids (List[int]): Danh sách mã nguyên liệu cần đối chiếu.
    Đầu ra:
        set[int]: Tập hợp các `ingredient_id` hợp lệ có trong CSDL.
    """
    if not ingredient_ids:
        return set()

    stmt = select(Ingredient.ingredient_id).where(
        Ingredient.ingredient_id.in_(ingredient_ids)
    )
    result = await db.execute(stmt)
    return set(result.scalars().all())


async def list_paginated(
    db: AsyncSession,
    q: Optional[str] = None,
    dish_type_id: Optional[int] = None,
    cooking_method_id: Optional[int] = None,
    max_cook_time: Optional[int] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[Recipe], int]:
    """
    Truy vấn danh sách công thức món ăn có hỗ trợ tìm kiếm theo tên, lọc theo
    loại món, phương pháp chế biến, thời gian nấu tối đa và phân trang.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        q (Optional[str]): Từ khóa tìm kiếm theo `recipe_name`.
        dish_type_id (Optional[int]): Lọc theo loại món ăn.
        cooking_method_id (Optional[int]): Lọc theo phương pháp chế biến.
        max_cook_time (Optional[int]): Thời gian nấu tối đa (phút).
        page (int): Trang hiện tại (bắt đầu từ 1).
        limit (int): Số bản ghi tối đa trên mỗi trang.
    Đầu ra:
        Tuple[List[Recipe], int]: Danh sách đối tượng Recipe và tổng số bản ghi khớp điều kiện.
    """
    filters = []
    if q and q.strip():
        escaped = (
            q.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        keyword = f"%{escaped}%"
        filters.append(Recipe.recipe_name.ilike(keyword, escape="\\"))
    if dish_type_id is not None:
        filters.append(Recipe.dish_type_id == dish_type_id)
    if cooking_method_id is not None:
        filters.append(Recipe.cooking_method_id == cooking_method_id)
    if max_cook_time is not None:
        filters.append(Recipe.cooking_time <= max_cook_time)

    count_stmt = select(func.count(Recipe.recipe_id))
    if filters:
        count_stmt = count_stmt.where(*filters)
    total_items: int = (await db.execute(count_stmt)).scalar_one()

    stmt = (
        select(Recipe)
        .options(
            selectinload(Recipe.dish_type),
            selectinload(Recipe.cooking_method),
            selectinload(Recipe.recipe_ingredients).selectinload(
                RecipeIngredient.ingredient
            ),
            selectinload(Recipe.steps),
        )
        .order_by(Recipe.recipe_id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    if filters:
        stmt = stmt.where(*filters)

    result = await db.execute(stmt)
    recipes = list(result.scalars().all())
    return recipes, total_items


async def create_recipe(
    db: AsyncSession,
    recipe: Recipe,
    recipe_ingredients: List[RecipeIngredient],
    recipe_steps: List[RecipeStep],
) -> Recipe:
    """
    Thêm mới thực thể `Recipe` cùng các bản ghi `RecipeIngredient` và `RecipeStep`
    vào phiên làm việc hiện tại (chưa commit để tầng Service quản lý transaction).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        recipe (Recipe): Đối tượng ORM công thức mới.
        recipe_ingredients (List[RecipeIngredient]): Danh sách nguyên liệu định lượng.
        recipe_steps (List[RecipeStep]): Danh sách các bước chế biến.
    Đầu ra:
        Recipe: Đối tượng công thức đã được cấp `recipe_id` sau `flush()`.
    """
    db.add(recipe)
    await db.flush()

    for ing_item in recipe_ingredients:
        ing_item.recipe_id = recipe.recipe_id
        db.add(ing_item)

    for step_item in recipe_steps:
        step_item.recipe_id = recipe.recipe_id
        db.add(step_item)

    return recipe


async def replace_ingredients(
    db: AsyncSession,
    recipe_id: int,
    recipe_ingredients: List[RecipeIngredient],
) -> None:
    """
    Xóa toàn bộ định lượng nguyên liệu cũ của công thức và thêm danh sách mới
    trong cùng transaction hiện tại.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        recipe_id (int): ID công thức cần đồng bộ nguyên liệu.
        recipe_ingredients (List[RecipeIngredient]): Danh sách nguyên liệu mới.
    Đầu ra:
        None
    """
    await db.execute(
        delete(RecipeIngredient)
        .where(RecipeIngredient.recipe_id == recipe_id)
        .execution_options(synchronize_session="fetch")
    )
    await db.flush()

    for item in recipe_ingredients:
        item.recipe_id = recipe_id
        db.add(item)


async def replace_steps(
    db: AsyncSession,
    recipe_id: int,
    recipe_steps: List[RecipeStep],
) -> None:
    """
    Xóa toàn bộ các bước chế biến cũ của công thức và thêm danh sách bước mới
    trong cùng transaction hiện tại (flush sau delete để tránh xung đột `uq_recipe_step`).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        recipe_id (int): ID công thức cần đồng bộ các bước nấu.
        recipe_steps (List[RecipeStep]): Danh sách các bước chế biến mới.
    Đầu ra:
        None
    """
    await db.execute(
        delete(RecipeStep)
        .where(RecipeStep.recipe_id == recipe_id)
        .execution_options(synchronize_session="fetch")
    )
    await db.flush()

    for step in recipe_steps:
        step.recipe_id = recipe_id
        db.add(step)


async def delete_recipe(db: AsyncSession, recipe: Recipe) -> None:
    """
    Đánh dấu xóa một thực thể `Recipe` trong phiên CSDL hiện tại
    (các bảng con `recipe_ingredient` và `recipe_step` được xóa theo `ON DELETE CASCADE`).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        recipe (Recipe): Đối tượng ORM công thức cần xóa.
    Đầu ra:
        None
    """
    await db.delete(recipe)
