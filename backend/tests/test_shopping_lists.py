from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import uuid

import pytest
import pytest_asyncio
from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.core.security import create_access_token
from app.models import (
    AvailableIngredient,
    Ingredient,
    ShoppingList,
    ShoppingListItem,
    User,
)
from app.schemas.shopping_list import (
    PurchaseStatusUpdate,
    ShoppingListCreate,
    ShoppingListItemCreate,
    ShoppingListItemUpdate,
)
from app.services import shopping_list_service


# ==============================================================
# 1. UNIT TESTS (SERVICE LOGIC)
# ==============================================================
def test_map_list_to_detail_out_groups_by_stall():
    fake_list = SimpleNamespace(
        shopping_list_id=10,
        user_id=1,
        list_name="Đi chợ cuối tuần",
        created_at=datetime(2026, 12, 20, 8, 0, 0),
        items=[
            SimpleNamespace(
                shopping_list_id=10,
                ingredient_id=5,
                quantity=Decimal("500.00"),
                unit="g",
                is_purchased=True,
                ingredient=SimpleNamespace(
                    ingredient_name="Thịt ba chỉ",
                    market_stall="Quầy thịt tươi sống",
                ),
            ),
            SimpleNamespace(
                shopping_list_id=10,
                ingredient_id=2,
                quantity=Decimal("1.00"),
                unit="bó",
                is_purchased=False,
                ingredient=SimpleNamespace(
                    ingredient_name="Rau muống",
                    market_stall="Quầy rau xanh",
                ),
            ),
            SimpleNamespace(
                shopping_list_id=10,
                ingredient_id=3,
                quantity=Decimal("200.00"),
                unit="g",
                is_purchased=False,
                ingredient=SimpleNamespace(
                    ingredient_name="Cải ngọt",
                    market_stall="Quầy rau xanh",
                ),
            ),
        ],
    )

    detail = shopping_list_service.map_list_to_detail_out(fake_list)
    assert detail.total_items == 3
    assert detail.purchased_items == 1
    assert set(detail.grouped_by_stall.keys()) == {"Quầy rau xanh", "Quầy thịt tươi sống"}
    assert len(detail.grouped_by_stall["Quầy rau xanh"]) == 2
    assert len(detail.grouped_by_stall["Quầy thịt tươi sống"]) == 1


@pytest.mark.asyncio
async def test_create_list_duplicate_initial_items_raises_400():
    db = AsyncMock()
    payload = ShoppingListCreate(
        list_name="Đi chợ",
        items=[
            ShoppingListItemCreate(ingredient_id=1, quantity=Decimal("100"), unit="g"),
            ShoppingListItemCreate(ingredient_id=1, quantity=Decimal("200"), unit="g"),
        ],
    )
    with pytest.raises(HTTPException) as exc:
        await shopping_list_service.create_shopping_list(db, user_id=1, payload=payload)
    assert exc.value.status_code == 400


@pytest.mark.asyncio
async def test_create_list_integrity_error_rollbacks():
    db = AsyncMock()
    db.commit = AsyncMock(side_effect=IntegrityError("stmt", {}, Exception("err")))
    db.rollback = AsyncMock()

    with patch(
        "app.services.shopping_list_service.shopping_list_repo.create_list",
        new=AsyncMock(),
    ):
        with pytest.raises(HTTPException) as exc:
            await shopping_list_service.create_shopping_list(
                db, user_id=1, payload=ShoppingListCreate(list_name="Đi chợ")
            )

    assert exc.value.status_code == 400
    db.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_update_item_null_quantity_raises_400():
    db = AsyncMock()
    fake_list = ShoppingList(user_id=1, list_name="Đi chợ")
    fake_list.shopping_list_id = 1
    fake_item = ShoppingListItem(
        shopping_list_id=1,
        ingredient_id=2,
        quantity=Decimal("100"),
        unit="g",
        is_purchased=False,
    )

    with (
        patch(
            "app.services.shopping_list_service.shopping_list_repo.get_list_by_id",
            new=AsyncMock(return_value=fake_list),
        ),
        patch(
            "app.services.shopping_list_service.shopping_list_repo.get_item_by_key",
            new=AsyncMock(return_value=fake_item),
        ),
    ):
        with pytest.raises(HTTPException) as exc:
            await shopping_list_service.update_shopping_list_item(
                db,
                user_id=1,
                shopping_list_id=1,
                ingredient_id=2,
                payload=ShoppingListItemUpdate(quantity=Decimal("999"), unit=None),
            )
    assert exc.value.status_code == 400
    # Đảm bảo không làm bẩn (dirty) ORM object trong session khi payload có trường null
    assert fake_item.quantity == Decimal("100")
    assert fake_item.unit == "g"


