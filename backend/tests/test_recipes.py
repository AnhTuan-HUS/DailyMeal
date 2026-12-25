import uuid
import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.security import create_access_token
from app.models import Ingredient, Recipe, User


@pytest_asyncio.fixture
async def temp_user_with_role(db_session):
    """Factory tạo user tạm theo role_id (1=ADMIN, 2=CONTENT_EDITOR, 3=GENERAL_USER)."""
    created_user_ids: list[int] = []

    async def _create(role_id: int) -> tuple[User, str]:
        user = User(
            email=f"test_rec_r{role_id}_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name=f"Recipe Tester R{role_id}",
            role_id=role_id,
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)
        created_user_ids.append(user.user_id)
        token = create_access_token({"sub": str(user.user_id), "email": user.email})
        return user, token

    try:
        yield _create
    finally:
        if created_user_ids:
            await db_session.rollback()
            await db_session.execute(
                delete(User).where(User.user_id.in_(created_user_ids))
            )
            await db_session.commit()


@pytest_asyncio.fixture
async def temp_ingredient(db_session):
    """Tạo 1 nguyên liệu tạm để gắn vào công thức khi test CRUD."""
    ing = Ingredient(
        code=f"REC_{uuid.uuid4().hex[:8].upper()}",
        ingredient_name="Thịt ba chỉ test",
        food_group="Thịt",
        market_stall="Quầy thịt",
        waste_rate_percent=0.0,
    )
    db_session.add(ing)
    await db_session.commit()
    await db_session.refresh(ing)
    ing_id = ing.ingredient_id
    try:
        yield ing
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(Ingredient).where(Ingredient.ingredient_id == ing_id)
        )
        await db_session.commit()


@pytest_asyncio.fixture
async def cleanup_recipes(db_session):
    """Dọn dẹp các công thức tạm tạo trong test."""
    created_ids: list[int] = []
    try:
        yield created_ids
    finally:
        if created_ids:
            await db_session.rollback()
            await db_session.execute(
                delete(Recipe).where(Recipe.recipe_id.in_(created_ids))
            )
            await db_session.commit()


def _recipe_payload(name: str, **overrides) -> dict:
    data = {
        "recipe_name": name,
        "description": "Món ăn ngon chuẩn vị nhà làm",
        "instructions": "Ướp gia vị và kho nhỏ lửa",
        "cooking_time": 30,
        "servings": 2,
        "image_url": "https://example.com/recipe.jpg",
        "source_url": "https://example.com/source",
        "dish_type_id": 1,
        "cooking_method_id": 1,
        "ingredients": [],
        "steps": [],
    }
    data.update(overrides)
    return data


@pytest.mark.asyncio
async def test_api_recipes_permissions(api_client, temp_user_with_role):
    """Chưa đăng nhập -> 401/403, GENERAL_USER -> 403 trên POST/PUT/DELETE."""
    payload = _recipe_payload(f"Món quyền {uuid.uuid4().hex[:6]}")

    assert (await api_client.post("/api/v1/recipes", json=payload)).status_code in (
        401,
        403,
    )

    _, user_token = await temp_user_with_role(3)
    user_headers = {"Authorization": f"Bearer {user_token}"}

    assert (
        await api_client.post("/api/v1/recipes", json=payload, headers=user_headers)
    ).status_code == 403
    assert (
        await api_client.put(
            "/api/v1/recipes/1",
            json={"recipe_name": "Denied"},
            headers=user_headers,
        )
    ).status_code == 403
    assert (
        await api_client.delete("/api/v1/recipes/1", headers=user_headers)
    ).status_code == 403


