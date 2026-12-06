from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
import uuid

import jwt
import pytest
import pytest_asyncio
from fastapi import HTTPException
from redis.exceptions import RedisError
from sqlalchemy import delete, select

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.models import Permission, Role, RolePermission, User
from app.repositories import role_repo
from app.schemas.role_permission import RoleCreate, RoleUpdate
from app.services import role_service
from app.services.redis_service import redis_service


def _unique_role_name(prefix: str = "TEST_ROLE") -> str:
    """Táº¡o tÃªn role duy nháº¥t há»£p lá»‡ theo quy chuáº©n [A-Z][A-Z0-9_]*."""
    return f"{prefix}_{uuid.uuid4().hex[:8].upper()}"


@pytest_asyncio.fixture
async def cleanup_roles(db_session):
    """Theo dÃµi vÃ  xÃ³a cÃ¡c role táº¡m Ä‘Æ°á»£c táº¡o trong quÃ¡ trÃ¬nh test."""
    role_names: list[str] = []
    try:
        yield role_names
    finally:
        if role_names:
            await db_session.rollback()
            await db_session.execute(
                delete(Role).where(Role.role_name.in_(role_names))
            )
            await db_session.commit()


@pytest_asyncio.fixture
async def temp_editor_user(db_session):
    """Táº¡o user táº¡m cÃ³ role CONTENT_EDITOR (role_id=2) vÃ  dá»n dáº¹p sau khi test."""
    user = User(
        email=f"test_role_editor_{uuid.uuid4().hex[:8]}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="Editor Tester",
        avatar_url=None,
        role_id=2,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    user_id = user.user_id

    try:
        yield user
    finally:
        await db_session.rollback()
        await db_session.execute(delete(User).where(User.user_id == user_id))
        await db_session.commit()


# ==============================================================
# 1. TEST REPOSITORY (role_repo)
# ==============================================================
@pytest.mark.asyncio
async def test_repo_get_role_by_id_success(db_session):
    """Test tÃ¬m tháº¥y role há»£p lá»‡ theo role_id trong DB"""
    role = await role_repo.get_role_by_id(db_session, role_id=1)

    assert role is not None
    assert role.role_id == 1
    assert role.role_name == "ADMIN"


@pytest.mark.asyncio
async def test_repo_get_role_by_id_not_found(db_session):
    """Test tÃ¬m role vá»›i id khÃ´ng tá»“n táº¡i -> tráº£ vá» None"""
    role = await role_repo.get_role_by_id(db_session, role_id=999999)

    assert role is None


@pytest.mark.asyncio
async def test_repo_get_list_role_success(db_session):
    """Test láº¥y danh sÃ¡ch táº¥t cáº£ role tá»« DB"""
    roles = await role_repo.get_list_role(db_session)

    assert isinstance(roles, list)
    assert len(roles) >= 3
    assert {"ADMIN", "CONTENT_EDITOR", "GENERAL_USER"} <= {r.role_name for r in roles}


# ==============================================================
# 2. TEST SERVICE (role_service.list_role)
# ==============================================================
@pytest.mark.asyncio
async def test_service_list_role_admin_success(db_session):
    """Test service cho phÃ©p ADMIN láº¥y danh sÃ¡ch vai trÃ²"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    roles = await role_service.list_role(db_session, token)

    assert isinstance(roles, list)
    assert {"ADMIN", "CONTENT_EDITOR", "GENERAL_USER"} <= {r.role_name for r in roles}


@pytest.mark.asyncio
async def test_service_list_role_general_user_forbidden(db_session):
    """Test user thÆ°á»ng (GENERAL_USER) gá»i service -> nÃ©m lá»—i 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    with pytest.raises(HTTPException) as exc_info:
        await role_service.list_role(db_session, token)

    assert exc_info.value.status_code == 403
    assert "khÃ´ng cÃ³ quyá»n admin" in exc_info.value.detail.lower()


@pytest.mark.asyncio
async def test_service_list_role_editor_forbidden(db_session, temp_editor_user):
    """Test CONTENT_EDITOR gá»i service -> nÃ©m lá»—i 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )

    with pytest.raises(HTTPException) as exc_info:
        await role_service.list_role(db_session, token)

    assert exc_info.value.status_code == 403
    assert "khÃ´ng cÃ³ quyá»n admin" in exc_info.value.detail.lower()


@pytest.mark.asyncio
async def test_service_list_role_missing_role_not_found(db_session):
    """Test khÃ´ng tÃ¬m tháº¥y role cá»§a user -> nÃ©m lá»—i 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.role_service.role_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await role_service.list_role(db_session, token)

    assert exc_info.value.status_code == 404
    assert "KhÃ´ng tÃ¬m tháº¥y quyá»n cá»§a ngÆ°á»i dÃ¹ng" in exc_info.value.detail


@pytest.mark.asyncio
async def test_service_list_role_invalid_token(db_session):
    """Test token khÃ´ng há»£p lá»‡ -> nÃ©m lá»—i 401 Unauthorized"""
    with pytest.raises(HTTPException) as exc_info:
        await role_service.list_role(db_session, "invalid_token_string")

    assert exc_info.value.status_code == 401


# ==============================================================
# 3. TEST API GET /api/v1/roles
# ==============================================================
@pytest.mark.asyncio
async def test_api_list_roles_admin_success(api_client):
    """Test ADMIN gá»i GET /api/v1/roles -> 200 vÃ  tráº£ vá» Ä‘á»§ danh sÃ¡ch role"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Láº¥y danh sÃ¡ch vai trÃ² thÃ nh cÃ´ng"
    assert isinstance(body["data"], list)
    for item in body["data"]:
        assert "role_id" in item
        assert "role_name" in item
        assert "description" in item
    assert {"ADMIN", "CONTENT_EDITOR", "GENERAL_USER"} <= {
        r["role_name"] for r in body["data"]
    }


@pytest.mark.asyncio
async def test_api_list_roles_general_user_forbidden(api_client):
    """Test user thÆ°á»ng gá»i GET /api/v1/roles -> 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"


@pytest.mark.asyncio
async def test_api_list_roles_editor_forbidden(api_client, temp_editor_user):
    """Test CONTENT_EDITOR gá»i GET /api/v1/roles -> 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"


@pytest.mark.asyncio
async def test_api_list_roles_missing_token(api_client):
    """Test gá»i GET /api/v1/roles khÃ´ng gá»­i token -> 401/403"""
    res = await api_client.get("/api/v1/roles")

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_list_roles_invalid_token(api_client):
    """Test gá»i GET /api/v1/roles vá»›i token rÃ¡c -> 401 Unauthorized"""
    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": "Bearer token_khong_hop_le"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_list_roles_expired_token(api_client):
    """Test gá»i GET /api/v1/roles vá»›i token Ä‘Ã£ háº¿t háº¡n -> 401 Unauthorized"""
    expired_token = jwt.encode(
        {
            "sub": "1",
            "email": "admin@dailymeal.vn",
            "jti": uuid.uuid4().hex,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_list_roles_blacklisted_token(api_client):
    """Test gá»i GET /api/v1/roles vá»›i token Ä‘Ã£ bá»‹ Ä‘Æ°a vÃ o blacklist -> 401 Unauthorized"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = decode_access_token(token)
    assert payload is not None
    await redis_service.add_token_to_blacklist(jti=payload["jti"], ttl_seconds=60)

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_list_roles_user_not_found(api_client):
    """Test token há»£p lá»‡ nhÆ°ng user_id khÃ´ng tá»“n táº¡i trong DB -> 404 Not Found"""
    token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.asyncio
async def test_api_list_roles_missing_role_not_found(api_client):
    """Test role cá»§a user khÃ´ng tá»“n táº¡i -> 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.role_service.role_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        res = await api_client.get(
            "/api/v1/roles",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 404
    assert res.json()["detail"] == "KhÃ´ng tÃ¬m tháº¥y quyá»n cá»§a ngÆ°á»i dÃ¹ng!"


@pytest.mark.asyncio
async def test_api_list_roles_redis_unavailable(api_client):
    """Test Redis gáº·p sá»± cá»‘ khi kiá»ƒm tra blacklist -> 503 Service Unavailable"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.user_service.redis_service.is_token_blacklisted",
        new=AsyncMock(side_effect=RedisError("Redis down")),
    ):
        res = await api_client.get(
            "/api/v1/roles",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 503


# ==============================================================
# 4. TEST REPOSITORY - CREATE ROLE (role_repo)
# ==============================================================
@pytest.mark.asyncio
async def test_repo_check_role_exits_true(db_session):
    """Test kiá»ƒm tra role Ä‘Ã£ tá»“n táº¡i (khÃ´ng phÃ¢n biá»‡t hoa/thÆ°á»ng) -> True"""
    assert await role_repo.check_role_exits(db_session, "ADMIN") is True
    assert await role_repo.check_role_exits(db_session, "admin") is True


@pytest.mark.asyncio
async def test_repo_check_role_exits_false(db_session):
    """Test kiá»ƒm tra role chÆ°a tá»“n táº¡i -> False"""
    assert (
        await role_repo.check_role_exits(db_session, _unique_role_name("MISSING"))
        is False
    )


@pytest.mark.asyncio
async def test_repo_create_new_role_success(db_session, cleanup_roles):
    """Test táº¡o role má»›i trá»±c tiáº¿p qua repository vÃ  lÆ°u vÃ o DB"""
    role_name = _unique_role_name()
    cleanup_roles.append(role_name)

    created = await role_repo.create_new_role(db_session, role_name, "MÃ´ táº£ test")

    assert isinstance(created.role_id, int)
    assert created.role_name == role_name
    assert created.description == "MÃ´ táº£ test"
    assert await role_repo.get_role_by_id(db_session, created.role_id) is not None


# ==============================================================
# 5. TEST SERVICE - CREATE ROLE (role_service.create_role)
# ==============================================================
@pytest.mark.asyncio
async def test_service_create_role_admin_success(db_session, cleanup_roles):
    """Test ADMIN táº¡o role má»›i qua service (tá»± chuáº©n hÃ³a tÃªn in hoa)"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    role_name = _unique_role_name()
    cleanup_roles.append(role_name)
    payload = RoleCreate(role_name=f"  {role_name.lower()}  ", description="Service test")

    created = await role_service.create_role(db_session, token, payload)

    assert isinstance(created.role_id, int)
    assert created.role_name == role_name
    assert created.description == "Service test"


@pytest.mark.asyncio
async def test_service_create_role_duplicate_conflict(db_session):
    """Test ADMIN táº¡o role trÃ¹ng tÃªn -> nÃ©m lá»—i 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = RoleCreate(role_name="admin", description="Dup")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.create_role(db_session, token, payload)

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "Role Ä‘Ã£ tá»“n táº¡i!"


@pytest.mark.asyncio
async def test_service_create_role_general_user_forbidden(db_session):
    """Test GENERAL_USER táº¡o role -> nÃ©m lá»—i 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    payload = RoleCreate(role_name=_unique_role_name(), description="Test")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.create_role(db_session, token, payload)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"


@pytest.mark.asyncio
async def test_service_create_role_editor_forbidden(db_session, temp_editor_user):
    """Test CONTENT_EDITOR táº¡o role -> nÃ©m lá»—i 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )
    payload = RoleCreate(role_name=_unique_role_name(), description="Test")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.create_role(db_session, token, payload)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"


