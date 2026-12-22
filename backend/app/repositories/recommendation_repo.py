from datetime import datetime, timedelta
from typing import Dict, Iterable, List, Optional, Set, Tuple
from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    AvailableIngredient,
    EatingProfile,
    Ingredient,
    IngredientNutrient,
    MealHistory,
    MealHistoryRecipe,
    Recipe,
    RecipeIngredient,
    ShoppingList,
    ShoppingListItem,
)


async def get_eating_profiles(
    db: AsyncSession,
    user_id: int,
    profile_ids: Optional[List[int]] = None,
) -> List[EatingProfile]:
    """
    Lấy danh sách `eating_profile` (kèm `restrictions`) của người dùng.
    Nếu `profile_ids` được truyền vào, chỉ lấy các hồ sơ thuộc `user_id` đó;
    ngược lại lấy toàn bộ hồ sơ của user.
    """
    stmt = (
        select(EatingProfile)
        .options(selectinload(EatingProfile.restrictions))
        .where(EatingProfile.user_id == user_id)
        .order_by(EatingProfile.profile_id.asc())
    )
    if profile_ids:
        stmt = stmt.where(EatingProfile.profile_id.in_(profile_ids))

    result = await db.execute(stmt)
    return list(result.scalars().unique().all())


async def get_available_ingredient_map(
    db: AsyncSession, user_id: int
) -> Dict[int, AvailableIngredient]:
    """
    Lấy map `{ingredient_id: AvailableIngredient}` các nguyên liệu đang có sẵn
    (quantity > 0) trong nhà của người dùng.
    """
    stmt = select(AvailableIngredient).where(
        AvailableIngredient.user_id == user_id,
        AvailableIngredient.quantity > 0,
    )
    result = await db.execute(stmt)
    rows = result.scalars().all()
    return {row.ingredient_id: row for row in rows}


async def get_candidate_recipes(
    db: AsyncSession,
    excluded_ingredient_ids: Optional[Set[int]] = None,
    dish_type_id: Optional[int] = None,
    max_cook_time: Optional[int] = None,
    exclude_recipe_ids: Optional[List[int]] = None,
) -> List[Recipe]:
    """
    Truy vấn các công thức món ăn ứng viên kèm quan hệ `dish_type`, `cooking_method`,
    `recipe_ingredients.ingredient` và `steps`.
    """
    stmt = select(Recipe).options(
        selectinload(Recipe.dish_type),
        selectinload(Recipe.cooking_method),
        selectinload(Recipe.recipe_ingredients)
        .selectinload(RecipeIngredient.ingredient)
        .selectinload(Ingredient.nutrients)
        .selectinload(IngredientNutrient.nutrient),
        selectinload(Recipe.recipe_ingredients)
        .selectinload(RecipeIngredient.ingredient)
        .selectinload(Ingredient.unit_conversions),
        selectinload(Recipe.steps),
    )

    if dish_type_id is not None:
        stmt = stmt.where(Recipe.dish_type_id == dish_type_id)

    if max_cook_time is not None:
        stmt = stmt.where(Recipe.cooking_time <= max_cook_time)

    if exclude_recipe_ids:
        stmt = stmt.where(~Recipe.recipe_id.in_(exclude_recipe_ids))

    if excluded_ingredient_ids:
        bad_recipe_exists = exists().where(
            RecipeIngredient.recipe_id == Recipe.recipe_id,
            RecipeIngredient.ingredient_id.in_(excluded_ingredient_ids),
        )
        stmt = stmt.where(~bad_recipe_exists)

    result = await db.execute(stmt)
    return list(result.scalars().unique().all())


async def get_recipes_by_ids(
    db: AsyncSession, recipe_ids: Iterable[int]
) -> Dict[int, Recipe]:
    """
    Lấy chi tiết nhiều công thức theo danh sách ID, trả về dict `{recipe_id: Recipe}`.
    """
    ids = list(set(recipe_ids))
    if not ids:
        return {}

    stmt = (
        select(Recipe)
        .options(
            selectinload(Recipe.dish_type),
            selectinload(Recipe.cooking_method),
            selectinload(Recipe.recipe_ingredients)
            .selectinload(RecipeIngredient.ingredient)
            .selectinload(Ingredient.nutrients)
            .selectinload(IngredientNutrient.nutrient),
            selectinload(Recipe.recipe_ingredients)
            .selectinload(RecipeIngredient.ingredient)
            .selectinload(Ingredient.unit_conversions),
            selectinload(Recipe.steps),
        )
        .where(Recipe.recipe_id.in_(ids))
    )
    result = await db.execute(stmt)
    recipes = result.scalars().unique().all()
    return {r.recipe_id: r for r in recipes}


