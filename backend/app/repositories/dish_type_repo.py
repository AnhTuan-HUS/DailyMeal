from typing import List, Optional
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import DishType, Recipe


async def get_by_id(db: AsyncSession, dish_type_id: int) -> Optional[DishType]:
    """
    Truy vấn một loại món ăn theo khóa chính `dish_type_id`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        dish_type_id (int): Khóa chính của loại món ăn.
    Đầu ra:
        Optional[DishType]: Đối tượng DishType hoặc None nếu không tồn tại.
    """
    stmt = select(DishType).where(DishType.dish_type_id == dish_type_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def exists_by_name(
    db: AsyncSession,
    dish_type_name: str,
    exclude_dish_type_id: Optional[int] = None,
) -> bool:
    """
    Kiểm tra tên loại món ăn `dish_type_name` đã tồn tại trong CSDL hay chưa
    (so sánh không phân biệt chữ hoa/thường).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        dish_type_name (str): Tên loại món ăn cần kiểm tra.
        exclude_dish_type_id (Optional[int]): ID cần loại trừ khi cập nhật.
    Đầu ra:
        bool: True nếu tên đã tồn tại, ngược lại False.
    """
    stmt = select(DishType.dish_type_id).where(
        func.lower(DishType.dish_type_name) == dish_type_name.strip().lower()
    )
    if exclude_dish_type_id is not None:
        stmt = stmt.where(DishType.dish_type_id != exclude_dish_type_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


async def list_all(
    db: AsyncSession, q: Optional[str] = None
) -> List[DishType]:
    """
    Truy vấn danh sách loại món ăn, hỗ trợ tìm kiếm theo tên và sắp xếp theo ID tăng dần.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        q (Optional[str]): Từ khóa tìm kiếm trên `dish_type_name`.
    Đầu ra:
        List[DishType]: Danh sách các đối tượng DishType khớp điều kiện.
    """
    stmt = select(DishType).order_by(DishType.dish_type_id.asc())
    if q and q.strip():
        escaped = (
            q.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        keyword = f"%{escaped}%"
        stmt = stmt.where(DishType.dish_type_name.ilike(keyword, escape="\\"))

    result = await db.execute(stmt)
    return list(result.scalars().all())


async def create_dish_type(db: AsyncSession, dish_type: DishType) -> DishType:
    """
    Thêm mới thực thể `DishType` vào phiên CSDL hiện tại
    (chưa commit để tầng Service quản lý transaction).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        dish_type (DishType): Đối tượng ORM loại món ăn mới.
    Đầu ra:
        DishType: Đối tượng đã được cấp `dish_type_id` sau `flush()`.
    """
    db.add(dish_type)
    await db.flush()
    return dish_type


async def is_used_in_any_recipe(db: AsyncSession, dish_type_id: int) -> bool:
    """
    Kiểm tra loại món ăn có đang được sử dụng trong bất kỳ công thức món ăn nào hay không.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        dish_type_id (int): ID loại món ăn cần kiểm tra.
    Đầu ra:
        bool: True nếu đang được tham chiếu bởi bảng `recipe`, ngược lại False.
    """
    stmt = (
        select(Recipe.recipe_id)
        .where(Recipe.dish_type_id == dish_type_id)
        .limit(1)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


async def delete_dish_type(db: AsyncSession, dish_type: DishType) -> None:
    """
    Đánh dấu xóa một thực thể `DishType` trong phiên CSDL hiện tại
    (chưa commit để tầng Service xử lý rollback nếu vi phạm ràng buộc khóa ngoại).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        dish_type (DishType): Đối tượng ORM loại món ăn cần xóa.
    Đầu ra:
        None
    """
    await db.delete(dish_type)
