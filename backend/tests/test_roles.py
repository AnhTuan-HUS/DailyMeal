from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
import uuid

import jwt
import pytest
import pytest_asyncio
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from redis.exceptions import RedisError
from sqlalchemy import delete, select

from app.api.deps import get_current_user, require_roles
from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.models import Permission, Role, RolePermission, User
from app.repositories import role_repo
from app.schemas.role_permission import RoleCreate, RoleUpdate
from app.services import role_service
from app.services.redis_service import redis_service


def _unique_role_name(prefix: str = "TEST_ROLE") -> str:
    """Tạo tên role duy nhất hợp lệ theo quy chuẩn [A-Z][A-Z0-9_]*."""
    return f"{prefix}_{uuid.uuid4().hex[:8].upper()}"


async def _check_admin(db_session, token: str):
    """Kiểm tra xác thực và vai trò ADMIN thông qua dependency dùng chung."""
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
    current_user = await get_current_user(credentials=creds, db=db_session)
    return await require_roles("ADMIN")(current_user=current_user, db=db_session)


@pytest_asyncio.fixture
async def cleanup_roles(db_session):
    """Theo dõi và xóa các role tạm được tạo trong quá trình test."""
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
    """Tạo user tạm có role CONTENT_EDITOR (role_id=2) và dọn dẹp sau khi test."""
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
    """Test tìm thấy role hợp lệ theo role_id trong DB"""
    role = await role_repo.get_role_by_id(db_session, role_id=1)

    assert role is not None
    assert role.role_id == 1
    assert role.role_name == "ADMIN"


@pytest.mark.asyncio
async def test_repo_get_role_by_id_not_found(db_session):
    """Test tìm role với id không tồn tại -> trả về None"""
    role = await role_repo.get_role_by_id(db_session, role_id=999999)

    assert role is None


@pytest.mark.asyncio
async def test_repo_get_list_role_success(db_session):
    """Test lấy danh sách tất cả role từ DB"""
    roles = await role_repo.get_list_role(db_session)

    assert isinstance(roles, list)
    assert len(roles) >= 3
    assert {"ADMIN", "CONTENT_EDITOR", "GENERAL_USER"} <= {r.role_name for r in roles}


# ==============================================================
# 2. TEST SERVICE (role_service.list_role)
# ==============================================================
@pytest.mark.asyncio
async def test_service_list_role_admin_success(db_session):
    """Test service cho phép ADMIN lấy danh sách vai trò"""
    roles = await role_service.list_role(db_session)

    assert isinstance(roles, list)
    assert {"ADMIN", "CONTENT_EDITOR", "GENERAL_USER"} <= {r.role_name for r in roles}


@pytest.mark.asyncio
async def test_service_list_role_general_user_forbidden(db_session):
    """Test user thường (GENERAL_USER) gọi service -> ném lỗi 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_list_role_editor_forbidden(db_session, temp_editor_user):
    """Test CONTENT_EDITOR gọi service -> ném lỗi 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )

    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_list_role_missing_role_not_found(db_session):
    """Test không tìm thấy role của user -> ném lỗi 403 Forbidden"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.api.deps.user_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_list_role_invalid_token(db_session):
    """Test token không hợp lệ -> ném lỗi 401 Unauthorized"""
    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, "invalid_token_string")

    assert exc_info.value.status_code == 401


# ==============================================================
# 3. TEST API GET /api/v1/roles
# ==============================================================
@pytest.mark.asyncio
async def test_api_list_roles_admin_success(api_client):
    """Test ADMIN gọi GET /api/v1/roles -> 200 và trả về đủ danh sách role"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Lấy danh sách vai trò thành công"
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
    """Test user thường gọi GET /api/v1/roles -> 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_api_list_roles_editor_forbidden(api_client, temp_editor_user):
    """Test CONTENT_EDITOR gọi GET /api/v1/roles -> 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_api_list_roles_missing_token(api_client):
    """Test gọi GET /api/v1/roles không gửi token -> 401/403"""
    res = await api_client.get("/api/v1/roles")

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_list_roles_invalid_token(api_client):
    """Test gọi GET /api/v1/roles với token rác -> 401 Unauthorized"""
    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": "Bearer token_khong_hop_le"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_list_roles_expired_token(api_client):
    """Test gọi GET /api/v1/roles với token đã hết hạn -> 401 Unauthorized"""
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
    """Test gọi GET /api/v1/roles với token đã bị đưa vào blacklist -> 401 Unauthorized"""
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
    """Test token hợp lệ nhưng user_id không tồn tại trong DB -> 404 Not Found"""
    token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.asyncio
