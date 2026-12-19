from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import DishType
from app.repositories import dish_type_repo
from app.schemas.dish_type import DishTypeCreate, DishTypeOut, DishTypeUpdate


def map_dish_type_to_out(dish_type: DishType) -> DishTypeOut:
    """
    Chuyển đổi thực thể ORM `DishType` sang đối tượng Pydantic `DishTypeOut`.

    Đầu vào:
        dish_type (DishType): Đối tượng ORM DishType.
    Đầu ra:
        DishTypeOut: Schema chuẩn hóa trả về cho client.
    """
    return DishTypeOut.model_validate(dish_type)


async def create_dish_type(
    db: AsyncSession, payload: DishTypeCreate
) -> DishTypeOut:
    """
    Tạo mới một loại món ăn trong danh mục.

    Luồng xử lý:
        1. Chuẩn hóa tên và kiểm tra trùng lặp (không phân biệt hoa/thường).
        2. Khởi tạo bản ghi qua repository và commit transaction (bắt IntegrityError nếu race condition).
        3. Ánh xạ sang `DishTypeOut`.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        payload (DishTypeCreate): Thông tin loại món ăn mới.
    Đầu ra:
        DishTypeOut: Thông tin loại món ăn vừa được tạo.
    """
    normalized_name = payload.dish_type_name.strip()

    if await dish_type_repo.exists_by_name(db, normalized_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Loại món ăn '{normalized_name}' đã tồn tại trong hệ thống",
        )

    new_dish_type = DishType(dish_type_name=normalized_name)

    try:
        await dish_type_repo.create_dish_type(db, new_dish_type)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Loại món ăn '{normalized_name}' đã tồn tại hoặc vi phạm ràng buộc dữ liệu",
        )

    await db.refresh(new_dish_type)
    return map_dish_type_to_out(new_dish_type)


async def list_dish_types(
    db: AsyncSession, q: Optional[str] = None
) -> List[DishTypeOut]:
    """
    Lấy danh sách tất cả loại món ăn (có hỗ trợ tìm kiếm theo tên).

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        q (Optional[str]): Từ khóa tìm kiếm theo `dish_type_name`.
    Đầu ra:
        List[DishTypeOut]: Danh sách các loại món ăn.
    """
    dish_types = await dish_type_repo.list_all(db, q=q)
    return [map_dish_type_to_out(dt) for dt in dish_types]


async def get_dish_type(db: AsyncSession, dish_type_id: int) -> DishTypeOut:
    """
    Lấy thông tin chi tiết của một loại món ăn theo ID.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        dish_type_id (int): ID loại món ăn cần tra cứu.
    Đầu ra:
        DishTypeOut: Thông tin loại món ăn (ném 404 nếu không tồn tại).
    """
    dish_type = await dish_type_repo.get_by_id(db, dish_type_id)
    if dish_type is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy loại món ăn với ID {dish_type_id}",
        )
    return map_dish_type_to_out(dish_type)


async def update_dish_type(
    db: AsyncSession,
    dish_type_id: int,
    payload: DishTypeUpdate,
) -> DishTypeOut:
    """
    Cập nhật thông tin loại món ăn theo ID.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        dish_type_id (int): ID loại món ăn cần cập nhật.
        payload (DishTypeUpdate): Dữ liệu cần chỉnh sửa.
    Đầu ra:
        DishTypeOut: Thông tin loại món ăn sau khi cập nhật.
    """
    dish_type = await dish_type_repo.get_by_id(db, dish_type_id)
    if dish_type is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy loại món ăn với ID {dish_type_id}",
        )

    update_fields = payload.model_dump(exclude_unset=True)
    if "dish_type_name" in update_fields:
        value = update_fields["dish_type_name"]
        if value is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Trường 'dish_type_name' không được phép nhận giá trị null",
            )
        normalized_name = value.strip()
        if normalized_name.lower() != dish_type.dish_type_name.lower():
            if await dish_type_repo.exists_by_name(
                db, normalized_name, exclude_dish_type_id=dish_type_id
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Loại món ăn '{normalized_name}' đã tồn tại trong hệ thống",
                )
        dish_type.dish_type_name = normalized_name

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể cập nhật loại món ăn do trùng tên hoặc vi phạm ràng buộc dữ liệu",
        )

    await db.refresh(dish_type)
    return map_dish_type_to_out(dish_type)


async def delete_dish_type(db: AsyncSession, dish_type_id: int) -> None:
    """
    Xóa một loại món ăn khỏi danh mục nếu chưa bị ràng buộc bởi bảng `recipe`.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        dish_type_id (int): ID loại món ăn cần xóa.
    Đầu ra:
        None (Ném 404 nếu không tìm thấy, 409 nếu đang được sử dụng trong công thức).
    """
    dish_type = await dish_type_repo.get_by_id(db, dish_type_id)
    if dish_type is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy loại món ăn với ID {dish_type_id}",
        )

    if await dish_type_repo.is_used_in_any_recipe(db, dish_type_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa loại món ăn này vì đang được sử dụng trong công thức món ăn",
        )

    try:
        await dish_type_repo.delete_dish_type(db, dish_type)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa loại món ăn này vì đang được sử dụng trong công thức món ăn",
        )