@pytest.mark.asyncio
async def test_api_recipes_full_crud_and_filters(
    api_client, temp_user_with_role, temp_ingredient, cleanup_recipes
):
    """CRUD đầy đủ cho công thức kèm nguyên liệu, các bước (tự sắp xếp), tìm kiếm và bộ lọc."""
    _, editor_token = await temp_user_with_role(2)
    headers = {"Authorization": f"Bearer {editor_token}"}

    unique_name = f"Thịt kho tiêu {uuid.uuid4().hex[:8]}"
    updated_name = f"Thịt kho trứng {uuid.uuid4().hex[:8]}"

    # 1. Tạo mới (truyền steps ngược thứ tự 2 -> 1 để kiểm tra output tự sort)
    res_create = await api_client.post(
        "/api/v1/recipes",
        json=_recipe_payload(
            unique_name,
            cooking_time=35,
            ingredients=[
                {
                    "ingredient_id": temp_ingredient.ingredient_id,
                    "quantity": "250.00",
                    "unit": "g",
                }
            ],
            steps=[
                {"step_number": 2, "instruction_text": "Kho nhỏ lửa 25 phút"},
                {"step_number": 1, "instruction_text": "Thái miếng và ướp tiêu"},
            ],
        ),
        headers=headers,
    )
    assert res_create.status_code == 201
    created = res_create.json()["data"]
    recipe_id = created["recipe_id"]
    cleanup_recipes.append(recipe_id)

    assert created["recipe_name"] == unique_name
    assert created["dish_type"]["dish_type_id"] == 1
    assert created["cooking_method"]["cooking_method_id"] == 1
    assert len(created["ingredients"]) == 1
    assert created["ingredients"][0]["ingredient_id"] == temp_ingredient.ingredient_id
    assert [s["step_number"] for s in created["steps"]] == [1, 2]

    # 2. Xem chi tiết -> 200 & không tồn tại -> 404
    res_get = await api_client.get(f"/api/v1/recipes/{recipe_id}")
    assert res_get.status_code == 200
    assert res_get.json()["data"]["recipe_id"] == recipe_id
    assert (await api_client.get("/api/v1/recipes/999999999")).status_code == 404

    # 3. Danh sách + lọc theo q, dish_type_id, cooking_method_id, max_cook_time
    res_match = await api_client.get(
        "/api/v1/recipes",
        params={
            "q": unique_name,
            "dish_type_id": 1,
            "cooking_method_id": 1,
            "max_cook_time": 40,
            "page": 1,
            "limit": 10,
        },
    )
    assert res_match.status_code == 200
    assert res_match.json()["meta"]["total_items"] == 1
    assert res_match.json()["data"][0]["recipe_id"] == recipe_id

    res_too_fast = await api_client.get(
        "/api/v1/recipes",
        params={"q": unique_name, "max_cook_time": 10},
    )
    assert res_too_fast.status_code == 200
    assert res_too_fast.json()["meta"]["total_items"] == 0

    # 4. Cập nhật tên, thời gian và thay thế toàn bộ ingredients / steps -> 200
    res_upd = await api_client.put(
        f"/api/v1/recipes/{recipe_id}",
        json={
            "recipe_name": updated_name,
            "cooking_time": 45,
            "ingredients": [],
            "steps": [{"step_number": 1, "instruction_text": "Kho cùng trứng cút"}],
        },
        headers=headers,
    )
    assert res_upd.status_code == 200
    updated = res_upd.json()["data"]
    assert updated["recipe_name"] == updated_name
    assert updated["cooking_time"] == 45
    assert updated["ingredients"] == []
    assert len(updated["steps"]) == 1
    assert updated["steps"][0]["instruction_text"] == "Kho cùng trứng cút"

    # 5. Xóa thành công -> 200, GET lại -> 404
    res_del = await api_client.delete(
        f"/api/v1/recipes/{recipe_id}", headers=headers
    )
    assert res_del.status_code == 200
    cleanup_recipes.remove(recipe_id)
    assert (await api_client.get(f"/api/v1/recipes/{recipe_id}")).status_code == 404


@pytest.mark.asyncio
async def test_api_recipes_validation_and_edge_cases(
    api_client, temp_user_with_role, temp_ingredient, cleanup_recipes
):
    """Kiểm tra FK không tồn tại, trùng ingredient_id/step_number, URL sai, null non-nullable và 404."""
    _, admin_token = await temp_user_with_role(1)
    headers = {"Authorization": f"Bearer {admin_token}"}

    # dish_type_id / cooking_method_id không tồn tại -> 400
    assert (
        await api_client.post(
            "/api/v1/recipes",
            json=_recipe_payload("Bad DT", dish_type_id=999999999),
            headers=headers,
        )
    ).status_code == 400
    assert (
        await api_client.post(
            "/api/v1/recipes",
            json=_recipe_payload("Bad CM", cooking_method_id=999999999),
            headers=headers,
        )
    ).status_code == 400

    # Trùng ingredient_id -> 400
    assert (
        await api_client.post(
            "/api/v1/recipes",
            json=_recipe_payload(
                "Dup Ing",
                ingredients=[
                    {"ingredient_id": temp_ingredient.ingredient_id, "quantity": "10", "unit": "g"},
                    {"ingredient_id": temp_ingredient.ingredient_id, "quantity": "20", "unit": "g"},
                ],
            ),
            headers=headers,
        )
    ).status_code == 400

    # ingredient_id không tồn tại -> 400
    assert (
        await api_client.post(
            "/api/v1/recipes",
            json=_recipe_payload(
                "Missing Ing",
                ingredients=[{"ingredient_id": 999999999, "quantity": "10", "unit": "g"}],
            ),
            headers=headers,
        )
    ).status_code == 400

    # Trùng step_number -> 400
    assert (
        await api_client.post(
            "/api/v1/recipes",
            json=_recipe_payload(
                "Dup Step",
                steps=[
                    {"step_number": 1, "instruction_text": "Bước A"},
                    {"step_number": 1, "instruction_text": "Bước B"},
                ],
            ),
            headers=headers,
        )
    ).status_code == 400

    # URL không hợp lệ -> 422
    assert (
        await api_client.post(
            "/api/v1/recipes",
            json=_recipe_payload("Bad URL", image_url="not-a-url"),
            headers=headers,
        )
    ).status_code == 422

    # Tạo 1 recipe để test PUT null cho trường bắt buộc -> 400
    res_create = await api_client.post(
        "/api/v1/recipes",
        json=_recipe_payload(f"Null Check {uuid.uuid4().hex[:6]}"),
        headers=headers,
    )
    assert res_create.status_code == 201
    rid = res_create.json()["data"]["recipe_id"]
    cleanup_recipes.append(rid)

    assert (
        await api_client.put(
            f"/api/v1/recipes/{rid}",
            json={"recipe_name": None},
            headers=headers,
        )
    ).status_code == 400

    # PUT / DELETE ID không tồn tại -> 404
    assert (
        await api_client.put(
            "/api/v1/recipes/999999999",
            json={"recipe_name": "Ghost"},
            headers=headers,
        )
    ).status_code == 404
    assert (
        await api_client.delete("/api/v1/recipes/999999999", headers=headers)
    ).status_code == 404