@pytest.mark.asyncio
async def test_purchase_concurrent_insert_integrity_error_rollbacks_409():
    db = AsyncMock()
    db.rollback = AsyncMock()
    fake_list = ShoppingList(user_id=1, list_name="Đi chợ")
    fake_list.shopping_list_id = 1
    fake_item = ShoppingListItem(
        shopping_list_id=1,
        ingredient_id=2,
        quantity=Decimal("100"),
        unit="g",
        is_purchased=False,
        is_added_to_fridge=False,
    )

    with (
        patch(
            "app.services.shopping_list_service.shopping_list_repo.get_list_by_id",
            new=AsyncMock(return_value=fake_list),
        ),
        patch(
            "app.services.shopping_list_service.shopping_list_repo.get_item_by_key",
            new=AsyncMock(return_value=fake_item),
        ),
        patch(
            "app.services.shopping_list_service.shopping_list_repo.get_available_ingredient_by_key",
            new=AsyncMock(return_value=None),
        ),
        patch(
            "app.services.shopping_list_service.shopping_list_repo.create_available_ingredient",
            new=AsyncMock(side_effect=IntegrityError("stmt", {}, Exception("dup"))),
        ),
    ):
        with pytest.raises(HTTPException) as exc:
            await shopping_list_service.update_purchase_status(
                db,
                user_id=1,
                shopping_list_id=1,
                ingredient_id=2,
                payload=PurchaseStatusUpdate(
                    is_purchased=True, auto_add_to_fridge=True
                ),
            )

    assert exc.value.status_code == 409
    db.rollback.assert_awaited_once()


# ==============================================================
# 2. INTEGRATION TESTS (API -> SERVICE -> REPO -> POSTGRESQL)
# ==============================================================
@pytest_asyncio.fixture
async def temp_users(db_session):
    """Factory tạo user tạm (role GENERAL_USER=3) và tự dọn sạch sau test."""
    created_ids: list[int] = []

    async def _create() -> tuple[User, dict[str, str]]:
        user = User(
            email=f"test_sl_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name="Shopping Tester",
            role_id=3,
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)
        created_ids.append(user.user_id)
        token = create_access_token({"sub": str(user.user_id), "email": user.email})
        return user, {"Authorization": f"Bearer {token}"}

    try:
        yield _create
    finally:
        if created_ids:
            await db_session.rollback()
            await db_session.execute(delete(User).where(User.user_id.in_(created_ids)))
            await db_session.commit()


@pytest_asyncio.fixture
async def sample_ingredients(db_session):
    """Lấy 2 nguyên liệu thật từ bảng ingredient (hoặc tạo tạm nếu DB trống)."""
    result = await db_session.execute(
        select(Ingredient).order_by(Ingredient.ingredient_id.asc()).limit(2)
    )
    existing = list(result.scalars().all())
    if len(existing) >= 2:
        yield existing
        return

    created: list[Ingredient] = []
    for idx in range(2 - len(existing)):
        ing = Ingredient(
            code=f"SLT{uuid.uuid4().hex[:6].upper()}{idx}",
            ingredient_name=f"Nguyên liệu chợ {idx}",
            food_group="Nhóm test",
            market_stall=f"Quầy test {idx}",
            waste_rate_percent=Decimal("0.00"),
        )
        db_session.add(ing)
        created.append(ing)
    await db_session.commit()
    for ing in created:
        await db_session.refresh(ing)

    try:
        yield existing + created
    finally:
        if created:
            await db_session.rollback()
            await db_session.execute(
                delete(Ingredient).where(
                    Ingredient.ingredient_id.in_([i.ingredient_id for i in created])
                )
            )
            await db_session.commit()


