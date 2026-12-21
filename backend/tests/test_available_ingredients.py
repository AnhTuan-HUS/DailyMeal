from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, patch
import uuid

import pytest
import pytest_asyncio
from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.core.security import create_access_token
from app.models import AvailableIngredient, Ingredient, User
from app.schemas.available_ingredient import (
    AvailableIngredientCreate,
    AvailableIngredientUpdate,
)
from app.services import available_ingredient_service


# ==============================================================
# 1. UNIT TESTS (SERVICE LOGIC)
# ==============================================================
def test_calculate_expiry_info_cases():
    now = datetime(2026, 12, 19, 12, 0, 0)

    assert available_ingredient_service._calculate_expiry_info(None, now=now) == (
        None,
        False,
    )
    assert available_ingredient_service._calculate_expiry_info(
        now + timedelta(days=5), now=now
    ) == (5, False)
    assert available_ingredient_service._calculate_expiry_info(
        now - timedelta(days=2), now=now
    ) == (-2, True)
    aware_future = datetime(2026, 12, 22, 19, 0, 0, tzinfo=timezone(timedelta(hours=7)))
    assert available_ingredient_service._calculate_expiry_info(
        aware_future, now=now
    ) == (3, False)

    # Cùng ngày VN (hết hạn lúc 08:00 VN, hiện tại 19:00 VN) -> (0, False), không mâu thuẫn
    same_day_earlier = datetime(2026, 12, 19, 1, 0, 0)  # 08:00 VN
    assert available_ingredient_service._calculate_expiry_info(
        same_day_earlier, now=now  # 19:00 VN
    ) == (0, False)

    # Khung 00:00-07:00 giờ VN (18:00 UTC ngày 19 = 01:00 VN ngày 20; hạn 16:00 UTC ngày 19 = 23:00 VN ngày 19)
    now_early_vn = datetime(2026, 12, 19, 18, 0, 0)
    expiry_prev_vn_day = datetime(2026, 12, 19, 16, 0, 0)
    assert available_ingredient_service._calculate_expiry_info(
        expiry_prev_vn_day, now=now_early_vn
    ) == (-1, True)


@pytest.mark.asyncio
async def test_create_integrity_error_rollbacks_and_raises_409():
    db = AsyncMock()
    db.commit = AsyncMock(side_effect=IntegrityError("stmt", {}, Exception("dup")))
    db.rollback = AsyncMock()

    with (
        patch(
            "app.services.available_ingredient_service.available_ingredient_repo.ingredient_exists",
            new=AsyncMock(return_value=True),
        ),
        patch(
            "app.services.available_ingredient_service.available_ingredient_repo.get_by_key",
            new=AsyncMock(return_value=None),
        ),
        patch(
            "app.services.available_ingredient_service.available_ingredient_repo.create_item",
            new=AsyncMock(),
        ),
    ):
        with pytest.raises(HTTPException) as exc:
            await available_ingredient_service.create_available_ingredient(
                db,
                user_id=1,
                payload=AvailableIngredientCreate(
                    ingredient_id=1, quantity=Decimal("100"), unit="g"
                ),
            )

    assert exc.value.status_code == 409
    db.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_update_null_required_field_raises_400():
    db = AsyncMock()
    existing = AvailableIngredient(
        user_id=1, ingredient_id=1, quantity=Decimal("100"), unit="g"
    )

    with patch(
        "app.services.available_ingredient_service.available_ingredient_repo.get_by_key",
        new=AsyncMock(return_value=existing),
    ):
        with pytest.raises(HTTPException) as exc:
            await available_ingredient_service.update_available_ingredient(
                db,
                user_id=1,
                ingredient_id=1,
                payload=AvailableIngredientUpdate(quantity=Decimal("50"), unit=None),
            )

    assert exc.value.status_code == 400
    # Đảm bảo không làm bẩn (dirty) ORM object trong session khi payload có trường null
    assert existing.quantity == Decimal("100")
    assert existing.unit == "g"


