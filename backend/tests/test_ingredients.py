import uuid
import pytest
import pytest_asyncio
from sqlalchemy import delete, select

from app.core.security import create_access_token
from app.models import Ingredient, Nutrient, Recipe, RecipeIngredient, User


@pytest_asyncio.fixture
async def temp_user_with_role(db_session):
    """Factory tạo user tạm theo role_id (1=ADMIN, 2=CONTENT_EDITOR, 3=GENERAL_USER)."""
    created_user_ids: list[int] = []

    async def _create(role_id: int) -> tuple[User, str]:
        user = User(
            email=f"test_ing_r{role_id}_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name=f"Ing Tester R{role_id}",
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
async def cleanup_ingredients(db_session):
    """Dọn dẹp các nguyên liệu và công thức tạm tạo trong test."""
    created_recipe_ids: list[int] = []
    created_ingredient_ids: list[int] = []
    try:
        yield {"recipes": created_recipe_ids, "ingredients": created_ingredient_ids}
    finally:
        await db_session.rollback()
        if created_recipe_ids:
            await db_session.execute(
                delete(Recipe).where(Recipe.recipe_id.in_(created_recipe_ids))
            )
        if created_ingredient_ids:
            await db_session.execute(
                delete(Ingredient).where(
                    Ingredient.ingredient_id.in_(created_ingredient_ids)
                )
            )
        await db_session.commit()


def _ingredient_payload(code: str, **overrides) -> dict:
    data = {
        "code": code,
        "ingredient_name": f"Nguyên liệu {code}",
        "food_group": "Rau củ test",
        "market_stall": "Quầy rau củ",
        "waste_rate_percent": 10.0,
        "description": "Mô tả nguyên liệu test",
        "image_url": "https://example.com/ing.jpg",
        "nutrients": [],
    }
    data.update(overrides)
    return data


@pytest.mark.asyncio
async def test_api_ingredients_permissions(
    api_client, temp_user_with_role, cleanup_ingredients
):
    """Chưa đăng nhập -> 401/403, GENERAL_USER -> 403 trên POST/PUT/DELETE."""
    code = f"PERM_{uuid.uuid4().hex[:8].upper()}"
    payload = _ingredient_payload(code)

    res_unauth = await api_client.post("/api/v1/ingredients", json=payload)
    assert res_unauth.status_code in (401, 403)

    _, user_token = await temp_user_with_role(3)
    user_headers = {"Authorization": f"Bearer {user_token}"}

    assert (
        await api_client.post(
            "/api/v1/ingredients", json=payload, headers=user_headers
        )
    ).status_code == 403
    assert (
        await api_client.put(
            "/api/v1/ingredients/1",
            json={"ingredient_name": "Denied"},
            headers=user_headers,
        )
    ).status_code == 403
    assert (
        await api_client.delete("/api/v1/ingredients/1", headers=user_headers)
    ).status_code == 403


@pytest.mark.asyncio
async def test_api_ingredients_full_crud_and_search(
    api_client, db_session, temp_user_with_role, cleanup_ingredients
):
    """CRUD đầy đủ cho nguyên liệu, tìm kiếm, lọc theo food_group, chuẩn hóa code và đồng bộ nutrients."""
    _, editor_token = await temp_user_with_role(2)
    headers = {"Authorization": f"Bearer {editor_token}"}

    nutrient_id = (
        await db_session.execute(select(Nutrient.nutrient_id).limit(1))
    ).scalar_one_or_none()
    nutrients_in = (
        [{"nutrient_id": nutrient_id, "nutrient_amount": "12.5000"}]
        if nutrient_id is not None
        else []
    )

    raw_code = f"  ing_{uuid.uuid4().hex[:8]}  "
    expected_code = raw_code.strip().upper()
    unique_group = f"Nhóm_{uuid.uuid4().hex[:6]}"

    # 1. Tạo mới thành công (201)
    res_create = await api_client.post(
        "/api/v1/ingredients",
        json=_ingredient_payload(
            raw_code,
            ingredient_name="Cà rốt hữu cơ",
            food_group=unique_group,
            nutrients=nutrients_in,
        ),
        headers=headers,
    )
    assert res_create.status_code == 201
    created = res_create.json()["data"]
    ing_id = created["ingredient_id"]
    cleanup_ingredients["ingredients"].append(ing_id)

    assert created["code"] == expected_code
    assert created["ingredient_name"] == "Cà rốt hữu cơ"
    assert created["food_group"] == unique_group
    if nutrient_id is not None:
        assert len(created["nutrients"]) == 1
        assert created["nutrients"][0]["nutrient_id"] == nutrient_id
        assert created["nutrients"][0]["nutrient_amount"] == pytest.approx(12.5)

    # 2. Tạo trùng code -> 409
    res_dup = await api_client.post(
        "/api/v1/ingredients",
        json=_ingredient_payload(expected_code.lower()),
        headers=headers,
    )
    assert res_dup.status_code == 409

    # 3. Xem chi tiết -> 200 & không tồn tại -> 404
    res_get = await api_client.get(f"/api/v1/ingredients/{ing_id}")
    assert res_get.status_code == 200
    assert res_get.json()["data"]["code"] == expected_code

    res_get_404 = await api_client.get("/api/v1/ingredients/999999999")
    assert res_get_404.status_code == 404

    # 4. Danh sách + tìm kiếm theo q và lọc theo food_group
    res_list = await api_client.get(
        "/api/v1/ingredients",
        params={"q": expected_code, "food_group": unique_group, "page": 1, "limit": 10},
    )
    assert res_list.status_code == 200
    body = res_list.json()
    assert body["meta"]["total_items"] == 1
    assert body["data"][0]["ingredient_id"] == ing_id

    # 5. Cập nhật thông tin & xóa sạch danh sách nutrients -> 200
    res_update = await api_client.put(
        f"/api/v1/ingredients/{ing_id}",
        json={
            "ingredient_name": "Cà rốt Đà Lạt",
            "waste_rate_percent": 15.0,
            "nutrients": [],
        },
        headers=headers,
    )
    assert res_update.status_code == 200
    updated = res_update.json()["data"]
    assert updated["ingredient_name"] == "Cà rốt Đà Lạt"
    assert updated["waste_rate_percent"] == pytest.approx(15.0)
    assert updated["nutrients"] == []

    # 6. Xóa thành công -> 200, GET lại -> 404
    res_del = await api_client.delete(
        f"/api/v1/ingredients/{ing_id}", headers=headers
    )
    assert res_del.status_code == 200
    cleanup_ingredients["ingredients"].remove(ing_id)

    assert (await api_client.get(f"/api/v1/ingredients/{ing_id}")).status_code == 404


@pytest.mark.asyncio
async def test_api_ingredients_validation_and_edge_cases(
    api_client, temp_user_with_role, cleanup_ingredients
):
    """Kiểm tra validate URL, trùng/thiếu nutrient_id, update null non-nullable và 404."""
    _, admin_token = await temp_user_with_role(1)
    headers = {"Authorization": f"Bearer {admin_token}"}

    # URL không hợp lệ -> 422
    res_bad_url = await api_client.post(
        "/api/v1/ingredients",
        json=_ingredient_payload(f"URL_{uuid.uuid4().hex[:6]}", image_url="ftp://bad.url"),
        headers=headers,
    )
    assert res_bad_url.status_code == 422

    # Trùng nutrient_id trong cùng payload -> 400
    res_dup_nut = await api_client.post(
        "/api/v1/ingredients",
        json=_ingredient_payload(
            f"DN_{uuid.uuid4().hex[:6]}",
            nutrients=[
                {"nutrient_id": 1, "nutrient_amount": "10.0"},
                {"nutrient_id": 1, "nutrient_amount": "20.0"},
            ],
        ),
        headers=headers,
    )
    assert res_dup_nut.status_code == 400

    # nutrient_id không tồn tại -> 400
    res_missing_nut = await api_client.post(
        "/api/v1/ingredients",
        json=_ingredient_payload(
            f"MN_{uuid.uuid4().hex[:6]}",
            nutrients=[{"nutrient_id": 999999999, "nutrient_amount": "5.0"}],
        ),
        headers=headers,
    )
    assert res_missing_nut.status_code == 400

    # Tạo 2 nguyên liệu để test update null & trùng code
    c1 = f"U1_{uuid.uuid4().hex[:6].upper()}"
    c2 = f"U2_{uuid.uuid4().hex[:6].upper()}"
    r1 = await api_client.post(
        "/api/v1/ingredients", json=_ingredient_payload(c1), headers=headers
    )
    r2 = await api_client.post(
        "/api/v1/ingredients", json=_ingredient_payload(c2), headers=headers
    )
    id1 = r1.json()["data"]["ingredient_id"]
    id2 = r2.json()["data"]["ingredient_id"]
    cleanup_ingredients["ingredients"].extend([id1, id2])

    # Truyền null cho trường bắt buộc -> 400
    res_null = await api_client.put(
        f"/api/v1/ingredients/{id1}",
        json={"ingredient_name": None},
        headers=headers,
    )
    assert res_null.status_code == 400

    # Đổi code sang code của nguyên liệu khác -> 409
    res_dup_code = await api_client.put(
        f"/api/v1/ingredients/{id1}",
        json={"code": c2},
        headers=headers,
    )
    assert res_dup_code.status_code == 409

    # Update / Delete ID không tồn tại -> 404
    assert (
        await api_client.put(
            "/api/v1/ingredients/999999999",
            json={"ingredient_name": "Ghost"},
            headers=headers,
        )
    ).status_code == 404
    assert (
        await api_client.delete("/api/v1/ingredients/999999999", headers=headers)
    ).status_code == 404


@pytest.mark.asyncio
async def test_api_delete_ingredient_in_use_returns_409(
    api_client, db_session, temp_user_with_role, cleanup_ingredients
):
    """Không cho xóa nguyên liệu đang được dùng trong công thức -> 409."""
    _, admin_token = await temp_user_with_role(1)
    headers = {"Authorization": f"Bearer {admin_token}"}

    ing = Ingredient(
        code=f"USED_{uuid.uuid4().hex[:8].upper()}",
        ingredient_name="Nguyên liệu đang dùng",
        food_group="Thịt",
        market_stall="Quầy thịt",
        waste_rate_percent=0.0,
    )
    db_session.add(ing)
    await db_session.flush()
    cleanup_ingredients["ingredients"].append(ing.ingredient_id)

    recipe = Recipe(
        recipe_name=f"Món test khóa ngoại {uuid.uuid4().hex[:6]}",
        instructions="Nấu chín",
        cooking_time=15,
        servings=1,
        dish_type_id=1,
        cooking_method_id=1,
    )
    db_session.add(recipe)
    await db_session.flush()
    cleanup_ingredients["recipes"].append(recipe.recipe_id)

    db_session.add(
        RecipeIngredient(
            recipe_id=recipe.recipe_id,
            ingredient_id=ing.ingredient_id,
            quantity=100,
            unit="g",
        )
    )
    await db_session.commit()

    res_del = await api_client.delete(
        f"/api/v1/ingredients/{ing.ingredient_id}", headers=headers
    )
    assert res_del.status_code == 409