@pytest.mark.asyncio
async def test_service_create_role_missing_role_not_found(db_session):
    """Test khÃ´ng tÃ¬m tháº¥y role cá»§a user hiá»‡n táº¡i -> nÃ©m lá»—i 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = RoleCreate(role_name=_unique_role_name(), description="Test")

    with patch(
        "app.services.role_service.role_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await role_service.create_role(db_session, token, payload)

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "KhÃ´ng tÃ¬m tháº¥y quyá»n cá»§a ngÆ°á»i dÃ¹ng!"


@pytest.mark.asyncio
async def test_service_create_role_invalid_token(db_session):
    """Test token khÃ´ng há»£p lá»‡ khi táº¡o role -> nÃ©m lá»—i 401 Unauthorized"""
    payload = RoleCreate(role_name=_unique_role_name(), description="Test")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.create_role(db_session, "invalid_token_string", payload)

    assert exc_info.value.status_code == 401


# ==============================================================
# 6. TEST API POST /api/v1/roles
# ==============================================================
@pytest.mark.asyncio
async def test_api_create_role_admin_success(api_client, db_session, cleanup_roles):
    """Test ADMIN gá»i POST /api/v1/roles -> 201 vÃ  lÆ°u role vÃ o DB"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    role_name = _unique_role_name()
    cleanup_roles.append(role_name)

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "Vai trÃ² kiá»ƒm thá»­"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 201
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Táº¡o vai trÃ² má»›i thÃ nh cÃ´ng"
    assert isinstance(body["data"]["role_id"], int)
    assert body["data"]["role_name"] == role_name
    assert body["data"]["description"] == "Vai trÃ² kiá»ƒm thá»­"
    assert await role_repo.check_role_exits(db_session, role_name) is True


