import math
from typing import List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Recipe, RecipeIngredient, RecipeStep
from app.repositories import recipe_repo
from app.services.recipe_cache_service import invalidate_recipe_index
from app.schemas.common import PaginationMeta
from app.schemas.recipe import (
    CookingMethodOut,
    DishTypeOut,
    RecipeCreate,
    RecipeIngredientIn,
    RecipeIngredientOut,
    RecipeOut,
    RecipeStepIn,
    RecipeStepOut,
    RecipeUpdate,
)


def map_recipe_to_out(recipe: Recipe) -> RecipeOut:
    """
    Chuyển đổi thực thể ORM `Recipe` (đã nạp sẵn các quan hệ `dish_type`,
    `cooking_method`, `recipe_ingredients.ingredient`, `steps`) sang `RecipeOut`.

    Đầu vào:
        recipe (Recipe): Đối tượng ORM Recipe đã eager-load đầy đủ quan hệ.
    Đầu ra:
        RecipeOut: Schema chuẩn hóa trả về cho client.
    """
    ingredients_out: List[RecipeIngredientOut] = []
    for item in recipe.recipe_ingredients:
        if item.ingredient is not None:
            ingredients_out.append(
                RecipeIngredientOut(
                    ingredient_id=item.ingredient_id,
                    ingredient_name=item.ingredient.ingredient_name,
                    quantity=float(item.quantity),
                    unit=item.unit,
                )
            )

    sorted_steps = sorted(recipe.steps, key=lambda s: s.step_number)
    steps_out: List[RecipeStepOut] = [
        RecipeStepOut(
            step_id=step.step_id,
            step_number=step.step_number,
            instruction_text=step.instruction_text,
            image_url=step.image_url,
        )
        for step in sorted_steps
    ]

    dish_type_out = (
        DishTypeOut.model_validate(recipe.dish_type)
        if recipe.dish_type is not None
        else None
    )
    cooking_method_out = (
        CookingMethodOut.model_validate(recipe.cooking_method)
        if recipe.cooking_method is not None
        else None
    )

    return RecipeOut(
        recipe_id=recipe.recipe_id,
        recipe_name=recipe.recipe_name,
        description=recipe.description,
        instructions=recipe.instructions,
        cooking_time=recipe.cooking_time,
        servings=recipe.servings,
        image_url=recipe.image_url,
        source_url=recipe.source_url,
        dish_type_id=recipe.dish_type_id,
        cooking_method_id=recipe.cooking_method_id,
        dish_type=dish_type_out,
        cooking_method=cooking_method_out,
        ingredients=ingredients_out,
        steps=steps_out,
    )


async def validate_foreign_keys(
    db: AsyncSession,
    dish_type_id: Optional[int] = None,
    cooking_method_id: Optional[int] = None,
) -> None:
    """
    Kiểm tra sự tồn tại của khóa ngoại `dish_type_id` và `cooking_method_id`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        dish_type_id (Optional[int]): ID loại món ăn cần kiểm tra (nếu có).
        cooking_method_id (Optional[int]): ID phương pháp chế biến cần kiểm tra (nếu có).
    Đầu ra:
        None (Ném HTTPException 400 nếu ID không tồn tại).
    """
    if dish_type_id is not None:
        if not await recipe_repo.dish_type_exists(db, dish_type_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Loại món ăn với dish_type_id={dish_type_id} không tồn tại",
            )

    if cooking_method_id is not None:
        if not await recipe_repo.cooking_method_exists(db, cooking_method_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Phương pháp chế biến với cooking_method_id={cooking_method_id} không tồn tại",
            )


async def validate_ingredients(
    db: AsyncSession, ingredients: List[RecipeIngredientIn]
) -> None:
    """
    Kiểm tra danh sách nguyên liệu trong công thức có bị trùng `ingredient_id`
    hoặc chứa nguyên liệu không tồn tại trong hệ thống hay không.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        ingredients (List[RecipeIngredientIn]): Danh sách nguyên liệu định lượng.
    Đầu ra:
        None (Ném HTTPException 400 nếu dữ liệu không hợp lệ).
    """
    if not ingredients:
        return

    ingredient_ids = [item.ingredient_id for item in ingredients]
    if len(ingredient_ids) != len(set(ingredient_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Danh sách nguyên liệu có chứa ingredient_id bị trùng lặp",
        )

    existing_ids = await recipe_repo.get_existing_ingredient_ids(db, ingredient_ids)
    missing_ids = sorted(set(ingredient_ids) - existing_ids)
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Các ingredient_id không tồn tại trong hệ thống: {missing_ids}",
        )


