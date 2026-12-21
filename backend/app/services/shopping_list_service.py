from decimal import Decimal
import math
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AvailableIngredient, ShoppingList, ShoppingListItem
from app.repositories import shopping_list_repo
from app.schemas.common import PaginationMeta
from app.schemas.shopping_list import (
    PurchaseStatusUpdate,
    ShoppingListCreate,
    ShoppingListDetailOut,
    ShoppingListItemCreate,
    ShoppingListItemOut,
    ShoppingListItemUpdate,
    ShoppingListOut,
    ShoppingListUpdate,
)

MAX_QUANTITY = Decimal("99999999.99")


def map_item_to_out(item: ShoppingListItem) -> ShoppingListItemOut:
    """
    Chuyển đổi thực thể ORM `ShoppingListItem` (đã nạp sẵn `ingredient`)
    sang đối tượng Pydantic `ShoppingListItemOut`.
    """
    return ShoppingListItemOut(
        shopping_list_id=item.shopping_list_id,
        ingredient_id=item.ingredient_id,
        ingredient_name=item.ingredient.ingredient_name,
        market_stall=item.ingredient.market_stall,
        quantity=float(item.quantity),
        unit=item.unit,
        is_purchased=item.is_purchased,
    )


def map_list_to_out(shopping_list: ShoppingList) -> ShoppingListOut:
    """
    Chuyển đổi thực thể ORM `ShoppingList` (đã nạp sẵn `items`) sang `ShoppingListOut`
    kèm bộ đếm `total_items` và `purchased_items`.
    """
    total_items = len(shopping_list.items)
    purchased_items = sum(1 for item in shopping_list.items if item.is_purchased)
    return ShoppingListOut(
        shopping_list_id=shopping_list.shopping_list_id,
        user_id=shopping_list.user_id,
        list_name=shopping_list.list_name,
        created_at=shopping_list.created_at,
        total_items=total_items,
        purchased_items=purchased_items,
    )


def map_list_to_detail_out(shopping_list: ShoppingList) -> ShoppingListDetailOut:
    """
    Chuyển đổi thực thể ORM `ShoppingList` (đã nạp sẵn `items.ingredient`)
    sang `ShoppingListDetailOut` kèm phân nhóm theo quầy `grouped_by_stall`.
    """
    valid_items = [item for item in shopping_list.items if item.ingredient is not None]
    items_out = [map_item_to_out(item) for item in valid_items]
    items_out.sort(key=lambda i: (i.market_stall, i.ingredient_id))

    grouped_by_stall: Dict[str, List[ShoppingListItemOut]] = {}
    for item_out in items_out:
        grouped_by_stall.setdefault(item_out.market_stall, []).append(item_out)

    total_items = len(items_out)
    purchased_items = sum(1 for item_out in items_out if item_out.is_purchased)

    return ShoppingListDetailOut(
        shopping_list_id=shopping_list.shopping_list_id,
        user_id=shopping_list.user_id,
        list_name=shopping_list.list_name,
        created_at=shopping_list.created_at,
        total_items=total_items,
        purchased_items=purchased_items,
        items=items_out,
        grouped_by_stall=grouped_by_stall,
    )


async def _get_owned_list(
    db: AsyncSession,
    shopping_list_id: int,
    user_id: int,
    with_items: bool = False,
) -> ShoppingList:
    """
    Lấy danh sách mua sắm theo `shopping_list_id` và kiểm tra quyền sở hữu của `user_id`.
    """
    if with_items:
        shopping_list = await shopping_list_repo.get_list_by_id_with_items(
            db, shopping_list_id
        )
    else:
        shopping_list = await shopping_list_repo.get_list_by_id(db, shopping_list_id)

    if shopping_list is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy danh sách mua sắm ID {shopping_list_id}",
        )

    if shopping_list.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền truy cập danh sách mua sắm này",
        )

    return shopping_list


async def _validate_items(
    db: AsyncSession, items: List[ShoppingListItemCreate]
) -> None:
    """
    Kiểm tra danh sách nguyên liệu đầu vào không bị trùng `ingredient_id`
    và tất cả `ingredient_id` đều tồn tại trong CSDL.
    """
    if not items:
        return

    ingredient_ids = [item.ingredient_id for item in items]
    if len(ingredient_ids) != len(set(ingredient_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Danh sách nguyên liệu có chứa ingredient_id bị trùng lặp",
        )

    existing_ids = await shopping_list_repo.get_existing_ingredient_ids(
        db, ingredient_ids
    )
    missing_ids = sorted(set(ingredient_ids) - existing_ids)
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Các ingredient_id không tồn tại trong hệ thống: {missing_ids}",
        )


