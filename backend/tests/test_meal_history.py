from datetime import date, datetime, timedelta, timezone
import uuid

import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.security import create_access_token
from app.models import MealHistory, MealHistoryRecipe, Recipe, User


@pytest_asyncio.fixture
async def temp_users(db_session):
    """Factory tạo user tạm để test phân tách lịch sử bữa ăn giữa các tài khoản."""
    created_ids: list[int] = []

    async def _create() -> tuple[int, dict]:
        user = User(
            email=f"test_mh_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name="Meal History Tester",
            role_id=3,
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)
        uid = user.user_id
        created_ids.append(uid)
        token = create_access_token({"sub": str(uid), "email": user.email})
        return uid, {"Authorization": f"Bearer {token}"}

    try:
        yield _create
    finally:
        if created_ids:
            await db_session.rollback()
            await db_session.execute(
                delete(MealHistory).where(MealHistory.user_id.in_(created_ids))
            )
            await db_session.execute(delete(User).where(User.user_id.in_(created_ids)))
            await db_session.commit()


@pytest_asyncio.fixture
async def temp_recipes(db_session):
    """Tạo 2 công thức tạm phục vụ test lịch sử bữa ăn."""
    suffix = uuid.uuid4().hex[:6]
    r1 = Recipe(
        recipe_name=f"Thịt kho tàu {suffix}",
        instructions="Kho thịt",
        cooking_time=45,
        servings=1,
        dish_type_id=1,
        cooking_method_id=1,
    )
    r2 = Recipe(
        recipe_name=f"Canh chua cá lóc {suffix}",
        instructions="Nấu canh chua",
        cooking_time=25,
        servings=1,
        dish_type_id=2,
        cooking_method_id=1,
    )
    db_session.add_all([r1, r2])
    await db_session.commit()
    await db_session.refresh(r1)
    await db_session.refresh(r2)
    ids = [r1.recipe_id, r2.recipe_id]
    try:
        yield (r1, r2)
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(MealHistoryRecipe).where(MealHistoryRecipe.recipe_id.in_(ids))
        )
        await db_session.execute(delete(Recipe).where(Recipe.recipe_id.in_(ids)))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_meal_history_requires_auth(api_client):
    """Mọi endpoint meal-history đều yêu cầu đăng nhập."""
    assert (await api_client.get("/api/v1/meal-history")).status_code in (401, 403)
    assert (
        await api_client.post(
            "/api/v1/meal-history",
            json={"meal_name": "Bữa tối", "recipe_ids": [1]},
        )
    ).status_code in (401, 403)
    assert (await api_client.delete("/api/v1/meal-history/1")).status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_meal_history_create_idempotent_list_filter_delete(
    api_client, temp_users, temp_recipes
):
    """Test đầy đủ vòng đời: empty -> create (201) -> idempotent (200) -> filter -> delete (200/404)."""
    _, headers_a = await temp_users()
    _, headers_b = await temp_users()
    r1, r2 = temp_recipes

    # 1. Ban đầu rỗng
    res_empty = await api_client.get("/api/v1/meal-history", headers=headers_a)
    assert res_empty.status_code == 200
    body_empty = res_empty.json()
    assert body_empty["data"] == []
    assert body_empty["meta"]["total_items"] == 0

    # 2. Tạo mới bữa ăn ngày hôm qua (có ID trùng để kiểm tra tự khử trùng)
    yesterday = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1)
    cooked_str = yesterday.replace(hour=19, minute=0, second=0, microsecond=0).isoformat()
    payload = {
        "meal_name": "Bữa tối hôm qua",
        "cooked_at": cooked_str,
        "recipe_ids": [r1.recipe_id, r2.recipe_id, r1.recipe_id],
    }
    res_create = await api_client.post(
        "/api/v1/meal-history", json=payload, headers=headers_a
    )
    assert res_create.status_code == 201
    created_data = res_create.json()["data"]
    history_id = created_data["history_id"]
    assert created_data["meal_name"] == "Bữa tối hôm qua"
    assert len(created_data["recipes"]) == 2
    assert {r["recipe_id"] for r in created_data["recipes"]} == {
        r1.recipe_id,
        r2.recipe_id,
    }
    assert isinstance(created_data["total_kcal"], (int, float))
    assert isinstance(created_data["estimated_cost"], (int, float))

    # 3. Gọi lại cùng ngày + cùng meal_name + cùng tập recipe_ids (đảo thứ tự) -> 200 OK, không nhân đôi
    res_idem = await api_client.post(
        "/api/v1/meal-history",
        json={
            "meal_name": "Bữa tối hôm qua",
            "cooked_at": cooked_str,
            "recipe_ids": [r2.recipe_id, r1.recipe_id],
        },
        headers=headers_a,
    )
    assert res_idem.status_code == 200
    assert res_idem.json()["data"]["history_id"] == history_id

    # 4. Tạo thêm bữa ăn cũ hơn (10 ngày trước) để test filter days / from_date / to_date / q
    ten_days_ago = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=10)
    res_old = await api_client.post(
        "/api/v1/meal-history",
        json={
            "meal_name": "Bữa trưa tuần trước",
            "cooked_at": ten_days_ago.replace(hour=12, minute=0, second=0, microsecond=0).isoformat(),
            "recipe_ids": [r1.recipe_id],
        },
        headers=headers_a,
    )
    assert res_old.status_code == 201
    old_id = res_old.json()["data"]["history_id"]

    # Lọc days=5 chỉ thấy bữa hôm qua
    res_days = await api_client.get(
        "/api/v1/meal-history", params={"days": 5}, headers=headers_a
    )
    assert res_days.status_code == 200
    assert [item["history_id"] for item in res_days.json()["data"]] == [history_id]

    # Lọc from_date / to_date (bỏ qua days)
    target_old_date = ten_days_ago.date().isoformat()
    res_range = await api_client.get(
        "/api/v1/meal-history",
        params={"days": 1, "from_date": target_old_date, "to_date": target_old_date},
        headers=headers_a,
    )
    assert res_range.status_code == 200
    assert [item["history_id"] for item in res_range.json()["data"]] == [old_id]

    # Tìm theo tên món (recipe_name)
    res_q = await api_client.get(
        "/api/v1/meal-history",
        params={"q": "Canh chua cá lóc"},
        headers=headers_a,
    )
    assert res_q.status_code == 200
    assert [item["history_id"] for item in res_q.json()["data"]] == [history_id]

    # Phân trang & sắp xếp cooked_at DESC
    res_page = await api_client.get(
        "/api/v1/meal-history",
        params={"page": 1, "limit": 1},
        headers=headers_a,
    )
    assert res_page.status_code == 200
    assert res_page.json()["meta"]["total_items"] == 2
    assert res_page.json()["meta"]["total_pages"] == 2
    assert res_page.json()["data"][0]["history_id"] == history_id

    # User B không thấy và không xóa được lịch sử của User A
    res_b_list = await api_client.get("/api/v1/meal-history", headers=headers_b)
    assert res_b_list.status_code == 200
    assert res_b_list.json()["data"] == []

    res_b_del = await api_client.delete(
        f"/api/v1/meal-history/{history_id}", headers=headers_b
    )
    assert res_b_del.status_code == 404

    # User A xóa thành công -> 200, xóa lại -> 404
    res_del = await api_client.delete(
        f"/api/v1/meal-history/{history_id}", headers=headers_a
    )
    assert res_del.status_code == 200
    assert res_del.json()["data"] is None

    res_del_again = await api_client.delete(
        f"/api/v1/meal-history/{history_id}", headers=headers_a
    )
    assert res_del_again.status_code == 404


@pytest.mark.asyncio
async def test_api_meal_history_validation_errors(api_client, temp_users, temp_recipes):
    """Kiểm tra lỗi 422 (recipe_ids rỗng, cooked_at tương lai) và 404 (recipe_id không tồn tại)."""
    _, headers = await temp_users()
    r1, _ = temp_recipes

    # recipe_ids rỗng -> 422
    res_empty_ids = await api_client.post(
        "/api/v1/meal-history",
        json={"meal_name": "Bữa sáng", "recipe_ids": []},
        headers=headers,
    )
    assert res_empty_ids.status_code == 422

    # cooked_at ở ngày tương lai -> 422
    future_dt = (date.today() + timedelta(days=2)).isoformat() + "T12:00:00"
    res_future = await api_client.post(
        "/api/v1/meal-history",
        json={"meal_name": "Bữa tương lai", "cooked_at": future_dt, "recipe_ids": [r1.recipe_id]},
        headers=headers,
    )
    assert res_future.status_code == 422

    # recipe_id không tồn tại -> 404
    res_missing = await api_client.post(
        "/api/v1/meal-history",
        json={"meal_name": "Bữa lỗi", "recipe_ids": [999999999]},
        headers=headers,
    )
    assert res_missing.status_code == 404
