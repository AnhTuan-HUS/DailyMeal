from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AvailableIngredient
from app.repositories import available_ingredient_repo
from app.schemas.available_ingredient import (
    AvailableIngredientCreate,
    AvailableIngredientOut,
    AvailableIngredientUpdate,
)

VN_TZ = timezone(timedelta(hours=7))


def _to_vn_datetime(dt: datetime) -> datetime:
    """Chuyển datetime (naive UTC hoặc aware) sang múi giờ Việt Nam (UTC+7)."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(VN_TZ)


def _calculate_expiry_info(
    expiry_date: Optional[datetime],
    now: Optional[datetime] = None,
) -> Tuple[Optional[int], bool]:
    """
    Tính số ngày còn lại đến hạn sử dụng và trạng thái quá hạn theo ngày lịch Việt Nam (UTC+7).
    Thực phẩm chỉ bị đánh dấu quá hạn (`is_expired=True`) khi `days_until_expiry < 0`.

    Đầu vào:
        expiry_date (Optional[datetime]): Hạn sử dụng của thực phẩm (naive UTC hoặc aware).
        now (Optional[datetime]): Thời điểm hiện tại (mặc định UTC hiện tại).
    Đầu ra:
        Tuple[Optional[int], bool]: `(days_until_expiry, is_expired)`.
    """
    if expiry_date is None:
        return None, False

    now_vn = _to_vn_datetime(now or datetime.now(timezone.utc))
    expiry_vn = _to_vn_datetime(expiry_date)
    days_until_expiry = (expiry_vn.date() - now_vn.date()).days
    is_expired = days_until_expiry < 0
    return days_until_expiry, is_expired


def map_item_to_out(
    item: AvailableIngredient,
    now: Optional[datetime] = None,
) -> AvailableIngredientOut:
    """
    Chuyển đổi thực thể ORM `AvailableIngredient` (đã nạp sẵn quan hệ `ingredient`)
    sang đối tượng Pydantic `AvailableIngredientOut`.

    Đầu vào:
        item (AvailableIngredient): Đối tượng ORM đã eager-load `ingredient`.
        now (Optional[datetime]): Mốc thời gian tham chiếu để tính hạn sử dụng.
    Đầu ra:
        AvailableIngredientOut: Schema chuẩn hóa trả về cho client.
    """
    days_until_expiry, is_expired = _calculate_expiry_info(item.expiry_date, now=now)

    return AvailableIngredientOut(
        user_id=item.user_id,
        ingredient_id=item.ingredient_id,
        ingredient_name=item.ingredient.ingredient_name,
        food_group=item.ingredient.food_group,
        quantity=float(item.quantity),
        unit=item.unit,
        expiry_date=item.expiry_date,
        created_at=item.created_at,
        days_until_expiry=days_until_expiry,
        is_expired=is_expired,
    )


async def create_available_ingredient(
    db: AsyncSession,
    user_id: int,
    payload: AvailableIngredientCreate,
) -> AvailableIngredientOut:
    """
    Thêm một thực phẩm sẵn có vào tủ lạnh của người dùng hiện tại.

    Luồng xử lý:
        1. Kiểm tra `ingredient_id` có tồn tại trong danh mục `ingredient` (400 nếu không có).
        2. Kiểm tra `(user_id, ingredient_id)` đã tồn tại trong tủ lạnh chưa (409 nếu trùng).
        3. Tạo bản ghi qua repository và commit transaction (bắt IntegrityError khi race condition).
        4. Nạp lại bản ghi kèm thông tin nguyên liệu và ánh xạ sang `AvailableIngredientOut`.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        user_id (int): ID người dùng đang đăng nhập.
        payload (AvailableIngredientCreate): Thông tin thực phẩm sẵn có cần thêm.
    Đầu ra:
        AvailableIngredientOut: Thông tin thực phẩm vừa thêm vào tủ lạnh.
    """
    if not await available_ingredient_repo.ingredient_exists(db, payload.ingredient_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nguyên liệu với ingredient_id={payload.ingredient_id} không tồn tại trong hệ thống",
        )

    existing = await available_ingredient_repo.get_by_key(
        db, user_id=user_id, ingredient_id=payload.ingredient_id
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Nguyên liệu ID {payload.ingredient_id} đã có trong tủ lạnh, vui lòng cập nhật thay vì thêm mới",
        )

    new_item = AvailableIngredient(
        user_id=user_id,
        ingredient_id=payload.ingredient_id,
        quantity=payload.quantity,
        unit=payload.unit,
        expiry_date=payload.expiry_date,
    )

    try:
        await available_ingredient_repo.create_item(db, new_item)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Nguyên liệu ID {payload.ingredient_id} đã có trong tủ lạnh hoặc vi phạm ràng buộc dữ liệu",
        )

    loaded = await available_ingredient_repo.get_by_key_with_ingredient(
        db, user_id=user_id, ingredient_id=payload.ingredient_id
    )
    return map_item_to_out(loaded)


async def list_available_ingredients(
    db: AsyncSession,
    user_id: int,
    q: Optional[str] = None,
    food_group: Optional[str] = None,
) -> List[AvailableIngredientOut]:
    """
    Lấy toàn bộ danh sách thực phẩm sẵn có trong tủ lạnh của người dùng hiện tại.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        user_id (int): ID người dùng đang đăng nhập.
        q (Optional[str]): Từ khóa tìm kiếm theo tên hoặc mã nguyên liệu.
        food_group (Optional[str]): Lọc theo nhóm thực phẩm.
    Đầu ra:
        List[AvailableIngredientOut]: Danh sách thực phẩm sẵn có kèm trạng thái hạn sử dụng.
    """
    items = await available_ingredient_repo.list_by_user(
        db=db,
        user_id=user_id,
        q=q,
        food_group=food_group,
    )
    now = datetime.utcnow()
    return [
        map_item_to_out(item, now=now)
        for item in items
        if item.ingredient is not None
    ]


async def get_available_ingredient(
    db: AsyncSession,
    user_id: int,
    ingredient_id: int,
) -> AvailableIngredientOut:
    """
    Lấy thông tin chi tiết một thực phẩm sẵn có thuộc quyền sở hữu của người dùng hiện tại.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        user_id (int): ID người dùng đang đăng nhập.
        ingredient_id (int): ID nguyên liệu trong tủ lạnh.
    Đầu ra:
        AvailableIngredientOut: Chi tiết thực phẩm sẵn có (ném 404 nếu không tìm thấy).
    """
    item = await available_ingredient_repo.get_by_key_with_ingredient(
        db, user_id=user_id, ingredient_id=ingredient_id
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy thực phẩm ID {ingredient_id} trong tủ lạnh của bạn",
        )
    return map_item_to_out(item)


async def update_available_ingredient(
    db: AsyncSession,
    user_id: int,
    ingredient_id: int,
    payload: AvailableIngredientUpdate,
) -> AvailableIngredientOut:
    """
    Cập nhật số lượng, đơn vị hoặc hạn sử dụng của thực phẩm sẵn có trong tủ lạnh.
    Cho phép gửi `expiry_date: null` để xóa hạn sử dụng; chặn `null` đối với `quantity` và `unit`.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        user_id (int): ID người dùng đang đăng nhập.
        ingredient_id (int): ID nguyên liệu cần cập nhật.
        payload (AvailableIngredientUpdate): Các trường cần cập nhật.
    Đầu ra:
        AvailableIngredientOut: Thông tin thực phẩm sau khi cập nhật.
    """
    item = await available_ingredient_repo.get_by_key(
        db, user_id=user_id, ingredient_id=ingredient_id
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy thực phẩm ID {ingredient_id} trong tủ lạnh của bạn",
        )

    update_fields = payload.model_dump(exclude_unset=True)
    non_nullable_fields = {"quantity", "unit"}
    for field_name, value in update_fields.items():
        if field_name in non_nullable_fields and value is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Trường '{field_name}' không được phép nhận giá trị null",
            )

    for field_name, value in update_fields.items():
        setattr(item, field_name, value)

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể cập nhật thực phẩm sẵn có do vi phạm ràng buộc CSDL",
        )

    db.expire(item)
    loaded = await available_ingredient_repo.get_by_key_with_ingredient(
        db, user_id=user_id, ingredient_id=ingredient_id
    )
    return map_item_to_out(loaded)


async def delete_available_ingredient(
    db: AsyncSession,
    user_id: int,
    ingredient_id: int,
) -> None:
    """
    Xóa một thực phẩm sẵn có khỏi tủ lạnh của người dùng hiện tại.

    Đầu vào:
        db (AsyncSession): Phiên làm việc CSDL bất đồng bộ.
        user_id (int): ID người dùng đang đăng nhập.
        ingredient_id (int): ID nguyên liệu cần xóa.
    Đầu ra:
        None (Ném 404 nếu không tìm thấy).
    """
    item = await available_ingredient_repo.get_by_key(
        db, user_id=user_id, ingredient_id=ingredient_id
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy thực phẩm ID {ingredient_id} trong tủ lạnh của bạn",
        )

    await available_ingredient_repo.delete_item(db, item)
    await db.commit()
