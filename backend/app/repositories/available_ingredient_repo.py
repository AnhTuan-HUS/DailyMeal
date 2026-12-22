from typing import List, Optional
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import AvailableIngredient, Ingredient


async def get_by_key(
    db: AsyncSession, user_id: int, ingredient_id: int
) -> Optional[AvailableIngredient]:
    """
    Truy vấn một bản ghi thực phẩm sẵn có theo khóa chính kép `(user_id, ingredient_id)`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        user_id (int): ID người dùng sở hữu tủ lạnh.
        ingredient_id (int): ID nguyên liệu.
    Đầu ra:
        Optional[AvailableIngredient]: Đối tượng AvailableIngredient hoặc None nếu không tồn tại.
    """
    stmt = select(AvailableIngredient).where(
        AvailableIngredient.user_id == user_id,
        AvailableIngredient.ingredient_id == ingredient_id,
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_by_key_with_ingredient(
    db: AsyncSession, user_id: int, ingredient_id: int
) -> Optional[AvailableIngredient]:
    """
    Truy vấn một bản ghi thực phẩm sẵn có theo `(user_id, ingredient_id)` kèm nạp trước
    (eager load) thông tin nguyên liệu từ bảng `ingredient`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        user_id (int): ID người dùng sở hữu tủ lạnh.
        ingredient_id (int): ID nguyên liệu.
    Đầu ra:
        Optional[AvailableIngredient]: Đối tượng AvailableIngredient kèm `ingredient` hoặc None.
    """
    stmt = (
        select(AvailableIngredient)
        .options(selectinload(AvailableIngredient.ingredient))
        .where(
            AvailableIngredient.user_id == user_id,
            AvailableIngredient.ingredient_id == ingredient_id,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def ingredient_exists(db: AsyncSession, ingredient_id: int) -> bool:
    """
    Kiểm tra `ingredient_id` có tồn tại trong danh mục bảng `ingredient` hay không.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        ingredient_id (int): ID nguyên liệu cần kiểm tra.
    Đầu ra:
        bool: True nếu nguyên liệu tồn tại, ngược lại False.
    """
    stmt = select(Ingredient.ingredient_id).where(
        Ingredient.ingredient_id == ingredient_id
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


async def list_by_user(
    db: AsyncSession,
    user_id: int,
    q: Optional[str] = None,
    food_group: Optional[str] = None,
) -> List[AvailableIngredient]:
    """
    Lấy danh sách thực phẩm sẵn có của một người dùng kèm thông tin nguyên liệu.
    Hỗ trợ tìm kiếm theo tên/mã nguyên liệu, lọc theo nhóm thực phẩm và ưu tiên
    sắp xếp các thực phẩm sắp hết hạn lên đầu (`expiry_date ASC NULLS LAST`).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        user_id (int): ID người dùng sở hữu tủ lạnh.
        q (Optional[str]): Từ khóa tìm kiếm trên `ingredient_name` hoặc `code`.
        food_group (Optional[str]): Nhóm thực phẩm cần lọc chính xác.
    Đầu ra:
        List[AvailableIngredient]: Danh sách thực phẩm sẵn có khớp điều kiện.
    """
    stmt = (
        select(AvailableIngredient)
        .options(selectinload(AvailableIngredient.ingredient))
        .where(AvailableIngredient.user_id == user_id)
    )

    need_join = bool((q and q.strip()) or (food_group and food_group.strip()))
    if need_join:
        stmt = stmt.join(
            Ingredient,
            Ingredient.ingredient_id == AvailableIngredient.ingredient_id,
        )

    if q and q.strip():
        escaped = (
            q.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        keyword = f"%{escaped}%"
        stmt = stmt.where(
            or_(
                Ingredient.ingredient_name.ilike(keyword, escape="\\"),
                Ingredient.code.ilike(keyword, escape="\\"),
            )
        )

    if food_group and food_group.strip():
        stmt = stmt.where(Ingredient.food_group == food_group.strip())

    stmt = stmt.order_by(
        AvailableIngredient.expiry_date.asc().nulls_last(),
        AvailableIngredient.created_at.desc(),
        AvailableIngredient.ingredient_id.asc(),
    )

    result = await db.execute(stmt)
    return list(result.scalars().all())


async def create_item(
    db: AsyncSession, item: AvailableIngredient
) -> AvailableIngredient:
    """
    Thêm mới thực thể `AvailableIngredient` vào phiên CSDL hiện tại
    (chưa commit để tầng Service quản lý transaction).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        item (AvailableIngredient): Đối tượng ORM thực phẩm sẵn có mới.
    Đầu ra:
        AvailableIngredient: Đối tượng đã được `flush()` vào phiên CSDL.
    """
    db.add(item)
    await db.flush()
    return item


async def delete_item(db: AsyncSession, item: AvailableIngredient) -> None:
    """
    Đánh dấu xóa một thực thể `AvailableIngredient` trong phiên CSDL hiện tại
    (chưa commit để tầng Service quản lý transaction).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        item (AvailableIngredient): Đối tượng ORM cần xóa.
    Đầu ra:
        None
    """
    await db.delete(item)