def validate_steps(steps: List[RecipeStepIn]) -> None:
    """
    Kiểm tra danh sách các bước chế biến không bị trùng lặp thứ tự `step_number`.

    Đầu vào:
        steps (List[RecipeStepIn]): Danh sách các bước nấu ăn.
    Đầu ra:
        None (Ném HTTPException 400 nếu phát hiện trùng `step_number`).
    """
    if not steps:
        return

    step_numbers = [step.step_number for step in steps]
    if len(step_numbers) != len(set(step_numbers)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Danh sách các bước chế biến có step_number bị trùng lặp",
        )


async def create_recipe(db: AsyncSession, payload: RecipeCreate) -> RecipeOut:
    """
    Tạo mới một công thức món ăn kèm định lượng nguyên liệu và các bước chế biến.

    Luồng xử lý:
        1. Kiểm tra khóa ngoại `dish_type_id`, `cooking_method_id`.
        2. Kiểm tra danh sách `ingredients` và `steps` không trùng lặp / thiếu khóa ngoại.
        3. Khởi tạo bản ghi qua repository và commit transaction (bắt IntegrityError nếu lỗi).
        4. Nạp lại công thức đầy đủ quan hệ và ánh xạ sang `RecipeOut`.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        payload (RecipeCreate): Dữ liệu tạo mới công thức.
    Đầu ra:
        RecipeOut: Thông tin công thức món ăn vừa được tạo.
    """
    await validate_foreign_keys(
        db,
        dish_type_id=payload.dish_type_id,
        cooking_method_id=payload.cooking_method_id,
    )
    await validate_ingredients(db, payload.ingredients)
    validate_steps(payload.steps)

    new_recipe = Recipe(
        recipe_name=payload.recipe_name,
        description=payload.description,
        instructions=payload.instructions,
        cooking_time=payload.cooking_time,
        servings=payload.servings,
        image_url=payload.image_url,
        source_url=payload.source_url,
        dish_type_id=payload.dish_type_id,
        cooking_method_id=payload.cooking_method_id,
    )
    ingredient_models = [
        RecipeIngredient(
            ingredient_id=item.ingredient_id,
            quantity=item.quantity,
            unit=item.unit,
        )
        for item in payload.ingredients
    ]
    step_models = [
        RecipeStep(
            step_number=step.step_number,
            instruction_text=step.instruction_text,
            image_url=step.image_url,
        )
        for step in payload.steps
    ]

    try:
        await recipe_repo.create_recipe(
            db, new_recipe, ingredient_models, step_models
        )
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể tạo công thức món ăn do vi phạm ràng buộc dữ liệu",
        )

    await invalidate_recipe_index()
    loaded_recipe = await recipe_repo.get_by_id_full(db, new_recipe.recipe_id)
    return map_recipe_to_out(loaded_recipe)


async def list_recipes(
    db: AsyncSession,
    q: Optional[str] = None,
    dish_type_id: Optional[int] = None,
    cooking_method_id: Optional[int] = None,
    max_cook_time: Optional[int] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[RecipeOut], PaginationMeta]:
    """
    Lấy danh sách công thức món ăn có tìm kiếm, lọc theo tiêu chí và phân trang.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        q (Optional[str]): Từ khóa tìm theo tên món ăn.
        dish_type_id (Optional[int]): Lọc theo loại món ăn.
        cooking_method_id (Optional[int]): Lọc theo phương pháp chế biến.
        max_cook_time (Optional[int]): Thời gian nấu tối đa (phút).
        page (int): Số thứ tự trang hiện tại.
        limit (int): Số lượng bản ghi trên mỗi trang.
    Đầu ra:
        Tuple[List[RecipeOut], PaginationMeta]: Danh sách công thức và thông tin phân trang.
    """
    recipes, total_items = await recipe_repo.list_paginated(
        db=db,
        q=q,
        dish_type_id=dish_type_id,
        cooking_method_id=cooking_method_id,
        max_cook_time=max_cook_time,
        page=page,
        limit=limit,
    )
    total_pages = math.ceil(total_items / limit) if total_items > 0 else 0

    items_out = [map_recipe_to_out(rec) for rec in recipes]
    meta = PaginationMeta(
        page=page,
        limit=limit,
        total_items=total_items,
        total_pages=total_pages,
    )
    return items_out, meta


