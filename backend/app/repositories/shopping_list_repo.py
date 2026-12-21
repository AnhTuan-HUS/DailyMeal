from typing import List, Optional, Tuple
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    AvailableIngredient,
    Ingredient,
    ShoppingList,
    ShoppingListItem,
)


async def get_list_by_id(
    db: AsyncSession, shopping_list_id: int
) -> Optional[ShoppingList]:
    """
    Truy vấn một danh sách mua sắm cơ bản theo khóa chính `shopping_list_id`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        shopping_list_id (int): Khóa chính của danh sách mua sắm.
    Đầu ra:
        Optional[ShoppingList]: Đối tượng ShoppingList hoặc None nếu không tồn tại.
    """
    stmt = select(ShoppingList).where(
        ShoppingList.shopping_list_id == shopping_list_id
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_list_by_id_with_items(
    db: AsyncSession, shopping_list_id: int
) -> Optional[ShoppingList]:
    """
    Truy vấn chi tiết một danh sách mua sắm kèm nạp trước (eager load)
    danh sách mặt hàng `items` và thông tin nguyên liệu `ingredient`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        shopping_list_id (int): Khóa chính của danh sách mua sắm.
    Đầu ra:
        Optional[ShoppingList]: Đối tượng ShoppingList đầy đủ quan hệ hoặc None.
    """
    stmt = (
        select(ShoppingList)
        .options(
            selectinload(ShoppingList.items).selectinload(
                ShoppingListItem.ingredient
            )
        )
        .where(ShoppingList.shopping_list_id == shopping_list_id)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def list_by_user_paginated(
    db: AsyncSession,
    user_id: int,
    q: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[ShoppingList], int]:
    """
    Truy vấn danh sách các đợt mua sắm của một người dùng có tìm kiếm theo tên
    và phân trang (kèm nạp sẵn `items` để tính `total_items` và `purchased_items`).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        user_id (int): ID người dùng sở hữu danh sách.
        q (Optional[str]): Từ khóa tìm kiếm theo `list_name`.
        page (int): Trang hiện tại (bắt đầu từ 1).
        limit (int): Số bản ghi tối đa trên mỗi trang.
    Đầu ra:
        Tuple[List[ShoppingList], int]: Danh sách ShoppingList và tổng số bản ghi khớp điều kiện.
    """
    filters = [ShoppingList.user_id == user_id]
    if q and q.strip():
        escaped = (
            q.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        keyword = f"%{escaped}%"
        filters.append(ShoppingList.list_name.ilike(keyword, escape="\\"))

    count_stmt = select(func.count(ShoppingList.shopping_list_id)).where(*filters)
    total_items: int = (await db.execute(count_stmt)).scalar_one()

    stmt = (
        select(ShoppingList)
        .options(selectinload(ShoppingList.items))
        .where(*filters)
        .order_by(ShoppingList.created_at.desc(), ShoppingList.shopping_list_id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    result = await db.execute(stmt)
    lists = list(result.scalars().all())
    return lists, total_items


async def get_existing_ingredient_ids(
    db: AsyncSession, ingredient_ids: List[int]
) -> set[int]:
    """
    Lấy tập hợp các `ingredient_id` thực sự tồn tại trong bảng `ingredient`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        ingredient_ids (List[int]): Danh sách mã nguyên liệu cần kiểm tra.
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


async def create_list(
    db: AsyncSession,
    shopping_list: ShoppingList,
    items: List[ShoppingListItem],
) -> ShoppingList:
    """
    Thêm mới thực thể `ShoppingList` cùng danh sách `ShoppingListItem` ban đầu
    vào phiên CSDL hiện tại (chưa commit để tầng Service quản lý transaction).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        shopping_list (ShoppingList): Đối tượng ORM danh sách mua sắm mới.
        items (List[ShoppingListItem]): Danh sách các mặt hàng ban đầu.
    Đầu ra:
        ShoppingList: Đối tượng đã được cấp `shopping_list_id` sau `flush()`.
    """
    db.add(shopping_list)
    await db.flush()

    for item in items:
        item.shopping_list_id = shopping_list.shopping_list_id
        db.add(item)

    return shopping_list


async def delete_list(db: AsyncSession, shopping_list: ShoppingList) -> None:
    """
    Đánh dấu xóa một thực thể `ShoppingList` trong phiên CSDL hiện tại
    (các bản ghi `shopping_list_item` được xóa theo `ON DELETE CASCADE`).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        shopping_list (ShoppingList): Đối tượng ORM cần xóa.
    Đầu ra:
        None
    """
    await db.delete(shopping_list)


async def get_item_by_key(
    db: AsyncSession,
    shopping_list_id: int,
    ingredient_id: int,
    for_update: bool = False,
) -> Optional[ShoppingListItem]:
    """
    Truy vấn một mặt hàng trong danh sách mua sắm theo khóa chính kép `(shopping_list_id, ingredient_id)`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        shopping_list_id (int): ID danh sách mua sắm.
        ingredient_id (int): ID nguyên liệu.
        for_update (bool): Nếu True, khóa dòng bằng `SELECT ... FOR UPDATE`.
    Đầu ra:
        Optional[ShoppingListItem]: Đối tượng ShoppingListItem hoặc None.
    """
    stmt = select(ShoppingListItem).where(
        ShoppingListItem.shopping_list_id == shopping_list_id,
        ShoppingListItem.ingredient_id == ingredient_id,
    )
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_item_by_key_with_ingredient(
    db: AsyncSession, shopping_list_id: int, ingredient_id: int
) -> Optional[ShoppingListItem]:
    """
    Truy vấn một mặt hàng trong danh sách mua sắm kèm nạp trước `ingredient`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        shopping_list_id (int): ID danh sách mua sắm.
        ingredient_id (int): ID nguyên liệu.
    Đầu ra:
        Optional[ShoppingListItem]: Đối tượng ShoppingListItem kèm `ingredient` hoặc None.
    """
    stmt = (
        select(ShoppingListItem)
        .options(selectinload(ShoppingListItem.ingredient))
        .where(
            ShoppingListItem.shopping_list_id == shopping_list_id,
            ShoppingListItem.ingredient_id == ingredient_id,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def add_item(
    db: AsyncSession, item: ShoppingListItem
) -> ShoppingListItem:
    """
    Thêm một mặt hàng `ShoppingListItem` vào phiên CSDL hiện tại (chưa commit).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        item (ShoppingListItem): Đối tượng ORM mặt hàng cần thêm.
    Đầu ra:
        ShoppingListItem: Đối tượng đã được `flush()` vào phiên CSDL.
    """
    db.add(item)
    await db.flush()
    return item


async def delete_item(db: AsyncSession, item: ShoppingListItem) -> None:
    """
    Đánh dấu xóa một mặt hàng `ShoppingListItem` trong phiên CSDL hiện tại (chưa commit).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        item (ShoppingListItem): Đối tượng ORM mặt hàng cần xóa.
    Đầu ra:
        None
    """
    await db.delete(item)


async def get_available_ingredient_by_key(
    db: AsyncSession,
    user_id: int,
    ingredient_id: int,
    for_update: bool = False,
) -> Optional[AvailableIngredient]:
    """
    Truy vấn bản ghi thực phẩm sẵn có trong tủ lạnh theo `(user_id, ingredient_id)`
    phục vụ cộng dồn khi đánh dấu đã mua (`auto_add_to_fridge=True`).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        user_id (int): ID người dùng.
        ingredient_id (int): ID nguyên liệu.
        for_update (bool): Nếu True, khóa dòng bằng `SELECT ... FOR UPDATE`.
    Đầu ra:
        Optional[AvailableIngredient]: Đối tượng AvailableIngredient hoặc None.
    """
    stmt = select(AvailableIngredient).where(
        AvailableIngredient.user_id == user_id,
        AvailableIngredient.ingredient_id == ingredient_id,
    )
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def create_available_ingredient(
    db: AsyncSession, item: AvailableIngredient
) -> AvailableIngredient:
    """
    Thêm mới bản ghi `AvailableIngredient` vào tủ lạnh trong cùng transaction (chưa commit).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        item (AvailableIngredient): Đối tượng ORM thực phẩm sẵn có mới.
    Đầu ra:
        AvailableIngredient: Đối tượng đã được `flush()`.
    """
    db.add(item)
    await db.flush()
    return item