@pytest.mark.asyncio
async def test_api_create_role_normalizes_name_and_optional_description(
    api_client, db_session, cleanup_roles
):
    """Test tá»± chuáº©n hÃ³a role_name vÃ  cho phÃ©p bá» trá»‘ng description -> 201"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    role_name = _unique_role_name()
    cleanup_roles.append(role_name)

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": f"  {role_name.lower()}  "},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 201
    body = res.json()
    assert body["data"]["role_name"] == role_name
    assert body["data"]["description"] is None
    assert await role_repo.check_role_exits(db_session, role_name) is True


@pytest.mark.parametrize("role_name", ["ADMIN", "general_user"])
@pytest.mark.asyncio
async def test_api_create_role_duplicate_conflict(api_client, role_name):
    """Test táº¡o role trÃ¹ng vá»›i role Ä‘Ã£ cÃ³ -> 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "TrÃ¹ng tÃªn"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 409
    assert res.json()["detail"] == "Role Ä‘Ã£ tá»“n táº¡i!"


@pytest.mark.parametrize(
    "bad_name",
    ["", "   ", "123_ROLE", "ROLE-NAME", "ROLE NAME", "ROLE@1", "A" * 51],
)
@pytest.mark.asyncio
async def test_api_create_role_invalid_role_name(api_client, bad_name):
    """Test role_name khÃ´ng há»£p lá»‡ -> 422 Unprocessable Entity"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": bad_name, "description": "Sai Ä‘á»‹nh dáº¡ng"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_create_role_missing_role_name_field(api_client):
    """Test thiáº¿u trÆ°á»ng role_name -> 422 Unprocessable Entity"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"description": "Thiáº¿u tÃªn"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_create_role_general_user_forbidden(api_client, db_session):
    """Test user thÆ°á»ng gá»i POST /api/v1/roles -> 403 vÃ  khÃ´ng táº¡o trong DB"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    role_name = _unique_role_name()

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "KhÃ´ng cÃ³ quyá»n"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"
    assert await role_repo.check_role_exits(db_session, role_name) is False


@pytest.mark.asyncio
async def test_api_create_role_editor_forbidden(
    api_client, db_session, temp_editor_user
):
    """Test CONTENT_EDITOR gá»i POST /api/v1/roles -> 403 vÃ  khÃ´ng táº¡o trong DB"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )
    role_name = _unique_role_name()

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "KhÃ´ng cÃ³ quyá»n"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"
    assert await role_repo.check_role_exits(db_session, role_name) is False