@pytest.mark.asyncio
async def test_api_requires_authentication(api_client):
    res = await api_client.get("/api/v1/shopping-lists")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_shopping_list_and_items_full_crud(
    api_client, temp_users, sample_ingredients
):
    user, headers = await temp_users()
    ing1, ing2 = sample_ingredients[0], sample_ingredients[1]

    # 1. Tạo list với ingredient_id không tồn tại -> 400
    bad_create = await api_client.post(
        "/api/v1/shopping-lists",
        json={
            "list_name": "Đi chợ lỗi",
            "items": [{"ingredient_id": 999999, "quantity": 100, "unit": "g"}],
        },
        headers=headers,
    )
    assert bad_create.status_code == 400

    # 2. Tạo list kèm 1 item ban đầu -> 201
    create_res = await api_client.post(
        "/api/v1/shopping-lists",
        json={
            "list_name": "Đi chợ sáng Chủ Nhật",
            "items": [{"ingredient_id": ing1.ingredient_id, "quantity": 500, "unit": "g"}],
        },
        headers=headers,
    )
    assert create_res.status_code == 201
    sl = create_res.json()["data"]
    sl_id = sl["shopping_list_id"]
    assert sl["user_id"] == user.user_id
    assert sl["total_items"] == 1
    assert sl["purchased_items"] == 0

    # 3. GET danh sách có tìm kiếm ?q= và meta phân trang
    list_res = await api_client.get(
        "/api/v1/shopping-lists", params={"q": "Chủ Nhật"}, headers=headers
    )
    assert list_res.status_code == 200
    assert list_res.json()["meta"]["total_items"] == 1
    assert list_res.json()["data"][0]["shopping_list_id"] == sl_id

    # 4. PUT đổi tên danh sách -> 200; gửi null -> 400
    upd_list = await api_client.put(
        f"/api/v1/shopping-lists/{sl_id}",
        json={"list_name": "Đi chợ chiều Chủ Nhật"},
        headers=headers,
    )
    assert upd_list.status_code == 200
    assert upd_list.json()["data"]["list_name"] == "Đi chợ chiều Chủ Nhật"

    bad_upd_list = await api_client.put(
        f"/api/v1/shopping-lists/{sl_id}",
        json={"list_name": None},
        headers=headers,
    )
    assert bad_upd_list.status_code == 400

    # 5. POST thêm item thứ 2 -> 201; thêm trùng -> 409; FK không tồn tại -> 400
    add_2 = await api_client.post(
        f"/api/v1/shopping-lists/{sl_id}/items",
        json={"ingredient_id": ing2.ingredient_id, "quantity": 2, "unit": "bó"},
        headers=headers,
    )
    assert add_2.status_code == 201
    assert add_2.json()["data"]["ingredient_name"] == ing2.ingredient_name

    dup_item = await api_client.post(
        f"/api/v1/shopping-lists/{sl_id}/items",
        json={"ingredient_id": ing2.ingredient_id, "quantity": 1, "unit": "bó"},
        headers=headers,
    )
    assert dup_item.status_code == 409

    bad_fk_item = await api_client.post(
        f"/api/v1/shopping-lists/{sl_id}/items",
        json={"ingredient_id": 999999, "quantity": 1, "unit": "bó"},
        headers=headers,
    )
    assert bad_fk_item.status_code == 400

    # 6. GET chi tiết -> kiểm tra items và grouped_by_stall
    detail = await api_client.get(f"/api/v1/shopping-lists/{sl_id}", headers=headers)
    assert detail.status_code == 200
    detail_data = detail.json()["data"]
    assert detail_data["total_items"] == 2
    assert len(detail_data["items"]) == 2
    assert ing1.market_stall in detail_data["grouped_by_stall"]

    # 7. PUT sửa mặt hàng -> 200; quantity=null -> 400
    upd_item = await api_client.put(
        f"/api/v1/shopping-lists/{sl_id}/items/{ing2.ingredient_id}",
        json={"quantity": 3.5, "unit": "bó"},
        headers=headers,
    )
    assert upd_item.status_code == 200
    assert upd_item.json()["data"]["quantity"] == 3.5

    bad_upd_item = await api_client.put(
        f"/api/v1/shopping-lists/{sl_id}/items/{ing2.ingredient_id}",
        json={"quantity": None},
        headers=headers,
    )
    assert bad_upd_item.status_code == 400

    # 8. DELETE 1 mặt hàng -> 200; xóa lại -> 404
    del_item = await api_client.delete(
        f"/api/v1/shopping-lists/{sl_id}/items/{ing2.ingredient_id}", headers=headers
    )
    assert del_item.status_code == 200

    del_item_again = await api_client.delete(
        f"/api/v1/shopping-lists/{sl_id}/items/{ing2.ingredient_id}", headers=headers
    )
    assert del_item_again.status_code == 404

    # 9. DELETE cả danh sách -> 200; GET lại -> 404
    del_list = await api_client.delete(
        f"/api/v1/shopping-lists/{sl_id}", headers=headers
    )
    assert del_list.status_code == 200

    after_del = await api_client.get(f"/api/v1/shopping-lists/{sl_id}", headers=headers)
    assert after_del.status_code == 404


