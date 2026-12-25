from unittest.mock import AsyncMock, patch
import uuid
import pytest
import pytest_asyncio
from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.core.security import create_access_token
from app.models import DishType, Recipe, User
from app.schemas.dish_type import DishTypeCreate, DishTypeUpdate
from app.services import dish_type_service


def _make_dish_type(dish_type_id: int = 1, name: str = "Món mặn") -> DishType:
    dt = DishType(dish_type_name=name)
    dt.dish_type_id = dish_type_id
    return dt


def _make_mock_db() -> AsyncMock:
    db = AsyncMock()
    db.commit = AsyncMock()
    db.rollback = AsyncMock()
    db.refresh = AsyncMock()
    return db


@pytest.mark.asyncio
async def test_create_dish_type_success():
    db = _make_mock_db()

    async def _fake_create(_db, obj):
        obj.dish_type_id = 10
        return obj

    with (
        patch("app.services.dish_type_service.dish_type_repo.exists_by_name", new=AsyncMock(return_value=False)),
        patch("app.services.dish_type_service.dish_type_repo.create_dish_type", new=AsyncMock(side_effect=_fake_create)),
    ):
        result = await dish_type_service.create_dish_type(
            db, DishTypeCreate(dish_type_name="  Món nướng  ")
        )

    assert result.dish_type_id == 10
    assert result.dish_type_name == "Món nướng"
    db.commit.assert_awaited_once()
    db.refresh.assert_awaited_once()


@pytest.mark.asyncio
async def test_create_dish_type_duplicate_raises_409():
    db = _make_mock_db()
    with patch("app.services.dish_type_service.dish_type_repo.exists_by_name", new=AsyncMock(return_value=True)):
        with pytest.raises(HTTPException) as exc:
            await dish_type_service.create_dish_type(
                db, DishTypeCreate(dish_type_name="Món mặn")
            )
    assert exc.value.status_code == 409
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_create_dish_type_integrity_error_rollbacks():
    db = _make_mock_db()
    db.commit = AsyncMock(side_effect=IntegrityError("stmt", {}, Exception("dup")))

    with (
        patch("app.services.dish_type_service.dish_type_repo.exists_by_name", new=AsyncMock(return_value=False)),
        patch("app.services.dish_type_service.dish_type_repo.create_dish_type", new=AsyncMock()),
    ):
        with pytest.raises(HTTPException) as exc:
            await dish_type_service.create_dish_type(
                db, DishTypeCreate(dish_type_name="Món hấp")
            )

    assert exc.value.status_code == 409
    db.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_list_dish_types_returns_mapped_list():
    db = _make_mock_db()
    items = [_make_dish_type(1, "Món mặn"), _make_dish_type(2, "Món canh")]

    with patch("app.services.dish_type_service.dish_type_repo.list_all", new=AsyncMock(return_value=items)) as mock_list:
        result = await dish_type_service.list_dish_types(db, q="món")

    mock_list.assert_awaited_once_with(db, q="món")
    assert len(result) == 2
    assert result[0].dish_type_name == "Món mặn"
    assert result[1].dish_type_id == 2


@pytest.mark.asyncio
async def test_get_dish_type_not_found_raises_404():
    db = _make_mock_db()
    with patch("app.services.dish_type_service.dish_type_repo.get_by_id", new=AsyncMock(return_value=None)):
        with pytest.raises(HTTPException) as exc:
            await dish_type_service.get_dish_type(db, 999)
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_update_dish_type_success():
    db = _make_mock_db()
    existing = _make_dish_type(1, "Món mặn")

    with (
        patch("app.services.dish_type_service.dish_type_repo.get_by_id", new=AsyncMock(return_value=existing)),
        patch("app.services.dish_type_service.dish_type_repo.exists_by_name", new=AsyncMock(return_value=False)),
    ):
        result = await dish_type_service.update_dish_type(
            db, 1, DishTypeUpdate(dish_type_name="Món kho")
        )

    assert result.dish_type_name == "Món kho"
    db.commit.assert_awaited_once()
    db.refresh.assert_awaited_once_with(existing)


@pytest.mark.asyncio
async def test_update_dish_type_null_name_raises_400():
    db = _make_mock_db()
    existing = _make_dish_type(1, "Món mặn")

    with patch("app.services.dish_type_service.dish_type_repo.get_by_id", new=AsyncMock(return_value=existing)):
        with pytest.raises(HTTPException) as exc:
            await dish_type_service.update_dish_type(
                db, 1, DishTypeUpdate(dish_type_name=None)
            )
    assert exc.value.status_code == 400


@pytest.mark.asyncio
async def test_update_dish_type_duplicate_raises_409():
    db = _make_mock_db()
    existing = _make_dish_type(1, "Món mặn")

    with (
        patch("app.services.dish_type_service.dish_type_repo.get_by_id", new=AsyncMock(return_value=existing)),
        patch("app.services.dish_type_service.dish_type_repo.exists_by_name", new=AsyncMock(return_value=True)),
    ):
        with pytest.raises(HTTPException) as exc:
            await dish_type_service.update_dish_type(
                db, 1, DishTypeUpdate(dish_type_name="Món canh")
            )
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_delete_dish_type_in_use_raises_409():
    db = _make_mock_db()
    existing = _make_dish_type(1, "Món mặn")

    with (
        patch("app.services.dish_type_service.dish_type_repo.get_by_id", new=AsyncMock(return_value=existing)),
        patch("app.services.dish_type_service.dish_type_repo.is_used_in_any_recipe", new=AsyncMock(return_value=True)),
    ):
        with pytest.raises(HTTPException) as exc:
            await dish_type_service.delete_dish_type(db, 1)
    assert exc.value.status_code == 409
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_delete_dish_type_success():
    db = _make_mock_db()
    existing = _make_dish_type(1, "Món tráng miệng")

    with (
        patch("app.services.dish_type_service.dish_type_repo.get_by_id", new=AsyncMock(return_value=existing)),
        patch("app.services.dish_type_service.dish_type_repo.is_used_in_any_recipe", new=AsyncMock(return_value=False)),
        patch("app.services.dish_type_service.dish_type_repo.delete_dish_type", new=AsyncMock()) as mock_del,
    ):
        await dish_type_service.delete_dish_type(db, 1)

    mock_del.assert_awaited_once_with(db, existing)
    db.commit.assert_awaited_once()