@pytest.mark.asyncio
async def test_api_create_role_missing_token(api_client):
    """Test gá»i POST /api/v1/roles khÃ´ng gá»­i token -> 401/403"""
    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "Thiáº¿u token"},
    )

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_create_role_invalid_token(api_client):
    """Test gá»i POST /api/v1/roles vá»›i token rÃ¡c -> 401 Unauthorized"""
    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "Token rÃ¡c"},
        headers={"Authorization": "Bearer token_khong_hop_le"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_create_role_expired_token(api_client):
    """Test gá»i POST /api/v1/roles vá»›i token Ä‘Ã£ háº¿t háº¡n -> 401 Unauthorized"""
    expired_token = jwt.encode(
        {
            "sub": "1",
            "email": "admin@dailymeal.vn",
            "jti": uuid.uuid4().hex,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "Token háº¿t háº¡n"},
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_create_role_blacklisted_token(api_client):
    """Test gá»i POST /api/v1/roles vá»›i token Ä‘Ã£ bá»‹ blacklist -> 401 Unauthorized"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = decode_access_token(token)
    assert payload is not None
    await redis_service.add_token_to_blacklist(jti=payload["jti"], ttl_seconds=60)

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "Token blacklist"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_create_role_user_not_found(api_client):
    """Test token há»£p lá»‡ nhÆ°ng user khÃ´ng tá»“n táº¡i trong DB -> 404 Not Found"""
    token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "User khÃ´ng tá»“n táº¡i"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.asyncio
async def test_api_create_role_missing_role_not_found(api_client):
    """Test role cá»§a user hiá»‡n táº¡i khÃ´ng tá»“n táº¡i -> 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.role_service.role_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        res = await api_client.post(
            "/api/v1/roles",
            json={"role_name": _unique_role_name(), "description": "Missing role"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 404
    assert res.json()["detail"] == "KhÃ´ng tÃ¬m tháº¥y quyá»n cá»§a ngÆ°á»i dÃ¹ng!"


@pytest.mark.asyncio
async def test_api_create_role_redis_unavailable(api_client):
    """Test Redis gáº·p sá»± cá»‘ khi kiá»ƒm tra blacklist -> 503 Service Unavailable"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.user_service.redis_service.is_token_blacklisted",
        new=AsyncMock(side_effect=RedisError("Redis down")),
    ):
        res = await api_client.post(
            "/api/v1/roles",
            json={"role_name": _unique_role_name(), "description": "Redis down"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 503


@pytest_asyncio.fixture
async def temp_role(db_session):
    """Táº¡o role táº¡m phá»¥c vá»¥ test update vÃ  tá»± Ä‘á»™ng xÃ³a sau khi test xong."""
    role = Role(
        role_name=_unique_role_name("TEMP_UPDATE"),
        description="MÃ´ táº£ ban Ä‘áº§u",
    )
    db_session.add(role)
    await db_session.commit()
    await db_session.refresh(role)
    role_id = role.role_id

    try:
        yield role
    finally:
        await db_session.rollback()
        await db_session.execute(delete(Role).where(Role.role_id == role_id))
        await db_session.commit()


# ==============================================================
# 7. TEST REPOSITORY - UPDATE ROLE (role_repo.update_role)
# ==============================================================
@pytest.mark.asyncio
async def test_repo_update_role_success(db_session, temp_role, cleanup_roles):
    """Test cáº­p nháº­t tÃªn vÃ  mÃ´ táº£ role trá»±c tiáº¿p qua repository"""
    new_name = _unique_role_name("UPDATED_REPO")
    cleanup_roles.append(new_name)

    updated = await role_repo.update_role(
        db_session, temp_role.role_id, new_name, "MÃ´ táº£ má»›i tá»« repo"
    )

    assert updated is not None
    assert updated.role_id == temp_role.role_id
    assert updated.role_name == new_name
    assert updated.description == "MÃ´ táº£ má»›i tá»« repo"


@pytest.mark.asyncio
async def test_repo_update_role_not_found(db_session):
    """Test cáº­p nháº­t role vá»›i role_id khÃ´ng tá»“n táº¡i -> tráº£ vá» None"""
    updated = await role_repo.update_role(
        db_session, 999999, _unique_role_name("MISSING"), "MÃ´ táº£"
    )

    assert updated is None


# ==============================================================
# 8. TEST SERVICE - UPDATE ROLE (role_service.update_role)
# ==============================================================
@pytest.mark.asyncio
async def test_service_update_role_admin_success(db_session, temp_role, cleanup_roles):
    """Test ADMIN cáº­p nháº­t tÃªn vÃ  mÃ´ táº£ role qua service"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    new_name = _unique_role_name("UPDATED_SVC")
    cleanup_roles.append(new_name)
    payload = RoleUpdate(
        role_name=f"  {new_name.lower()}  ",
        description="MÃ´ táº£ má»›i qua service",
    )

    updated = await role_service.update_role(db_session, token, temp_role.role_id, payload)

    assert updated is not None
    assert updated.role_id == temp_role.role_id
    assert updated.role_name == new_name
    assert updated.description == "MÃ´ táº£ má»›i qua service"


@pytest.mark.asyncio
async def test_service_update_role_only_description_success(db_session, temp_role):
    """Test chá»‰ cáº­p nháº­t mÃ´ táº£ -> giá»¯ nguyÃªn role_name cÅ©"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = RoleUpdate(description="Chá»‰ Ä‘á»•i mÃ´ táº£")

    updated = await role_service.update_role(db_session, token, temp_role.role_id, payload)

    assert updated is not None
    assert updated.role_name == temp_role.role_name
    assert updated.description == "Chá»‰ Ä‘á»•i mÃ´ táº£"


@pytest.mark.asyncio
async def test_service_update_role_not_found(db_session):
    """Test cáº­p nháº­t role_id khÃ´ng tá»“n táº¡i -> nÃ©m lá»—i 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = RoleUpdate(description="MÃ´ táº£ má»›i")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, token, 999999, payload)

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "KhÃ´ng tÃ¬m tháº¥y vai trÃ²!"


@pytest.mark.asyncio
async def test_service_update_role_no_changes_bad_request(db_session, temp_role):
    """Test dá»¯ liá»‡u cáº­p nháº­t giá»‘ng há»‡t dá»¯ liá»‡u cÅ© -> nÃ©m lá»—i 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = RoleUpdate(
        role_name=temp_role.role_name,
        description=temp_role.description,
    )

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, token, temp_role.role_id, payload)

    assert exc_info.value.status_code == 400
    assert exc_info.value.detail == "ThÃ´ng tin cáº­p nháº­t khÃ´ng cÃ³ thay Ä‘á»•i nÃ o!"


@pytest.mark.asyncio
async def test_service_update_role_cannot_rename_admin(db_session):
    """Test khÃ´ng cho phÃ©p Ä‘á»•i tÃªn vai trÃ² há»‡ thá»‘ng ADMIN -> nÃ©m lá»—i 400"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = RoleUpdate(role_name="SUPER_ADMIN")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, token, 1, payload)

    assert exc_info.value.status_code == 400
    assert exc_info.value.detail == "KhÃ´ng thá»ƒ Ä‘á»•i tÃªn vai trÃ² ADMIN!"


@pytest.mark.asyncio
async def test_service_update_role_duplicate_name_conflict(db_session, temp_role):
    """Test Ä‘á»•i tÃªn role trÃ¹ng vá»›i role khÃ¡c Ä‘Ã£ tá»“n táº¡i -> nÃ©m lá»—i 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = RoleUpdate(role_name="general_user")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, token, temp_role.role_id, payload)

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "Role Ä‘Ã£ tá»“n táº¡i!"


@pytest.mark.asyncio
async def test_service_update_role_general_user_forbidden(db_session, temp_role):
    """Test GENERAL_USER cáº­p nháº­t role -> nÃ©m lá»—i 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    payload = RoleUpdate(description="KhÃ´ng cÃ³ quyá»n")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, token, temp_role.role_id, payload)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"


@pytest.mark.asyncio
async def test_service_update_role_editor_forbidden(
    db_session, temp_role, temp_editor_user
):
    """Test CONTENT_EDITOR cáº­p nháº­t role -> nÃ©m lá»—i 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )
    payload = RoleUpdate(description="KhÃ´ng cÃ³ quyá»n")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, token, temp_role.role_id, payload)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"


@pytest.mark.asyncio
async def test_service_update_role_invalid_token(db_session, temp_role):
    """Test token khÃ´ng há»£p lá»‡ khi cáº­p nháº­t role -> nÃ©m lá»—i 401 Unauthorized"""
    payload = RoleUpdate(description="Token rÃ¡c")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(
            db_session, "invalid_token_string", temp_role.role_id, payload
        )

    assert exc_info.value.status_code == 401


# ==============================================================
# 9. TEST API PUT /api/v1/roles/{role_id}
# ==============================================================
@pytest.mark.asyncio
async def test_api_update_role_admin_success(
    api_client, db_session, temp_role, cleanup_roles
):
    """Test ADMIN gá»i PUT /api/v1/roles/{role_id} Ä‘á»•i cáº£ tÃªn vÃ  mÃ´ táº£ -> 200"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    new_name = _unique_role_name("UPDATED_API")
    cleanup_roles.append(new_name)

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={
            "role_name": f"  {new_name.lower()}  ",
            "description": "MÃ´ táº£ cáº­p nháº­t má»›i",
        },
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Cáº­p nháº­t vai trÃ² thÃ nh cÃ´ng"
    assert body["data"]["role_id"] == temp_role.role_id
    assert body["data"]["role_name"] == new_name
    assert body["data"]["description"] == "MÃ´ táº£ cáº­p nháº­t má»›i"

    await db_session.refresh(temp_role)
    assert temp_role.role_name == new_name
    assert temp_role.description == "MÃ´ táº£ cáº­p nháº­t má»›i"


@pytest.mark.asyncio
async def test_api_update_role_only_description_success(
    api_client, db_session, temp_role
):
    """Test chá»‰ gá»­i description -> giá»¯ nguyÃªn role_name cÅ© vÃ  lÆ°u mÃ´ táº£ má»›i"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    original_name = temp_role.role_name

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "MÃ´ táº£ má»›i cho vai trÃ²"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["data"]["role_name"] == original_name
    assert body["data"]["description"] == "MÃ´ táº£ má»›i cho vai trÃ²"

    await db_session.refresh(temp_role)
    assert temp_role.role_name == original_name
    assert temp_role.description == "MÃ´ táº£ má»›i cho vai trÃ²"


@pytest.mark.asyncio
async def test_api_update_role_only_role_name_success(
    api_client, db_session, temp_role, cleanup_roles
):
    """Test chá»‰ gá»­i role_name -> giá»¯ nguyÃªn description cÅ© vÃ  lÆ°u tÃªn má»›i"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    new_name = _unique_role_name("RENAME_ONLY")
    cleanup_roles.append(new_name)
    original_description = temp_role.description

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"role_name": new_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["data"]["role_name"] == new_name
    assert body["data"]["description"] == original_description

    await db_session.refresh(temp_role)
    assert temp_role.role_name == new_name
    assert temp_role.description == original_description


@pytest.mark.asyncio
async def test_api_update_role_not_found(api_client):
    """Test cáº­p nháº­t role_id khÃ´ng tá»“n táº¡i -> 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        "/api/v1/roles/999999",
        json={"description": "KhÃ´ng tá»“n táº¡i"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404
    assert res.json()["detail"] == "KhÃ´ng tÃ¬m tháº¥y vai trÃ²!"


@pytest.mark.asyncio
async def test_api_update_role_no_changes_bad_request(api_client, temp_role):
    """Test gá»­i dá»¯ liá»‡u trá»‘ng hoáº·c giá»‘ng há»‡t dá»¯ liá»‡u cÅ© -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res_empty = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_empty.status_code == 400

    res_same = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={
            "role_name": temp_role.role_name,
            "description": temp_role.description,
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_same.status_code == 400
    assert res_same.json()["detail"] == "ThÃ´ng tin cáº­p nháº­t khÃ´ng cÃ³ thay Ä‘á»•i nÃ o!"


@pytest.mark.asyncio
async def test_api_update_role_cannot_rename_admin(api_client):
    """Test Ä‘á»•i tÃªn vai trÃ² ADMIN -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        "/api/v1/roles/1",
        json={"role_name": "SUPER_ADMIN"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400
    assert res.json()["detail"] == "KhÃ´ng thá»ƒ Ä‘á»•i tÃªn vai trÃ² ADMIN!"


@pytest.mark.parametrize("dup_name", ["ADMIN", "general_user"])
@pytest.mark.asyncio
async def test_api_update_role_duplicate_name_conflict(api_client, temp_role, dup_name):
    """Test Ä‘á»•i tÃªn role trÃ¹ng vá»›i role khÃ¡c -> 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"role_name": dup_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 409
    assert res.json()["detail"] == "Role Ä‘Ã£ tá»“n táº¡i!"


@pytest.mark.parametrize(
    "bad_name",
    ["", "   ", "123_ROLE", "ROLE-NAME", "ROLE NAME", "ROLE@1", "A" * 51],
)
@pytest.mark.asyncio
async def test_api_update_role_invalid_role_name(api_client, temp_role, bad_name):
    """Test role_name má»›i sai Ä‘á»‹nh dáº¡ng -> 422 Unprocessable Entity"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"role_name": bad_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_update_role_general_user_forbidden(
    api_client, db_session, temp_role
):
    """Test user thÆ°á»ng gá»i PUT /api/v1/roles/{role_id} -> 403 vÃ  khÃ´ng Ä‘á»•i DB"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    original_description = temp_role.description

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Cá»‘ tÃ¬nh sá»­a"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"
    await db_session.refresh(temp_role)
    assert temp_role.description == original_description


@pytest.mark.asyncio
async def test_api_update_role_editor_forbidden(
    api_client, db_session, temp_role, temp_editor_user
):
    """Test CONTENT_EDITOR gá»i PUT /api/v1/roles/{role_id} -> 403 vÃ  khÃ´ng Ä‘á»•i DB"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )
    original_description = temp_role.description

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Cá»‘ tÃ¬nh sá»­a"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!"
    await db_session.refresh(temp_role)
    assert temp_role.description == original_description


@pytest.mark.asyncio
async def test_api_update_role_missing_token(api_client, temp_role):
    """Test gá»i PUT /api/v1/roles/{role_id} khÃ´ng gá»­i token -> 401/403"""
    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Thiáº¿u token"},
    )

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_update_role_invalid_token(api_client, temp_role):
    """Test gá»i PUT /api/v1/roles/{role_id} vá»›i token rÃ¡c -> 401 Unauthorized"""
    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Token rÃ¡c"},
        headers={"Authorization": "Bearer token_khong_hop_le"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_role_expired_token(api_client, temp_role):
    """Test gá»i PUT /api/v1/roles/{role_id} vá»›i token háº¿t háº¡n -> 401 Unauthorized"""
    expired_token = jwt.encode(
        {
            "sub": "1",
            "email": "admin@dailymeal.vn",
            "jti": uuid.uuid4().hex,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Token háº¿t háº¡n"},
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_role_blacklisted_token(api_client, temp_role):
    """Test gá»i PUT /api/v1/roles/{role_id} vá»›i token bá»‹ blacklist -> 401"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = decode_access_token(token)
    assert payload is not None
    await redis_service.add_token_to_blacklist(jti=payload["jti"], ttl_seconds=60)

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Token blacklist"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_role_user_not_found(api_client, temp_role):
    """Test token há»£p lá»‡ nhÆ°ng user khÃ´ng tá»“n táº¡i trong DB -> 404 Not Found"""
    token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "User khÃ´ng tá»“n táº¡i"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.asyncio
async def test_api_update_role_missing_role_not_found(api_client, temp_role):
    """Test role cá»§a user hiá»‡n táº¡i khÃ´ng tá»“n táº¡i -> 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.role_service.role_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        res = await api_client.put(
            f"/api/v1/roles/{temp_role.role_id}",
            json={"description": "Missing role"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 404
    assert res.json()["detail"] == "KhÃ´ng tÃ¬m tháº¥y quyá»n cá»§a ngÆ°á»i dÃ¹ng!"


@pytest.mark.asyncio
async def test_api_update_role_redis_unavailable(api_client, temp_role):
    """Test Redis gáº·p sá»± cá»‘ khi kiá»ƒm tra blacklist -> 503 Service Unavailable"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.user_service.redis_service.is_token_blacklisted",
        new=AsyncMock(side_effect=RedisError("Redis down")),
    ):
        res = await api_client.put(
            f"/api/v1/roles/{temp_role.role_id}",
            json={"description": "Redis down"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 503


# ==============================================================
# 10. TEST DELETE (SOFT DELETE) & ROLLBACK ROLE
# ==============================================================
@pytest.mark.asyncio
async def test_repo_has_users_with_role_and_set_active(db_session, temp_role):
    """Test kiá»ƒm tra user theo role vÃ  báº­t/táº¯t is_active qua repository"""
    assert await role_repo.has_users_with_role(db_session, 1) is True
    assert await role_repo.has_users_with_role(db_session, temp_role.role_id) is False

    deactivated = await role_repo.set_role_active(db_session, temp_role.role_id, False)
    assert deactivated is not None
    assert deactivated.is_active is False

    restored = await role_repo.set_role_active(db_session, temp_role.role_id, True)
    assert restored is not None
    assert restored.is_active is True


@pytest.mark.asyncio
async def test_api_delete_role_and_rollback_success(api_client, db_session, temp_role):
    """Test ADMIN xÃ³a má»m role (is_active=False) rá»“i rollback láº¡i (is_active=True)"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    # 1. XÃ³a má»m thÃ nh cÃ´ng
    res_del = await api_client.delete(
        f"/api/v1/roles/{temp_role.role_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del.status_code == 200
    assert res_del.json()["success"] is True

    await db_session.refresh(temp_role)
    assert temp_role.is_active is False

    # 2. Danh sÃ¡ch máº·c Ä‘á»‹nh khÃ´ng chá»©a role Ä‘Ã£ xÃ³a má»m; include_inactive=true thÃ¬ cÃ³
    res_list_default = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert temp_role.role_id not in [r["role_id"] for r in res_list_default.json()["data"]]

    res_list_all = await api_client.get(
        "/api/v1/roles?include_inactive=true",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert temp_role.role_id in [r["role_id"] for r in res_list_all.json()["data"]]

    # 3. KhÃ´ng cho cáº­p nháº­t role Ä‘ang bá»‹ vÃ´ hiá»‡u hÃ³a
    res_update_inactive = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Thá»­ sá»­a khi Ä‘Ã£ xÃ³a"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_update_inactive.status_code == 400

    # 4. XÃ³a láº¡i láº§n ná»¯a khi Ä‘Ã£ is_active=False -> 400
    res_del_again = await api_client.delete(
        f"/api/v1/roles/{temp_role.role_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del_again.status_code == 400

    # 5. Rollback khÃ´i phá»¥c láº¡i role -> 200 & is_active=True
    res_rollback = await api_client.patch(
        f"/api/v1/roles/{temp_role.role_id}/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rollback.status_code == 200
    assert res_rollback.json()["data"]["is_active"] is True

    await db_session.refresh(temp_role)
    assert temp_role.is_active is True

    # 6. Rollback láº¡i khi Ä‘ang active -> 400
    res_rollback_again = await api_client.patch(
        f"/api/v1/roles/{temp_role.role_id}/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rollback_again.status_code == 400


@pytest.mark.parametrize("system_role_id", [1, 3])
@pytest.mark.asyncio
async def test_api_delete_system_roles_blocked(api_client, system_role_id):
    """Test khÃ´ng cho xÃ³a vai trÃ² há»‡ thá»‘ng ADMIN (1) vÃ  GENERAL_USER (3) -> 400"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.delete(
        f"/api/v1/roles/{system_role_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400
    assert res.json()["detail"] == "KhÃ´ng thá»ƒ xÃ³a vai trÃ² máº·c Ä‘á»‹nh cá»§a há»‡ thá»‘ng!"


@pytest.mark.asyncio
async def test_api_delete_role_in_use_conflict(api_client, db_session, temp_role):
    """Test cháº·n xÃ³a role Ä‘ang cÃ³ user sá»­ dá»¥ng -> 409 Conflict"""
    user = User(
        email=f"test_role_user_{uuid.uuid4().hex[:8]}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="Role Holder",
        avatar_url=None,
        role_id=temp_role.role_id,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    user_id = user.user_id

    try:
        token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
        res = await api_client.delete(
            f"/api/v1/roles/{temp_role.role_id}",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert res.status_code == 409
        assert res.json()["detail"] == "KhÃ´ng thá»ƒ xÃ³a vai trÃ² Ä‘ang Ä‘Æ°á»£c sá»­ dá»¥ng bá»Ÿi ngÆ°á»i dÃ¹ng!"
        await db_session.refresh(temp_role)
        assert temp_role.is_active is True
    finally:
        await db_session.rollback()
        await db_session.execute(delete(User).where(User.user_id == user_id))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_delete_and_rollback_not_found(api_client):
    """Test xÃ³a vÃ  rollback role khÃ´ng tá»“n táº¡i -> 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res_del = await api_client.delete(
        "/api/v1/roles/999999",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del.status_code == 404

    res_rb = await api_client.patch(
        "/api/v1/roles/999999/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rb.status_code == 404


@pytest.mark.asyncio
async def test_api_delete_and_rollback_forbidden_for_non_admin(api_client, temp_role):
    """Test user thÆ°á»ng khÃ´ng Ä‘Æ°á»£c xÃ³a hoáº·c rollback role -> 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    res_del = await api_client.delete(
        f"/api/v1/roles/{temp_role.role_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del.status_code == 403

    res_rb = await api_client.patch(
        f"/api/v1/roles/{temp_role.role_id}/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rb.status_code == 403


@pytest.mark.asyncio
async def test_api_update_role_cannot_rename_general_user(api_client, db_session):
    """Test khÃ´ng cho phÃ©p Ä‘á»•i tÃªn vai trÃ² máº·c Ä‘á»‹nh GENERAL_USER -> 400"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    general_role = (
        await db_session.execute(select(Role).where(Role.role_name == "GENERAL_USER"))
    ).scalar_one()

    res = await api_client.put(
        f"/api/v1/roles/{general_role.role_id}",
        json={"role_name": "RENAMED_USER"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400
    assert res.json()["detail"] == "KhÃ´ng thá»ƒ Ä‘á»•i tÃªn vai trÃ² GENERAL_USER!"


@pytest.mark.asyncio
async def test_api_update_role_clear_description_to_null(
    api_client, db_session, temp_role
):
    """Test gá»­i description=None khi cáº­p nháº­t role -> xÃ³a mÃ´ táº£ vá» null"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": None},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    assert res.json()["data"]["description"] is None
    await db_session.refresh(temp_role)
    assert temp_role.description is None


@pytest.mark.asyncio
async def test_api_update_role_explicit_null_role_name_bad_request(
    api_client, temp_role
):
    """Test gá»­i role_name=None tÆ°á»ng minh -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"role_name": None},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.asyncio
async def test_service_require_admin_inactive_role_forbidden(db_session):
    """Test tÃ i khoáº£n cÃ³ role ADMIN nhÆ°ng Ä‘Ã£ bá»‹ vÃ´ hiá»‡u hÃ³a (is_active=False) -> 403"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    inactive_admin = Role(role_id=1, role_name="ADMIN", is_active=False)

    with patch(
        "app.services.role_service.role_repo.get_role_by_id",
        new=AsyncMock(return_value=inactive_admin),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await role_service.list_role(db_session, token)

    assert exc_info.value.status_code == 403


@pytest.mark.asyncio
async def test_repo_check_role_exits_case_insensitive_db_value(db_session):
    """Test check_role_exits khá»›p khÃ´ng phÃ¢n biá»‡t hoa/thÆ°á»ng ngay cáº£ khi DB lÆ°u chá»¯ thÆ°á»ng"""
    lower_name = f"temp_lower_{uuid.uuid4().hex[:8]}"
    role = Role(role_name=lower_name, description="Lowercase DB role", is_active=True)
    db_session.add(role)
    await db_session.commit()
    await db_session.refresh(role)
    role_id = role.role_id

    try:
        assert await role_repo.check_role_exits(db_session, lower_name.upper()) is True
        assert await role_repo.check_role_exits(db_session, f"  {lower_name.title()}  ") is True
    finally:
        await db_session.rollback()
        await db_session.execute(delete(Role).where(Role.role_id == role_id))
        await db_session.commit()


# ==============================================================
# 11. TEST API GET /api/v1/roles/{role_id}/permissions
# ==============================================================
@pytest.mark.asyncio
async def test_api_get_role_permissions_success_filters_inactive_permissions(
    api_client, db_session
):
    """ADMIN xem quyá»n cá»§a role active -> 200 vÃ  chá»‰ tráº£ vá» cÃ¡c permission Ä‘ang hoáº¡t Ä‘á»™ng"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    suffix = uuid.uuid4().hex[:8].lower()

    role = Role(
        role_name=f"TEMP_PERM_ROLE_{suffix.upper()}",
        description="Role test permissions",
        is_active=True,
    )
    active_perm = Permission(
        permission_name=f"temp_active_perm_{suffix}",
        description="Active perm",
        is_active=True,
    )
    inactive_perm = Permission(
        permission_name=f"temp_inactive_perm_{suffix}",
        description="Inactive perm",
        is_active=False,
    )
    db_session.add_all([role, active_perm, inactive_perm])
    await db_session.flush()

    db_session.add_all(
        [
            RolePermission(role_id=role.role_id, permission_id=active_perm.permission_id),
            RolePermission(role_id=role.role_id, permission_id=inactive_perm.permission_id),
        ]
    )
    await db_session.commit()

    role_id = role.role_id
    active_perm_id = active_perm.permission_id
    inactive_perm_id = inactive_perm.permission_id

    try:
        res = await api_client.get(
            f"/api/v1/roles/{role_id}/permissions",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True
        assert body["data"]["role_id"] == role_id
        assert body["data"]["role_name"] == role.role_name
        returned_ids = [p["permission_id"] for p in body["data"]["permissions"]]
        assert returned_ids == [active_perm_id]
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(RolePermission).where(RolePermission.role_id == role_id)
        )
        await db_session.execute(delete(Role).where(Role.role_id == role_id))
        await db_session.execute(
            delete(Permission).where(
                Permission.permission_id.in_([active_perm_id, inactive_perm_id])
            )
        )
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_get_role_permissions_empty_list(api_client, temp_role):
    """Role active chÆ°a gÃ¡n quyá»n nÃ o -> 200 vá»›i permissions=[]"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.get(
        f"/api/v1/roles/{temp_role.role_id}/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["data"]["role_id"] == temp_role.role_id
    assert body["data"]["permissions"] == []


@pytest.mark.asyncio
async def test_api_get_role_permissions_not_found_and_inactive_role(
    api_client, db_session
):
    """Role khÃ´ng tá»“n táº¡i hoáº·c Ä‘Ã£ bá»‹ vÃ´ hiá»‡u hÃ³a (is_active=False) -> Ä‘á»u tráº£ 404"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res_missing = await api_client.get(
        "/api/v1/roles/999999/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_missing.status_code == 404
    assert res_missing.json()["detail"] == "KhÃ´ng tÃ¬m tháº¥y vai trÃ²!"

    inactive_role = Role(
        role_name=_unique_role_name("INACTIVE_PERM"),
        description="Inactive role",
        is_active=False,
    )
    db_session.add(inactive_role)
    await db_session.commit()
    await db_session.refresh(inactive_role)
    inactive_role_id = inactive_role.role_id

    try:
        res_inactive = await api_client.get(
            f"/api/v1/roles/{inactive_role_id}/permissions",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res_inactive.status_code == 404
        assert res_inactive.json()["detail"] == "KhÃ´ng tÃ¬m tháº¥y vai trÃ²!"
    finally:
        await db_session.rollback()
        await db_session.execute(delete(Role).where(Role.role_id == inactive_role_id))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_get_role_permissions_auth_and_forbidden(api_client):
    """Thiáº¿u token -> 401/403; user thÆ°á»ng gá»i -> 403"""
    res_no_auth = await api_client.get("/api/v1/roles/1/permissions")
    assert res_no_auth.status_code in (401, 403)

    user_token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    res_forbidden = await api_client.get(
        "/api/v1/roles/1/permissions",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_forbidden.status_code == 403


# ==============================================================
# 12. TEST API PUT /api/v1/roles/{role_id}/permissions
# ==============================================================
@pytest.mark.asyncio
async def test_api_assign_role_permissions_replaces_and_deduplicates(
    api_client, db_session
):
    """ADMIN gÃ¡n Ä‘á»“ng loáº¡t quyá»n (ghi Ä‘Ã¨ quyá»n cÅ© & khá»­ trÃ¹ng láº·p) -> 200"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    suffix = uuid.uuid4().hex[:8].lower()

    role = Role(
        role_name=f"TEMP_ASSIGN_{suffix.upper()}",
        description="Assign test role",
        is_active=True,
    )
    perm1 = Permission(permission_name=f"assign_p1_{suffix}", is_active=True)
    perm2 = Permission(permission_name=f"assign_p2_{suffix}", is_active=True)
    perm3 = Permission(permission_name=f"assign_p3_{suffix}", is_active=True)
    db_session.add_all([role, perm1, perm2, perm3])
    await db_session.flush()

    # GÃ¡n sáºµn perm1 trÆ°á»›c Ä‘Ã³
    db_session.add(RolePermission(role_id=role.role_id, permission_id=perm1.permission_id))
    await db_session.commit()

    role_id = role.role_id
    p1, p2, p3 = perm1.permission_id, perm2.permission_id, perm3.permission_id

    try:
        res = await api_client.put(
            f"/api/v1/roles/{role_id}/permissions",
            json={"permission_ids": [p2, p3, p2]},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True
        returned_ids = [p["permission_id"] for p in body["data"]["permissions"]]
        assert returned_ids == sorted([p2, p3])
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(RolePermission).where(RolePermission.role_id == role_id)
        )
        await db_session.execute(delete(Role).where(Role.role_id == role_id))
        await db_session.execute(
            delete(Permission).where(Permission.permission_id.in_([p1, p2, p3]))
        )
        await db_session.commit()


@pytest.mark.parametrize(
    "role_id,payload",
    [
        (0, {"permission_ids": [1]}),
        (-1, {"permission_ids": [1]}),
        (1, {"permission_ids": []}),
        (1, {"permission_ids": [0]}),
        (1, {"permission_ids": [999999]}),
    ],
)
@pytest.mark.asyncio
async def test_api_assign_role_permissions_bad_request(api_client, role_id, payload):
    """role_id <= 0, permission_ids rá»—ng, hoáº·c chá»©a ID khÃ´ng há»£p lá»‡/khÃ´ng tá»“n táº¡i -> 400"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    res = await api_client.put(
        f"/api/v1/roles/{role_id}/permissions",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_api_assign_role_permissions_inactive_permission_bad_request(
    api_client, db_session, temp_role
):
    """Chá»©a permission_id Ä‘Ã£ bá»‹ vÃ´ hiá»‡u hÃ³a (is_active=False) -> 400"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    inactive_perm = Permission(
        permission_name=f"inactive_assign_{uuid.uuid4().hex[:8]}",
        is_active=False,
    )
    db_session.add(inactive_perm)
    await db_session.commit()
    await db_session.refresh(inactive_perm)
    pid = inactive_perm.permission_id

    try:
        res = await api_client.put(
            f"/api/v1/roles/{temp_role.role_id}/permissions",
            json={"permission_ids": [pid]},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 400
    finally:
        await db_session.rollback()
        await db_session.execute(delete(Permission).where(Permission.permission_id == pid))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_assign_role_permissions_role_not_found_and_forbidden(api_client):
    """Role khÃ´ng tá»“n táº¡i -> 404; non-admin -> 403; thiáº¿u token -> 401/403"""
    admin_token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    res_404 = await api_client.put(
        "/api/v1/roles/999999/permissions",
        json={"permission_ids": [1]},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_404.status_code == 404

    user_token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    res_403 = await api_client.put(
        "/api/v1/roles/1/permissions",
        json={"permission_ids": [1]},
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_403.status_code == 403

    res_no_auth = await api_client.put(
        "/api/v1/roles/1/permissions",
        json={"permission_ids": [1]},
    )
    assert res_no_auth.status_code in (401, 403)