async def test_api_list_roles_missing_role_not_found(api_client):
    """Test role của user không tồn tại -> 403 Forbidden"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.api.deps.user_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        res = await api_client.get(
            "/api/v1/roles",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_api_list_roles_redis_unavailable(api_client):
    """Test Redis gặp sự cố khi kiểm tra blacklist -> 503 Service Unavailable"""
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
    """Test kiểm tra role đã tồn tại (không phân biệt hoa/thường) -> True"""
    assert await role_repo.check_role_exits(db_session, "ADMIN") is True
    assert await role_repo.check_role_exits(db_session, "admin") is True


@pytest.mark.asyncio
async def test_repo_check_role_exits_false(db_session):
    """Test kiểm tra role chưa tồn tại -> False"""
    assert (
        await role_repo.check_role_exits(db_session, _unique_role_name("MISSING"))
        is False
    )


@pytest.mark.asyncio
async def test_repo_create_new_role_success(db_session, cleanup_roles):
    """Test tạo role mới trực tiếp qua repository và lưu vào DB"""
    role_name = _unique_role_name()
    cleanup_roles.append(role_name)

    created = await role_repo.create_new_role(db_session, role_name, "Mô tả test")

    assert isinstance(created.role_id, int)
    assert created.role_name == role_name
    assert created.description == "Mô tả test"
    assert await role_repo.get_role_by_id(db_session, created.role_id) is not None


# ==============================================================
# 5. TEST SERVICE - CREATE ROLE (role_service.create_role)
# ==============================================================
@pytest.mark.asyncio
async def test_service_create_role_admin_success(db_session, cleanup_roles):
    """Test ADMIN tạo role mới qua service (tự chuẩn hóa tên in hoa)"""
    role_name = _unique_role_name()
    cleanup_roles.append(role_name)
    payload = RoleCreate(role_name=f"  {role_name.lower()}  ", description="Service test")

    created = await role_service.create_role(db_session, payload)

    assert isinstance(created.role_id, int)
    assert created.role_name == role_name
    assert created.description == "Service test"


@pytest.mark.asyncio
async def test_service_create_role_duplicate_conflict(db_session):
    """Test ADMIN tạo role trùng tên -> ném lỗi 409 Conflict"""
    payload = RoleCreate(role_name="admin", description="Dup")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.create_role(db_session, payload)

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "Role đã tồn tại!"


@pytest.mark.asyncio
async def test_service_create_role_general_user_forbidden(db_session):
    """Test GENERAL_USER tạo role -> ném lỗi 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_create_role_editor_forbidden(db_session, temp_editor_user):
    """Test CONTENT_EDITOR tạo role -> ném lỗi 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )

    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_create_role_missing_role_not_found(db_session):
    """Test không tìm thấy role của user hiện tại -> ném lỗi 403 Forbidden"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.api.deps.user_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_create_role_invalid_token(db_session):
    """Test token không hợp lệ khi tạo role -> ném lỗi 401 Unauthorized"""
    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, "invalid_token_string")

    assert exc_info.value.status_code == 401


# ==============================================================
# 6. TEST API POST /api/v1/roles
# ==============================================================
@pytest.mark.asyncio
async def test_api_create_role_admin_success(api_client, db_session, cleanup_roles):
    """Test ADMIN gọi POST /api/v1/roles -> 201 và lưu role vào DB"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    role_name = _unique_role_name()
    cleanup_roles.append(role_name)

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "Vai trò kiểm thử"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 201
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Tạo vai trò mới thành công"
    assert isinstance(body["data"]["role_id"], int)
    assert body["data"]["role_name"] == role_name
    assert body["data"]["description"] == "Vai trò kiểm thử"
    assert await role_repo.check_role_exits(db_session, role_name) is True


@pytest.mark.asyncio
async def test_api_create_role_normalizes_name_and_optional_description(
    api_client, db_session, cleanup_roles
):
    """Test tự chuẩn hóa role_name và cho phép bỏ trống description -> 201"""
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
    """Test tạo role trùng với role đã có -> 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "Trùng tên"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 409
    assert res.json()["detail"] == "Role đã tồn tại!"