async def create_shopping_list(
    db: AsyncSession,
    user_id: int,
    payload: ShoppingListCreate,
) -> ShoppingListOut:
    """
    Tạo mới một danh sách mua sắm (có thể kèm danh sách nguyên liệu ban đầu).
    """
    await _validate_items(db, payload.items)

    new_list = ShoppingList(
        user_id=user_id,
        list_name=payload.list_name,
    )
    item_models = [
        ShoppingListItem(
            ingredient_id=item.ingredient_id,
            quantity=item.quantity,
            unit=item.unit,
            is_purchased=False,
        )
        for item in payload.items
    ]

    try:
        created = await shopping_list_repo.create_list(db, new_list, item_models)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dữ liệu danh sách mua sắm không hợp lệ hoặc vi phạm ràng buộc CSDL",
        )

    loaded = await shopping_list_repo.get_list_by_id_with_items(
        db, created.shopping_list_id
    )
    return map_list_to_out(loaded)


async def list_shopping_lists(
    db: AsyncSession,
    user_id: int,
    q: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[ShoppingListOut], PaginationMeta]:
    """
    Lấy danh sách các đợt mua sắm của người dùng hiện tại có tìm kiếm và phân trang.
    """
    lists, total_items = await shopping_list_repo.list_by_user_paginated(
        db=db,
        user_id=user_id,
        q=q,
        page=page,
        limit=limit,
    )
    total_pages = math.ceil(total_items / limit) if total_items > 0 else 0

    items_out = [map_list_to_out(sl) for sl in lists]
    meta = PaginationMeta(
        page=page,
        limit=limit,
        total_items=total_items,
        total_pages=total_pages,
    )
    return items_out, meta


async def get_shopping_list(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: int,
) -> ShoppingListDetailOut:
    """
    Lấy chi tiết một danh sách mua sắm kèm các mặt hàng và gom nhóm theo quầy.
    """
    shopping_list = await _get_owned_list(
        db, shopping_list_id, user_id, with_items=True
    )
    return map_list_to_detail_out(shopping_list)


async def update_shopping_list(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: int,
    payload: ShoppingListUpdate,
) -> ShoppingListOut:
    """
    Cập nhật tên của một danh sách mua sắm thuộc quyền sở hữu của người dùng hiện tại.
    """
    shopping_list = await _get_owned_list(
        db, shopping_list_id, user_id, with_items=True
    )

    update_fields = payload.model_dump(exclude_unset=True)
    if "list_name" in update_fields:
        value = update_fields["list_name"]
        if value is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Trường 'list_name' không được phép nhận giá trị null",
            )
        shopping_list.list_name = value

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể cập nhật danh sách mua sắm do vi phạm ràng buộc CSDL",
        )

    db.expire(shopping_list)
    loaded = await shopping_list_repo.get_list_by_id_with_items(db, shopping_list_id)
    return map_list_to_out(loaded)


async def delete_shopping_list(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: int,
) -> None:
    """
    Xóa toàn bộ một danh sách mua sắm (và cascade các mặt hàng bên trong).
    """
    shopping_list = await _get_owned_list(db, shopping_list_id, user_id)
    await shopping_list_repo.delete_list(db, shopping_list)
    await db.commit()


async def add_item_to_shopping_list(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: int,
    payload: ShoppingListItemCreate,
) -> ShoppingListItemOut:
    """
    Thêm một nguyên liệu cần mua vào danh sách mua sắm.
    """
    await _get_owned_list(db, shopping_list_id, user_id)

    existing_ids = await shopping_list_repo.get_existing_ingredient_ids(
        db, [payload.ingredient_id]
    )
    if payload.ingredient_id not in existing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nguyên liệu với ingredient_id={payload.ingredient_id} không tồn tại trong hệ thống",
        )

    existing_item = await shopping_list_repo.get_item_by_key(
        db, shopping_list_id, payload.ingredient_id
    )
    if existing_item is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Nguyên liệu ID {payload.ingredient_id} đã có trong danh sách mua sắm",
        )

    new_item = ShoppingListItem(
        shopping_list_id=shopping_list_id,
        ingredient_id=payload.ingredient_id,
        quantity=payload.quantity,
        unit=payload.unit,
        is_purchased=False,
    )

    try:
        await shopping_list_repo.add_item(db, new_item)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Nguyên liệu ID {payload.ingredient_id} đã có trong danh sách mua sắm hoặc vi phạm ràng buộc CSDL",
        )

    loaded = await shopping_list_repo.get_item_by_key_with_ingredient(
        db, shopping_list_id, payload.ingredient_id
    )
    return map_item_to_out(loaded)