async def get_recipe(db: AsyncSession, recipe_id: int) -> RecipeOut:
    """
    Lấy thông tin chi tiết của một công thức món ăn theo ID.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        recipe_id (int): ID công thức cần xem.
    Đầu ra:
        RecipeOut: Chi tiết công thức kèm nguyên liệu và các bước nấu (ném 404 nếu không thấy).
    """
    recipe = await recipe_repo.get_by_id_full(db, recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức món ăn với ID {recipe_id}",
        )
    return map_recipe_to_out(recipe)


async def update_recipe(
    db: AsyncSession,
    recipe_id: int,
    payload: RecipeUpdate,
) -> RecipeOut:
    """
    Cập nhật thông tin công thức món ăn và đồng bộ lại nguyên liệu / các bước nếu có truyền lên.

    Luồng xử lý:
        1. Tìm công thức theo ID (ném 404 nếu không tồn tại).
        2. Kiểm tra khóa ngoại mới (`dish_type_id`, `cooking_method_id`) nếu có thay đổi.
        3. Cập nhật các trường thuộc tính đơn có trong payload.
        4. Nếu truyền `ingredients` hoặc `steps`, kiểm tra hợp lệ và thay thế danh sách cũ.
        5. Commit transaction và nạp lại dữ liệu mới nhất.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        recipe_id (int): ID công thức cần cập nhật.
        payload (RecipeUpdate): Các trường dữ liệu cần chỉnh sửa.
    Đầu ra:
        RecipeOut: Thông tin công thức món ăn sau khi cập nhật.
    """
    recipe = await recipe_repo.get_by_id_full(db, recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức món ăn với ID {recipe_id}",
        )

    await validate_foreign_keys(
        db,
        dish_type_id=payload.dish_type_id,
        cooking_method_id=payload.cooking_method_id,
    )

    if payload.ingredients is not None:
        await validate_ingredients(db, payload.ingredients)
    if payload.steps is not None:
        validate_steps(payload.steps)

    update_fields = payload.model_dump(
        exclude_unset=True, exclude={"ingredients", "steps"}
    )
    non_nullable_fields = {
        "recipe_name",
        "instructions",
        "cooking_time",
        "servings",
        "dish_type_id",
        "cooking_method_id",
    }
    for field_name, value in update_fields.items():
        if field_name in non_nullable_fields and value is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Trường '{field_name}' không được phép nhận giá trị null",
            )
        setattr(recipe, field_name, value)

    if payload.ingredients is not None:
        ingredient_models = [
            RecipeIngredient(
                recipe_id=recipe_id,
                ingredient_id=item.ingredient_id,
                quantity=item.quantity,
                unit=item.unit,
            )
            for item in payload.ingredients
        ]
        await recipe_repo.replace_ingredients(db, recipe_id, ingredient_models)

    if payload.steps is not None:
        step_models = [
            RecipeStep(
                recipe_id=recipe_id,
                step_number=step.step_number,
                instruction_text=step.instruction_text,
                image_url=step.image_url,
            )
            for step in payload.steps
        ]
        await recipe_repo.replace_steps(db, recipe_id, step_models)

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể cập nhật công thức món ăn do vi phạm ràng buộc dữ liệu",
        )

    await invalidate_recipe_index()
    db.expire(recipe)
    updated_recipe = await recipe_repo.get_by_id_full(db, recipe_id)
    return map_recipe_to_out(updated_recipe)


async def delete_recipe(db: AsyncSession, recipe_id: int) -> None:
    """
    Xóa một công thức món ăn khỏi hệ thống theo `recipe_id`.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        recipe_id (int): ID công thức cần xóa.
    Đầu ra:
        None (Ném 404 nếu không tìm thấy, 409 nếu vướng ràng buộc khóa ngoại).
    """
    recipe = await recipe_repo.get_by_id(db, recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy công thức món ăn với ID {recipe_id}",
        )

    try:
        await recipe_repo.delete_recipe(db, recipe)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa công thức món ăn do đang có ràng buộc dữ liệu liên quan",
        )
    await invalidate_recipe_index()