async def upsert_shopping_list_items(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: Optional[int],
    items: List[Tuple[int, float, str]],
    default_list_name: Optional[str] = None,
    commit: bool = True,
) -> Tuple[int, int]:
    """
    Thêm hoặc cộng dồn các nguyên liệu còn thiếu `(ingredient_id, quantity, unit)`
    vào `shopping_list_item`. Nếu `shopping_list_id` là None, tạo mới `shopping_list`.
    Trả về `(shopping_list_id, added_or_updated_count)`.
    """
    target_list: Optional[ShoppingList] = None
    if shopping_list_id is not None:
        stmt = select(ShoppingList).where(
            ShoppingList.shopping_list_id == shopping_list_id,
            ShoppingList.user_id == user_id,
        )
        res = await db.execute(stmt)
        target_list = res.scalar_one_or_none()

    if target_list is None:
        list_name = default_list_name or f"Danh sách mua sắm {datetime.utcnow().strftime('%d/%m/%Y')}"
        target_list = ShoppingList(list_name=list_name, user_id=user_id)
        db.add(target_list)
        await db.flush()

    if not items:
        if commit:
            await db.commit()
        else:
            await db.flush()
        return target_list.shopping_list_id, 0

    existing_stmt = select(ShoppingListItem).where(
        ShoppingListItem.shopping_list_id == target_list.shopping_list_id
    )
    existing_res = await db.execute(existing_stmt)
    existing_map = {
        row.ingredient_id: row for row in existing_res.scalars().all()
    }

    count = 0
    for ingredient_id, qty, unit in items:
        if qty <= 0:
            continue
        if ingredient_id in existing_map:
            existing_item = existing_map[ingredient_id]
            if getattr(existing_item, "is_added_to_fridge", False):
                # Phần cũ đã mua và đã đồng bộ vào tủ lạnh: ghi đè lượt mua mới để tránh cộng đúp.
                existing_item.quantity = qty
                existing_item.unit = unit
                existing_item.is_purchased = False
                existing_item.is_added_to_fridge = False
            else:
                existing_item.quantity = float(existing_item.quantity) + float(qty)
                existing_item.is_purchased = False
        else:
            new_item = ShoppingListItem(
                shopping_list_id=target_list.shopping_list_id,
                ingredient_id=ingredient_id,
                quantity=qty,
                unit=unit,
                is_purchased=False,
                is_added_to_fridge=False,
            )
            db.add(new_item)
            existing_map[ingredient_id] = new_item
        count += 1

    if commit:
        await db.commit()
    else:
        await db.flush()
    return target_list.shopping_list_id, count


async def create_meal_history(
    db: AsyncSession,
    user_id: int,
    meal_name: str,
    recipe_ids: Iterable[int],
    commit: bool = True,
) -> MealHistory:
    """Lưu lịch sử bữa ăn đã chốt kèm các món ăn trong `meal_history_recipe`."""
    history = MealHistory(
        meal_name=meal_name[:200],
        user_id=user_id,
        cooked_at=datetime.utcnow(),
    )
    db.add(history)
    await db.flush()

    for rid in dict.fromkeys(int(r) for r in recipe_ids):
        db.add(MealHistoryRecipe(history_id=history.history_id, recipe_id=rid))

    if commit:
        await db.commit()
    else:
        await db.flush()
    return history


async def get_recent_cooked_recipe_ids(
    db: AsyncSession,
    user_id: int,
    days: int = 7,
) -> Set[int]:
    """Lấy tập `recipe_id` người dùng đã chốt nấu trong `days` ngày gần nhất."""
    cutoff = datetime.utcnow() - timedelta(days=days)
    stmt = (
        select(MealHistoryRecipe.recipe_id)
        .join(MealHistory, MealHistory.history_id == MealHistoryRecipe.history_id)
        .where(
            MealHistory.user_id == user_id,
            MealHistory.cooked_at >= cutoff,
        )
    )
    result = await db.execute(stmt)
    return set(result.scalars().all())