@pytest.mark.asyncio
async def test_api_purchase_auto_add_and_accumulate_to_fridge(
    api_client, db_session, temp_users, sample_ingredients
):
    user, headers = await temp_users()
    ing1, ing2 = sample_ingredients[0], sample_ingredients[1]

    # Tạo danh sách 1 có ing1 (200 g) và ing2 (2 quả)
    res1 = await api_client.post(
        "/api/v1/shopping-lists",
        json={
            "list_name": "Đợt 1",
            "items": [
                {"ingredient_id": ing1.ingredient_id, "quantity": 200, "unit": "g"},
                {"ingredient_id": ing2.ingredient_id, "quantity": 2, "unit": "quả"},
            ],
        },
        headers=headers,
    )
    sl1_id = res1.json()["data"]["shopping_list_id"]

    # 1. Đánh dấu đã mua ing1 với auto_add_to_fridge=True -> tạo mới trong tủ lạnh (200 g)
    p1 = await api_client.patch(
        f"/api/v1/shopping-lists/{sl1_id}/items/{ing1.ingredient_id}/purchase",
        json={"is_purchased": True, "auto_add_to_fridge": True},
        headers=headers,
    )
    assert p1.status_code == 200
    assert p1.json()["data"]["is_purchased"] is True
    assert "tự động cộng dồn vào tủ lạnh" in p1.json()["message"]

    fridge_1 = (
        await db_session.execute(
            select(AvailableIngredient).where(
                AvailableIngredient.user_id == user.user_id,
                AvailableIngredient.ingredient_id == ing1.ingredient_id,
            )
        )
    ).scalar_one()
    assert Decimal(fridge_1.quantity) == Decimal("200.00")

    # 2. Gọi lại PATCH is_purchased=True -> không cộng lặp lần 2 và message không báo đã cộng
    p1_again = await api_client.patch(
        f"/api/v1/shopping-lists/{sl1_id}/items/{ing1.ingredient_id}/purchase",
        json={"is_purchased": True, "auto_add_to_fridge": True},
        headers=headers,
    )
    assert p1_again.status_code == 200
    assert "tự động cộng dồn vào tủ lạnh" not in p1_again.json()["message"]
    await db_session.refresh(fridge_1)
    assert Decimal(fridge_1.quantity) == Decimal("200.00")

    # 2b. Bỏ tick (True -> False) rồi tick lại (False -> True) -> KHÔNG cộng đúp vào tủ lạnh
    p1_uncheck = await api_client.patch(
        f"/api/v1/shopping-lists/{sl1_id}/items/{ing1.ingredient_id}/purchase",
        json={"is_purchased": False, "auto_add_to_fridge": True},
        headers=headers,
    )
    assert p1_uncheck.status_code == 200
    assert p1_uncheck.json()["data"]["is_purchased"] is False

    p1_recheck = await api_client.patch(
        f"/api/v1/shopping-lists/{sl1_id}/items/{ing1.ingredient_id}/purchase",
        json={"is_purchased": True, "auto_add_to_fridge": True},
        headers=headers,
    )
    assert p1_recheck.status_code == 200
    assert "tự động cộng dồn vào tủ lạnh" not in p1_recheck.json()["message"]
    await db_session.refresh(fridge_1)
    assert Decimal(fridge_1.quantity) == Decimal("200.00")

    # 3. Tạo danh sách 2 có ing1 cùng đơn vị (khác hoa thường "G") -> cộng dồn thành 350 g
    res2 = await api_client.post(
        "/api/v1/shopping-lists",
        json={
            "list_name": "Đợt 2",
            "items": [
                {"ingredient_id": ing1.ingredient_id, "quantity": 150, "unit": "G"}
            ],
        },
        headers=headers,
    )
    sl2_id = res2.json()["data"]["shopping_list_id"]

    p2 = await api_client.patch(
        f"/api/v1/shopping-lists/{sl2_id}/items/{ing1.ingredient_id}/purchase",
        json={"is_purchased": True, "auto_add_to_fridge": True},
        headers=headers,
    )
    assert p2.status_code == 200
    await db_session.refresh(fridge_1)
    assert Decimal(fridge_1.quantity) == Decimal("350.00")

    # 4. Tủ lạnh đã có ing2 với đơn vị "g", đi chợ mua ing2 đơn vị "quả" -> 400 & rollback
    db_session.add(
        AvailableIngredient(
            user_id=user.user_id,
            ingredient_id=ing2.ingredient_id,
            quantity=Decimal("100.00"),
            unit="g",
        )
    )
    await db_session.commit()

    mismatch = await api_client.patch(
        f"/api/v1/shopping-lists/{sl1_id}/items/{ing2.ingredient_id}/purchase",
        json={"is_purchased": True, "auto_add_to_fridge": True},
        headers=headers,
    )
    assert mismatch.status_code == 400

    # Đảm bảo rollback: ing2 trong list vẫn is_purchased=False
    detail_after = await api_client.get(
        f"/api/v1/shopping-lists/{sl1_id}", headers=headers
    )
    ing2_item = next(
        i
        for i in detail_after.json()["data"]["items"]
        if i["ingredient_id"] == ing2.ingredient_id
    )
    assert ing2_item["is_purchased"] is False