# ==============================================================
# 2. INTEGRATION TESTS (API -> SERVICE -> REPO -> POSTGRESQL)
# ==============================================================
@pytest_asyncio.fixture
async def cleanup_dish_types(db_session):
    """Dọn dẹp các dish_type tạm được tạo trong quá trình test integration."""
    created_ids: list[int] = []
    try:
        yield created_ids
    finally:
        if created_ids:
            await db_session.rollback()
            await db_session.execute(
                delete(DishType).where(DishType.dish_type_id.in_(created_ids))
            )
            await db_session.commit()


@pytest_asyncio.fixture
async def temp_user_with_role(db_session):
    """Factory tạo user tạm theo role_id (1=ADMIN, 2=CONTENT_EDITOR, 3=GENERAL_USER)."""
    created_user_ids: list[int] = []

    async def _create(role_id: int) -> tuple[User, str]:
        user = User(
            email=f"test_dt_r{role_id}_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name=f"Tester R{role_id}",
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


@pytest.mark.asyncio
async def test_api_list_and_search_dish_types(api_client):
    res = await api_client.get("/api/v1/dish-types")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert isinstance(body["data"], list)
    assert len(body["data"]) >= 1

    first_name = body["data"][0]["dish_type_name"]
    search_res = await api_client.get("/api/v1/dish-types", params={"q": first_name})
    assert search_res.status_code == 200
    names = [item["dish_type_name"] for item in search_res.json()["data"]]
    assert first_name in names


@pytest.mark.asyncio
async def test_api_get_dish_type_detail_and_404(api_client):
    res = await api_client.get("/api/v1/dish-types/1")
    assert res.status_code == 200
    assert res.json()["data"]["dish_type_id"] == 1

    res_404 = await api_client.get("/api/v1/dish-types/999999")
    assert res_404.status_code == 404


@pytest.mark.asyncio
async def test_api_dish_type_full_crud_and_permissions(
    api_client, temp_user_with_role, cleanup_dish_types
):
    unique_name = f"test_dish_type_{uuid.uuid4().hex[:8]}"
    updated_name = f"test_dish_type_upd_{uuid.uuid4().hex[:8]}"

    # 1. Không có token -> bị chặn
    unauth = await api_client.post("/api/v1/dish-types", json={"dish_type_name": unique_name})
    assert unauth.status_code in (401, 403)

    # 2. GENERAL_USER -> 403
    _, general_token = await temp_user_with_role(3)
    forbidden = await api_client.post(
        "/api/v1/dish-types",
        json={"dish_type_name": unique_name},
        headers={"Authorization": f"Bearer {general_token}"},
    )
    assert forbidden.status_code == 403

    # 3. CONTENT_EDITOR -> tạo mới thành công (201)
    _, editor_token = await temp_user_with_role(2)
    headers = {"Authorization": f"Bearer {editor_token}"}

    created = await api_client.post(
        "/api/v1/dish-types",
        json={"dish_type_name": unique_name},
        headers=headers,
    )
    assert created.status_code == 201
    dish_type_id = created.json()["data"]["dish_type_id"]
    cleanup_dish_types.append(dish_type_id)
    assert created.json()["data"]["dish_type_name"] == unique_name

    # 4. Tạo trùng tên (khác hoa/thường) -> 409
    dup = await api_client.post(
        "/api/v1/dish-types",
        json={"dish_type_name": unique_name.upper()},
        headers=headers,
    )
    assert dup.status_code == 409

    # 5. Cập nhật tên -> 200
    updated = await api_client.put(
        f"/api/v1/dish-types/{dish_type_id}",
        json={"dish_type_name": updated_name},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["data"]["dish_type_name"] == updated_name

    # 6. Xóa thành công -> 200, sau đó GET trả 404
    deleted = await api_client.delete(
        f"/api/v1/dish-types/{dish_type_id}",
        headers=headers,
    )
    assert deleted.status_code == 200
    cleanup_dish_types.remove(dish_type_id)

    after_del = await api_client.get(f"/api/v1/dish-types/{dish_type_id}")
    assert after_del.status_code == 404


@pytest.mark.asyncio
async def test_api_delete_dish_type_in_use_returns_409(
    api_client, db_session, temp_user_with_role
):
    used_id = (
        await db_session.execute(select(Recipe.dish_type_id).limit(1))
    ).scalar_one_or_none()
    if used_id is None:
        pytest.skip("Chưa có dữ liệu recipe trong DB để test ràng buộc xóa dish_type")

    _, admin_token = await temp_user_with_role(1)
    res = await api_client.delete(
        f"/api/v1/dish-types/{used_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 409