@pytest.mark.parametrize(
    "bad_name",
    ["", "   ", "123_ROLE", "ROLE-NAME", "ROLE NAME", "ROLE@1", "A" * 51],
)
@pytest.mark.asyncio
async def test_api_create_role_invalid_role_name(api_client, bad_name):
    """Test role_name không hợp lệ -> 422 Unprocessable Entity"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": bad_name, "description": "Sai định dạng"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_create_role_missing_role_name_field(api_client):
    """Test thiếu trường role_name -> 422 Unprocessable Entity"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"description": "Thiếu tên"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_create_role_general_user_forbidden(api_client, db_session):
    """Test user thường gọi POST /api/v1/roles -> 403 và không tạo trong DB"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    role_name = _unique_role_name()

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "Không có quyền"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"
    assert await role_repo.check_role_exits(db_session, role_name) is False


@pytest.mark.asyncio
async def test_api_create_role_editor_forbidden(
    api_client, db_session, temp_editor_user
):
    """Test CONTENT_EDITOR gọi POST /api/v1/roles -> 403 và không tạo trong DB"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )
    role_name = _unique_role_name()

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": role_name, "description": "Không có quyền"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"
    assert await role_repo.check_role_exits(db_session, role_name) is False


@pytest.mark.asyncio
async def test_api_create_role_missing_token(api_client):
    """Test gọi POST /api/v1/roles không gửi token -> 401/403"""
    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "Thiếu token"},
    )

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_create_role_invalid_token(api_client):
    """Test gọi POST /api/v1/roles với token rác -> 401 Unauthorized"""
    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "Token rác"},
        headers={"Authorization": "Bearer token_khong_hop_le"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_create_role_expired_token(api_client):
    """Test gọi POST /api/v1/roles với token đã hết hạn -> 401 Unauthorized"""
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
        json={"role_name": _unique_role_name(), "description": "Token hết hạn"},
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_create_role_blacklisted_token(api_client):
    """Test gọi POST /api/v1/roles với token đã bị blacklist -> 401 Unauthorized"""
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
    """Test token hợp lệ nhưng user không tồn tại trong DB -> 404 Not Found"""
    token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/roles",
        json={"role_name": _unique_role_name(), "description": "User không tồn tại"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.asyncio
async def test_api_create_role_missing_role_not_found(api_client):
    """Test role của user hiện tại không tồn tại -> 403 Forbidden"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.api.deps.user_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        res = await api_client.post(
            "/api/v1/roles",
            json={"role_name": _unique_role_name(), "description": "Missing role"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_api_create_role_redis_unavailable(api_client):
    """Test Redis gặp sự cố khi kiểm tra blacklist -> 503 Service Unavailable"""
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
    """Tạo role tạm phục vụ test update và tự động xóa sau khi test xong."""
    role = Role(
        role_name=_unique_role_name("TEMP_UPDATE"),
        description="Mô tả ban đầu",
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
    """Test cập nhật tên và mô tả role trực tiếp qua repository"""
    new_name = _unique_role_name("UPDATED_REPO")
    cleanup_roles.append(new_name)

    updated = await role_repo.update_role(
        db_session, temp_role.role_id, new_name, "Mô tả mới từ repo"
    )

    assert updated is not None
    assert updated.role_id == temp_role.role_id
    assert updated.role_name == new_name
    assert updated.description == "Mô tả mới từ repo"


@pytest.mark.asyncio
async def test_repo_update_role_not_found(db_session):
    """Test cập nhật role với role_id không tồn tại -> trả về None"""
    updated = await role_repo.update_role(
        db_session, 999999, _unique_role_name("MISSING"), "Mô tả"
    )

    assert updated is None


# ==============================================================
# 8. TEST SERVICE - UPDATE ROLE (role_service.update_role)
# ==============================================================
@pytest.mark.asyncio
async def test_service_update_role_admin_success(db_session, temp_role, cleanup_roles):
    """Test ADMIN cập nhật tên và mô tả role qua service"""
    new_name = _unique_role_name("UPDATED_SVC")
    cleanup_roles.append(new_name)
    payload = RoleUpdate(
        role_name=f"  {new_name.lower()}  ",
        description="Mô tả mới qua service",
    )

    updated = await role_service.update_role(db_session, temp_role.role_id, payload)

    assert updated is not None
    assert updated.role_id == temp_role.role_id
    assert updated.role_name == new_name
    assert updated.description == "Mô tả mới qua service"


@pytest.mark.asyncio
async def test_service_update_role_only_description_success(db_session, temp_role):
    """Test chỉ cập nhật mô tả -> giữ nguyên role_name cũ"""
    payload = RoleUpdate(description="Chỉ đổi mô tả")

    updated = await role_service.update_role(db_session, temp_role.role_id, payload)

    assert updated is not None
    assert updated.role_name == temp_role.role_name
    assert updated.description == "Chỉ đổi mô tả"


@pytest.mark.asyncio
async def test_service_update_role_not_found(db_session):
    """Test cập nhật role_id không tồn tại -> ném lỗi 404 Not Found"""
    payload = RoleUpdate(description="Mô tả mới")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, 999999, payload)

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Không tìm thấy vai trò!"


@pytest.mark.asyncio
async def test_service_update_role_no_changes_bad_request(db_session, temp_role):
    """Test dữ liệu cập nhật giống hệt dữ liệu cũ -> ném lỗi 400 Bad Request"""
    payload = RoleUpdate(
        role_name=temp_role.role_name,
        description=temp_role.description,
    )

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, temp_role.role_id, payload)

    assert exc_info.value.status_code == 400
    assert exc_info.value.detail == "Thông tin cập nhật không có thay đổi nào!"


@pytest.mark.asyncio
async def test_service_update_role_cannot_rename_admin(db_session):
    """Test không cho phép đổi tên vai trò hệ thống ADMIN -> ném lỗi 400"""
    payload = RoleUpdate(role_name="SUPER_ADMIN")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, 1, payload)

    assert exc_info.value.status_code == 400
    assert exc_info.value.detail == "Không thể đổi tên vai trò ADMIN!"


@pytest.mark.asyncio
async def test_service_update_role_duplicate_name_conflict(db_session, temp_role):
    """Test đổi tên role trùng với role khác đã tồn tại -> ném lỗi 409 Conflict"""
    payload = RoleUpdate(role_name="general_user")

    with pytest.raises(HTTPException) as exc_info:
        await role_service.update_role(db_session, temp_role.role_id, payload)

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "Role đã tồn tại!"


@pytest.mark.asyncio
async def test_service_update_role_general_user_forbidden(db_session, temp_role):
    """Test GENERAL_USER cập nhật role -> ném lỗi 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_update_role_editor_forbidden(
    db_session, temp_role, temp_editor_user
):
    """Test CONTENT_EDITOR cập nhật role -> ném lỗi 403 Forbidden"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )

    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_service_update_role_invalid_token(db_session, temp_role):
    """Test token không hợp lệ khi cập nhật role -> ném lỗi 401 Unauthorized"""
    with pytest.raises(HTTPException) as exc_info:
        await _check_admin(db_session, "invalid_token_string")

    assert exc_info.value.status_code == 401


# ==============================================================
# 9. TEST API PUT /api/v1/roles/{role_id}
# ==============================================================
@pytest.mark.asyncio
async def test_api_update_role_admin_success(
    api_client, db_session, temp_role, cleanup_roles
):
    """Test ADMIN gọi PUT /api/v1/roles/{role_id} đổi cả tên và mô tả -> 200"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    new_name = _unique_role_name("UPDATED_API")
    cleanup_roles.append(new_name)

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={
            "role_name": f"  {new_name.lower()}  ",
            "description": "Mô tả cập nhật mới",
        },
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Cập nhật vai trò thành công"
    assert body["data"]["role_id"] == temp_role.role_id
    assert body["data"]["role_name"] == new_name
    assert body["data"]["description"] == "Mô tả cập nhật mới"

    await db_session.refresh(temp_role)
    assert temp_role.role_name == new_name
    assert temp_role.description == "Mô tả cập nhật mới"


@pytest.mark.asyncio
async def test_api_update_role_only_description_success(
    api_client, db_session, temp_role
):
    """Test chỉ gửi description -> giữ nguyên role_name cũ và lưu mô tả mới"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    original_name = temp_role.role_name

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Mô tả mới cho vai trò"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["data"]["role_name"] == original_name
    assert body["data"]["description"] == "Mô tả mới cho vai trò"

    await db_session.refresh(temp_role)
    assert temp_role.role_name == original_name
    assert temp_role.description == "Mô tả mới cho vai trò"


@pytest.mark.asyncio
async def test_api_update_role_only_role_name_success(
    api_client, db_session, temp_role, cleanup_roles
):
    """Test chỉ gửi role_name -> giữ nguyên description cũ và lưu tên mới"""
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
    """Test cập nhật role_id không tồn tại -> 404 Not Found"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        "/api/v1/roles/999999",
        json={"description": "Không tồn tại"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404
    assert res.json()["detail"] == "Không tìm thấy vai trò!"


@pytest.mark.asyncio
async def test_api_update_role_no_changes_bad_request(api_client, temp_role):
    """Test gửi dữ liệu trống hoặc giống hệt dữ liệu cũ -> 400 Bad Request"""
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
    assert res_same.json()["detail"] == "Thông tin cập nhật không có thay đổi nào!"


@pytest.mark.asyncio
async def test_api_update_role_cannot_rename_admin(api_client):
    """Test đổi tên vai trò ADMIN -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        "/api/v1/roles/1",
        json={"role_name": "SUPER_ADMIN"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400
    assert res.json()["detail"] == "Không thể đổi tên vai trò ADMIN!"


@pytest.mark.parametrize("dup_name", ["ADMIN", "general_user"])
@pytest.mark.asyncio
async def test_api_update_role_duplicate_name_conflict(api_client, temp_role, dup_name):
    """Test đổi tên role trùng với role khác -> 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"role_name": dup_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 409
    assert res.json()["detail"] == "Role đã tồn tại!"


@pytest.mark.parametrize(
    "bad_name",
    ["", "   ", "123_ROLE", "ROLE-NAME", "ROLE NAME", "ROLE@1", "A" * 51],
)
@pytest.mark.asyncio
async def test_api_update_role_invalid_role_name(api_client, temp_role, bad_name):
    """Test role_name mới sai định dạng -> 422 Unprocessable Entity"""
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
    """Test user thường gọi PUT /api/v1/roles/{role_id} -> 403 và không đổi DB"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    original_description = temp_role.description

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Cố tình sửa"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"
    await db_session.refresh(temp_role)
    assert temp_role.description == original_description


@pytest.mark.asyncio
async def test_api_update_role_editor_forbidden(
    api_client, db_session, temp_role, temp_editor_user
):
    """Test CONTENT_EDITOR gọi PUT /api/v1/roles/{role_id} -> 403 và không đổi DB"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )
    original_description = temp_role.description

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Cố tình sửa"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"
    await db_session.refresh(temp_role)
    assert temp_role.description == original_description


@pytest.mark.asyncio
async def test_api_update_role_missing_token(api_client, temp_role):
    """Test gọi PUT /api/v1/roles/{role_id} không gửi token -> 401/403"""
    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Thiếu token"},
    )

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_update_role_invalid_token(api_client, temp_role):
    """Test gọi PUT /api/v1/roles/{role_id} với token rác -> 401 Unauthorized"""
    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Token rác"},
        headers={"Authorization": "Bearer token_khong_hop_le"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_role_expired_token(api_client, temp_role):
    """Test gọi PUT /api/v1/roles/{role_id} với token hết hạn -> 401 Unauthorized"""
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
        json={"description": "Token hết hạn"},
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_role_blacklisted_token(api_client, temp_role):
    """Test gọi PUT /api/v1/roles/{role_id} với token bị blacklist -> 401"""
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
    """Test token hợp lệ nhưng user không tồn tại trong DB -> 404 Not Found"""
    token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "User không tồn tại"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.asyncio
async def test_api_update_role_missing_role_not_found(api_client, temp_role):
    """Test role của user hiện tại không tồn tại -> 403 Forbidden"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.api.deps.user_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        res = await api_client.put(
            f"/api/v1/roles/{temp_role.role_id}",
            json={"description": "Missing role"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 403
    assert res.json()["detail"] == "Bạn không có quyền thực hiện thao tác này"


@pytest.mark.asyncio
async def test_api_update_role_redis_unavailable(api_client, temp_role):
    """Test Redis gặp sự cố khi kiểm tra blacklist -> 503 Service Unavailable"""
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
    """Test kiểm tra user theo role và bật/tắt is_active qua repository"""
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
    """Test ADMIN xóa mềm role (is_active=False) rồi rollback lại (is_active=True)"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    # 1. Xóa mềm thành công
    res_del = await api_client.delete(
        f"/api/v1/roles/{temp_role.role_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del.status_code == 200
    assert res_del.json()["success"] is True

    await db_session.refresh(temp_role)
    assert temp_role.is_active is False

    # 2. Danh sách mặc định không chứa role đã xóa mềm; include_inactive=true thì có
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

    # 3. Không cho cập nhật role đang bị vô hiệu hóa
    res_update_inactive = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"description": "Thử sửa khi đã xóa"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_update_inactive.status_code == 400

    # 4. Xóa lại lần nữa khi đã is_active=False -> 400
    res_del_again = await api_client.delete(
        f"/api/v1/roles/{temp_role.role_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del_again.status_code == 400

    # 5. Rollback khôi phục lại role -> 200 & is_active=True
    res_rollback = await api_client.patch(
        f"/api/v1/roles/{temp_role.role_id}/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rollback.status_code == 200
    assert res_rollback.json()["data"]["is_active"] is True

    await db_session.refresh(temp_role)
    assert temp_role.is_active is True

    # 6. Rollback lại khi đang active -> 400
    res_rollback_again = await api_client.patch(
        f"/api/v1/roles/{temp_role.role_id}/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rollback_again.status_code == 400


@pytest.mark.parametrize("system_role_id", [1, 3])
@pytest.mark.asyncio
async def test_api_delete_system_roles_blocked(api_client, system_role_id):
    """Test không cho xóa vai trò hệ thống ADMIN (1) và GENERAL_USER (3) -> 400"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.delete(
        f"/api/v1/roles/{system_role_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400
    assert res.json()["detail"] == "Không thể xóa vai trò mặc định của hệ thống!"


@pytest.mark.asyncio
async def test_api_delete_role_in_use_conflict(api_client, db_session, temp_role):
    """Test chặn xóa role đang có user sử dụng -> 409 Conflict"""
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
        assert res.json()["detail"] == "Không thể xóa vai trò đang được sử dụng bởi người dùng!"
        await db_session.refresh(temp_role)
        assert temp_role.is_active is True
    finally:
        await db_session.rollback()
        await db_session.execute(delete(User).where(User.user_id == user_id))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_delete_and_rollback_not_found(api_client):
    """Test xóa và rollback role không tồn tại -> 404 Not Found"""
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
    """Test user thường không được xóa hoặc rollback role -> 403 Forbidden"""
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
    """Test không cho phép đổi tên vai trò mặc định GENERAL_USER -> 400"""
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
    assert res.json()["detail"] == "Không thể đổi tên vai trò GENERAL_USER!"


@pytest.mark.asyncio
async def test_api_update_role_clear_description_to_null(
    api_client, db_session, temp_role
):
    """Test gửi description=None khi cập nhật role -> xóa mô tả về null"""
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
    """Test gửi role_name=None tường minh -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/roles/{temp_role.role_id}",
        json={"role_name": None},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.asyncio
async def test_service_require_admin_inactive_role_forbidden(db_session):
    """Test tài khoản có role ADMIN nhưng đã bị vô hiệu hóa (is_active=False) -> 403"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    inactive_admin = Role(role_id=1, role_name="ADMIN", is_active=False)

    with patch(
        "app.api.deps.user_repo.get_role_by_id",
        new=AsyncMock(return_value=inactive_admin),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await _check_admin(db_session, token)

    assert exc_info.value.status_code == 403


@pytest.mark.asyncio
async def test_repo_check_role_exits_case_insensitive_db_value(db_session):
    """Test check_role_exits khớp không phân biệt hoa/thường ngay cả khi DB lưu chữ thường"""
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
    """ADMIN xem quyền của role active -> 200 và chỉ trả về các permission đang hoạt động"""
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
    """Role active chưa gán quyền nào -> 200 với permissions=[]"""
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
    """Role không tồn tại hoặc đã bị vô hiệu hóa (is_active=False) -> đều trả 404"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res_missing = await api_client.get(
        "/api/v1/roles/999999/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_missing.status_code == 404
    assert res_missing.json()["detail"] == "Không tìm thấy vai trò!"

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
        assert res_inactive.json()["detail"] == "Không tìm thấy vai trò!"
    finally:
        await db_session.rollback()
        await db_session.execute(delete(Role).where(Role.role_id == inactive_role_id))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_get_role_permissions_auth_and_forbidden(api_client):
    """Thiếu token -> 401/403; user thường gọi -> 403"""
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
    """ADMIN gán đồng loạt quyền (ghi đè quyền cũ & khử trùng lặp) -> 200"""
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

    # Gán sẵn perm1 trước đó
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
    """role_id <= 0, permission_ids rỗng, hoặc chứa ID không hợp lệ/không tồn tại -> 400"""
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
    """Chứa permission_id đã bị vô hiệu hóa (is_active=False) -> 400"""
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
    """Role không tồn tại -> 404; non-admin -> 403; thiếu token -> 401/403"""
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


# ==============================================================
# 13. TEST API DELETE /api/v1/roles/{role_id}/permissions/{permission_id}
# ==============================================================
@pytest.mark.asyncio
async def test_api_remove_role_permission_success_including_inactive_permission(
    api_client, db_session
):
    """ADMIN gỡ được cả permission active lẫn permission đã bị vô hiệu hóa khỏi role -> 200"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    suffix = uuid.uuid4().hex[:8].lower()

    role = Role(
        role_name=f"TEMP_DEL_PERM_{suffix.upper()}",
        description="Delete perm test role",
        is_active=True,
    )
    inactive_perm = Permission(
        permission_name=f"temp_del_inactive_{suffix}",
        is_active=False,
    )
    db_session.add_all([role, inactive_perm])
    await db_session.flush()

    db_session.add(
        RolePermission(role_id=role.role_id, permission_id=inactive_perm.permission_id)
    )
    await db_session.commit()

    role_id = role.role_id
    pid = inactive_perm.permission_id

    try:
        res = await api_client.delete(
            f"/api/v1/roles/{role_id}/permissions/{pid}",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 200
        assert res.json()["success"] is True

        remaining = (
            await db_session.execute(
                select(RolePermission).where(
                    RolePermission.role_id == role_id,
                    RolePermission.permission_id == pid,
                )
            )
        ).scalar_one_or_none()
        assert remaining is None
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(RolePermission).where(RolePermission.role_id == role_id)
        )
        await db_session.execute(delete(Role).where(Role.role_id == role_id))
        await db_session.execute(delete(Permission).where(Permission.permission_id == pid))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_remove_role_permission_not_assigned_and_not_found(
    api_client, temp_role
):
    """Chưa gán cho role, role không tồn tại, hoặc permission không tồn tại -> 404"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res_not_assigned = await api_client.delete(
        f"/api/v1/roles/{temp_role.role_id}/permissions/1",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_not_assigned.status_code == 404

    res_no_role = await api_client.delete(
        "/api/v1/roles/999999/permissions/1",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_no_role.status_code == 404

    res_no_perm = await api_client.delete(
        f"/api/v1/roles/{temp_role.role_id}/permissions/999999",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_no_perm.status_code == 404


@pytest.mark.parametrize("role_id,perm_id", [(0, 1), (1, 0), (-1, 1)])
@pytest.mark.asyncio
async def test_api_remove_role_permission_invalid_ids(api_client, role_id, perm_id):
    """role_id <= 0 hoặc permission_id <= 0 -> 400"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    res = await api_client.delete(
        f"/api/v1/roles/{role_id}/permissions/{perm_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_api_remove_role_permission_auth_and_forbidden(api_client):
    """Thiếu token -> 401/403; non-admin -> 403"""
    res_no_auth = await api_client.delete("/api/v1/roles/1/permissions/1")
    assert res_no_auth.status_code in (401, 403)

    user_token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    res_403 = await api_client.delete(
        "/api/v1/roles/1/permissions/1",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_403.status_code == 403


# ==============================================================
# TEST API GET /api/v1/roles/{role_id} (DB thật)
# ==============================================================
@pytest.mark.asyncio
async def test_api_get_role_by_id_real_db_and_not_found(api_client):
    """GET /api/v1/roles/{role_id} trả dữ liệu thật từ DB và 404 khi không tồn tại."""
    admin_token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    headers = {"Authorization": f"Bearer {admin_token}"}

    res_ok = await api_client.get("/api/v1/roles/1", headers=headers)
    assert res_ok.status_code == 200
    data = res_ok.json()["data"]
    assert data["role_id"] == 1
    assert data["role_name"] == "ADMIN"
    assert data["role_name"] != "ROLE_SAMPLE"

    res_404 = await api_client.get("/api/v1/roles/999999", headers=headers)
    assert res_404.status_code == 404

    user_token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    res_403 = await api_client.get(
        "/api/v1/roles/1",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_403.status_code == 403