async def update_shopping_list_item(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: int,
    ingredient_id: int,
    payload: ShoppingListItemUpdate,
) -> ShoppingListItemOut:
    """
    Cập nhật số lượng hoặc đơn vị tính của một mặt hàng trong danh sách mua sắm.
    """
    await _get_owned_list(db, shopping_list_id, user_id)

    item = await shopping_list_repo.get_item_by_key(
        db, shopping_list_id, ingredient_id
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy nguyên liệu ID {ingredient_id} trong danh sách mua sắm ID {shopping_list_id}",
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
            detail="Không thể cập nhật mặt hàng do vi phạm ràng buộc CSDL",
        )

    db.expire(item)
    loaded = await shopping_list_repo.get_item_by_key_with_ingredient(
        db, shopping_list_id, ingredient_id
    )
    return map_item_to_out(loaded)


async def update_purchase_status(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: int,
    ingredient_id: int,
    payload: PurchaseStatusUpdate,
) -> Tuple[ShoppingListItemOut, bool]:
    """
    Đánh dấu đã mua / chưa mua cho một mặt hàng.
    Nếu `is_purchased=True`, `auto_add_to_fridge=True` và mặt hàng chưa từng được đồng bộ
    vào tủ lạnh (`is_added_to_fridge=False`), tự động tạo mới hoặc cộng dồn số lượng
    (khi cùng đơn vị tính) vào bảng `available_ingredient` trong cùng một transaction
    (có khóa dòng `FOR UPDATE` để tránh race condition và cộng đúp khi tick nhiều lần).

    Đầu ra:
        Tuple[ShoppingListItemOut, bool]: `(item_out, added_to_fridge)`.
    """
    await _get_owned_list(db, shopping_list_id, user_id)

    item = await shopping_list_repo.get_item_by_key(
        db, shopping_list_id, ingredient_id, for_update=True
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy nguyên liệu ID {ingredient_id} trong danh sách mua sắm ID {shopping_list_id}",
        )

    should_add_to_fridge = (
        payload.is_purchased
        and payload.auto_add_to_fridge
        and not item.is_added_to_fridge
    )
    added_to_fridge = False

    try:
        if should_add_to_fridge:
            fridge_item = await shopping_list_repo.get_available_ingredient_by_key(
                db, user_id=user_id, ingredient_id=ingredient_id, for_update=True
            )
            if fridge_item is None:
                new_fridge_item = AvailableIngredient(
                    user_id=user_id,
                    ingredient_id=ingredient_id,
                    quantity=item.quantity,
                    unit=item.unit,
                )
                await shopping_list_repo.create_available_ingredient(
                    db, new_fridge_item
                )
            else:
                fridge_unit = fridge_item.unit
                item_unit = item.unit
                if fridge_unit.strip().lower() != item_unit.strip().lower():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Không thể tự động cộng dồn vào tủ lạnh do khác đơn vị tính "
                            f"('{fridge_unit}' và '{item_unit}')"
                        ),
                    )
                new_quantity = Decimal(fridge_item.quantity) + Decimal(item.quantity)
                if new_quantity > MAX_QUANTITY:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Số lượng sau khi cộng dồn vào tủ lạnh vượt quá giới hạn cho phép",
                    )
                fridge_item.quantity = new_quantity

            item.is_added_to_fridge = True
            added_to_fridge = True

        item.is_purchased = payload.is_purchased
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Xung đột dữ liệu đồng thời khi cập nhật tủ lạnh, vui lòng thử lại",
        )

    db.expire(item)
    loaded = await shopping_list_repo.get_item_by_key_with_ingredient(
        db, shopping_list_id, ingredient_id
    )
    return map_item_to_out(loaded), added_to_fridge


async def delete_shopping_list_item(
    db: AsyncSession,
    user_id: int,
    shopping_list_id: int,
    ingredient_id: int,
) -> None:
    """
    Xóa một nguyên liệu ra khỏi danh sách mua sắm.
    """
    await _get_owned_list(db, shopping_list_id, user_id)

    item = await shopping_list_repo.get_item_by_key(
        db, shopping_list_id, ingredient_id
    )
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy nguyên liệu ID {ingredient_id} trong danh sách mua sắm ID {shopping_list_id}",
        )

    await shopping_list_repo.delete_item(db, item)
    await db.commit()