@pytest.mark.asyncio
async def test_api_ownership_isolation_between_users(
    api_client, temp_users, sample_ingredients
):
    _, headers_a = await temp_users()
    _, headers_b = await temp_users()
    ing = sample_ingredients[0]

    created = await api_client.post(
        "/api/v1/shopping-lists",
        json={
            "list_name": "Danh sách của A",
            "items": [{"ingredient_id": ing.ingredient_id, "quantity": 100, "unit": "g"}],
        },
        headers=headers_a,
    )
    sl_id = created.json()["data"]["shopping_list_id"]

    # User B không thấy danh sách của User A
    list_b = await api_client.get("/api/v1/shopping-lists", headers=headers_b)
    assert list_b.status_code == 200
    assert list_b.json()["data"] == []

    # User B bị 403 trên mọi thao tác vào danh sách của User A
    assert (
        await api_client.get(f"/api/v1/shopping-lists/{sl_id}", headers=headers_b)
    ).status_code == 403
    assert (
        await api_client.put(
            f"/api/v1/shopping-lists/{sl_id}",
            json={"list_name": "Hack"},
            headers=headers_b,
        )
    ).status_code == 403
    assert (
        await api_client.patch(
            f"/api/v1/shopping-lists/{sl_id}/items/{ing.ingredient_id}/purchase",
            json={"is_purchased": True},
            headers=headers_b,
        )
    ).status_code == 403
    assert (
        await api_client.delete(f"/api/v1/shopping-lists/{sl_id}", headers=headers_b)
    ).status_code == 403
