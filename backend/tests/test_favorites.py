import uuid
import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.security import create_access_token
from app.models import Recipe, User, FavoriteRecipe


@pytest_asyncio.fixture
async def temp_users(db_session):
    """Factory tạo user tạm để test phân tách yêu thích giữa các tài khoản."""
    created_ids: list[int] = []

    async def _create() -> tuple[int, dict]:
        user = User(
            email=f"test_fav_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name="Fav Tester",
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
                delete(FavoriteRecipe).where(
                    FavoriteRecipe.user_id.in_(created_ids)
                )
            )
            await db_session.execute(delete(User).where(User.user_id.in_(created_ids)))
            await db_session.commit()


@pytest_asyncio.fixture
async def temp_recipes(db_session):
    """Tạo 2 công thức tạm để test thêm/liệt kê/phân trang/xóa yêu thích."""
    r1 = Recipe(
        recipe_name=f"Món yêu thích 1 {uuid.uuid4().hex[:6]}",
        instructions="Nấu món 1",
        cooking_time=15,
        servings=1,
        dish_type_id=1,
        cooking_method_id=1,
    )
    r2 = Recipe(
        recipe_name=f"Món yêu thích 2 {uuid.uuid4().hex[:6]}",
        instructions="Nấu món 2",
        cooking_time=20,
        servings=2,
        dish_type_id=1,
        cooking_method_id=1,
    )
    db_session.add_all([r1, r2])
    await db_session.commit()
    await db_session.refresh(r1)
    await db_session.refresh(r2)
    ids = [r1.recipe_id, r2.recipe_id]
    try:
        yield ids
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(FavoriteRecipe).where(FavoriteRecipe.recipe_id.in_(ids))
        )
        await db_session.execute(delete(Recipe).where(Recipe.recipe_id.in_(ids)))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_favorites_requires_authentication(api_client):
    """Tất cả endpoint favorites đều yêu cầu đăng nhập."""
    assert (await api_client.get("/api/v1/favorites")).status_code in (401, 403)
    assert (await api_client.post("/api/v1/favorites/1")).status_code in (401, 403)
    assert (await api_client.delete("/api/v1/favorites/1")).status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_favorites_lifecycle_and_pagination(
    api_client, temp_users, temp_recipes
):
    """Thêm, trùng -> 409, phân trang, xóa và xóa lại -> 404."""
    _, headers = await temp_users()
    r1_id, r2_id = temp_recipes

    # Ban đầu danh sách trống
    res_empty = await api_client.get("/api/v1/favorites", headers=headers)
    assert res_empty.status_code == 200
    assert res_empty.json()["data"] == []
    assert res_empty.json()["meta"]["total_items"] == 0

    # Thêm món 1 -> 201
    res_add1 = await api_client.post(f"/api/v1/favorites/{r1_id}", headers=headers)
    assert res_add1.status_code == 201
    body1 = res_add1.json()["data"]
    assert body1["recipe_id"] == r1_id
    assert body1["recipe"]["recipe_id"] == r1_id

    # Thêm trùng món 1 -> 409
    res_dup = await api_client.post(f"/api/v1/favorites/{r1_id}", headers=headers)
    assert res_dup.status_code == 409

    # Thêm món không tồn tại -> 404
    res_missing = await api_client.post("/api/v1/favorites/999999999", headers=headers)
    assert res_missing.status_code == 404

    # Thêm món 2 -> phân trang limit=1 trả 2 trang
    assert (
        await api_client.post(f"/api/v1/favorites/{r2_id}", headers=headers)
    ).status_code == 201

    res_p1 = await api_client.get(
        "/api/v1/favorites", params={"page": 1, "limit": 1}, headers=headers
    )
    assert res_p1.status_code == 200
    assert res_p1.json()["meta"]["total_items"] == 2
    assert res_p1.json()["meta"]["total_pages"] == 2
    assert len(res_p1.json()["data"]) == 1

    # Xóa món 1 -> 200; xóa lần nữa -> 404
    assert (
        await api_client.delete(f"/api/v1/favorites/{r1_id}", headers=headers)
    ).status_code == 200
    assert (
        await api_client.delete(f"/api/v1/favorites/{r1_id}", headers=headers)
    ).status_code == 404

    res_after = await api_client.get("/api/v1/favorites", headers=headers)
    assert res_after.json()["meta"]["total_items"] == 1
    assert res_after.json()["data"][0]["recipe_id"] == r2_id


@pytest.mark.asyncio
async def test_api_favorites_isolated_between_users(
    api_client, temp_users, temp_recipes
):
    """Danh sách yêu thích tách biệt giữa các user."""
    _, headers_a = await temp_users()
    _, headers_b = await temp_users()
    r1_id = temp_recipes[0]

    assert (
        await api_client.post(f"/api/v1/favorites/{r1_id}", headers=headers_a)
    ).status_code == 201

    # User B không thấy món của User A và không xóa được
    res_b = await api_client.get("/api/v1/favorites", headers=headers_b)
    assert res_b.status_code == 200
    assert res_b.json()["data"] == []

    assert (
        await api_client.delete(f"/api/v1/favorites/{r1_id}", headers=headers_b)
    ).status_code == 404