# ==============================================================
# 2. INTEGRATION TESTS (API -> SERVICE -> REPO -> POSTGRESQL)
# ==============================================================
@pytest_asyncio.fixture
async def temp_users(db_session):
    """Factory tạo user tạm (role GENERAL_USER=3) và tự dọn sạch sau test."""
    created_ids: list[int] = []

    async def _create() -> tuple[User, dict[str, str]]:
        user = User(
            email=f"test_fridge_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name="Fridge Tester",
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
            code=f"TST{uuid.uuid4().hex[:6].upper()}{idx}",
            ingredient_name=f"Nguyên liệu test {idx}",
            food_group="Nhóm test",
            market_stall="Quầy test",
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
    res = await api_client.get("/api/v1/available-ingredients")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_full_crud_and_filters(api_client, temp_users, sample_ingredients):
    user, headers = await temp_users()
    ing1, ing2 = sample_ingredients[0], sample_ingredients[1]

    # 1. Tạo với ingredient_id không tồn tại -> 400
    bad_fk = await api_client.post(
        "/api/v1/available-ingredients",
        json={"ingredient_id": 999999, "quantity": 100, "unit": "g"},
        headers=headers,
    )
    assert bad_fk.status_code == 400

    # 2. Tạo món 1 có hạn sử dụng (ISO 8601 có múi giờ Z) -> 201
    future_iso = (datetime.now(timezone.utc) + timedelta(days=5)).strftime(
        "%Y-%m-%dT%H:%M:%SZ"
    )
    create_1 = await api_client.post(
        "/api/v1/available-ingredients",
        json={
            "ingredient_id": ing1.ingredient_id,
            "quantity": 300.5,
            "unit": "g",
            "expiry_date": future_iso,
        },
        headers=headers,
    )
    assert create_1.status_code == 201
    data_1 = create_1.json()["data"]
    assert data_1["user_id"] == user.user_id
    assert data_1["ingredient_id"] == ing1.ingredient_id
    assert data_1["ingredient_name"] == ing1.ingredient_name
    assert data_1["quantity"] == 300.5
    assert data_1["is_expired"] is False
    assert data_1["days_until_expiry"] >= 4

    # 3. Tạo trùng (user_id, ingredient_id) -> 409
    dup = await api_client.post(
        "/api/v1/available-ingredients",
        json={"ingredient_id": ing1.ingredient_id, "quantity": 50, "unit": "g"},
        headers=headers,
    )
    assert dup.status_code == 409

    # 4. Tạo món 2 không có hạn sử dụng -> 201
    create_2 = await api_client.post(
        "/api/v1/available-ingredients",
        json={"ingredient_id": ing2.ingredient_id, "quantity": 2, "unit": "quả"},
        headers=headers,
    )
    assert create_2.status_code == 201
    assert create_2.json()["data"]["days_until_expiry"] is None
    assert create_2.json()["data"]["is_expired"] is False

    # 5. GET danh sách -> món có expiry_date đứng trước món expiry_date=None
    list_res = await api_client.get("/api/v1/available-ingredients", headers=headers)
    assert list_res.status_code == 200
    items = list_res.json()["data"]
    assert len(items) == 2
    assert items[0]["ingredient_id"] == ing1.ingredient_id
    assert items[1]["ingredient_id"] == ing2.ingredient_id

    # 6. Lọc theo q và food_group
    filter_res = await api_client.get(
        "/api/v1/available-ingredients",
        params={"q": ing1.ingredient_name, "food_group": ing1.food_group},
        headers=headers,
    )
    assert filter_res.status_code == 200
    filtered_ids = [i["ingredient_id"] for i in filter_res.json()["data"]]
    assert ing1.ingredient_id in filtered_ids

    # 7. GET chi tiết & 404
    detail = await api_client.get(
        f"/api/v1/available-ingredients/{ing1.ingredient_id}", headers=headers
    )
    assert detail.status_code == 200
    assert detail.json()["data"]["ingredient_id"] == ing1.ingredient_id

    not_found = await api_client.get(
        "/api/v1/available-ingredients/999999", headers=headers
    )
    assert not_found.status_code == 404

    # 8. PUT cập nhật số lượng & xóa expiry_date bằng null
    upd = await api_client.put(
        f"/api/v1/available-ingredients/{ing1.ingredient_id}",
        json={"quantity": 150, "unit": "g", "expiry_date": None},
        headers=headers,
    )
    assert upd.status_code == 200
    upd_data = upd.json()["data"]
    assert upd_data["quantity"] == 150.0
    assert upd_data["expiry_date"] is None
    assert upd_data["days_until_expiry"] is None
    assert upd_data["is_expired"] is False

    # 9. PUT gửi quantity=null -> 400
    bad_upd = await api_client.put(
        f"/api/v1/available-ingredients/{ing1.ingredient_id}",
        json={"quantity": None},
        headers=headers,
    )
    assert bad_upd.status_code == 400

    # 10. DELETE -> 200, sau đó GET -> 404
    del_res = await api_client.delete(
        f"/api/v1/available-ingredients/{ing1.ingredient_id}", headers=headers
    )
    assert del_res.status_code == 200

    after_del = await api_client.get(
        f"/api/v1/available-ingredients/{ing1.ingredient_id}", headers=headers
    )
    assert after_del.status_code == 404


@pytest.mark.asyncio
async def test_api_ownership_isolation_between_users(
    api_client, temp_users, sample_ingredients
):
    _, headers_a = await temp_users()
    _, headers_b = await temp_users()
    ing = sample_ingredients[0]

    created = await api_client.post(
        "/api/v1/available-ingredients",
        json={"ingredient_id": ing.ingredient_id, "quantity": 200, "unit": "g"},
        headers=headers_a,
    )
    assert created.status_code == 201

    # User B không thấy đồ trong tủ lạnh của User A
    list_b = await api_client.get("/api/v1/available-ingredients", headers=headers_b)
    assert list_b.status_code == 200
    assert list_b.json()["data"] == []

    # User B không xem / sửa / xóa được đồ của User A
    assert (
        await api_client.get(
            f"/api/v1/available-ingredients/{ing.ingredient_id}", headers=headers_b
        )
    ).status_code == 404
    assert (
        await api_client.put(
            f"/api/v1/available-ingredients/{ing.ingredient_id}",
            json={"quantity": 10},
            headers=headers_b,
        )
    ).status_code == 404
    assert (
        await api_client.delete(
            f"/api/v1/available-ingredients/{ing.ingredient_id}", headers=headers_b
        )
    ).status_code == 404
