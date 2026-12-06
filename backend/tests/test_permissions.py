from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
import uuid

import jwt
import pytest
import pytest_asyncio
from fastapi import HTTPException
from redis.exceptions import RedisError
from sqlalchemy import delete

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.models import Permission, RolePermission, User
from app.repositories import permission_repo
from app.schemas.role_permission import PermissionCreate, PermissionUpdate
from app.services import permission_service
from app.services.redis_service import redis_service


def _unique_perm_name(prefix: str = "test_perm") -> str:
    """Tạo tên quyền hạn duy nhất hợp lệ theo quy chuẩn [a-z][a-z0-9_]*."""
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


@pytest_asyncio.fixture
async def cleanup_permissions(db_session):
    """Theo dõi và xóa các quyền hạn tạm được tạo trong quá trình test."""
    perm_names: list[str] = []
    try:
        yield perm_names
    finally:
        if perm_names:
            await db_session.rollback()
            await db_session.execute(
                delete(Permission).where(Permission.permission_name.in_(perm_names))
            )
            await db_session.commit()


@pytest_asyncio.fixture
async def temp_editor_user(db_session):
    """Tạo user tạm có role CONTENT_EDITOR và dọn dẹp sau khi test."""
    user = User(
        email=f"test_perm_editor_{uuid.uuid4().hex[:8]}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="Permission Editor Tester",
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
# 1. TEST REPOSITORY - GET PERMISSIONS (permission_repo)
# ==============================================================
@pytest.mark.asyncio
async def test_repo_get_permission_by_id_success(db_session):
    """Test tìm thấy quyền hạn hợp lệ theo permission_id trong DB"""
    perm = await permission_repo.get_permission_by_id(db_session, permission_id=1)

    assert perm is not None
    assert perm.permission_id == 1
    assert perm.permission_name == "manage_users"


@pytest.mark.asyncio
async def test_repo_get_permission_by_id_not_found(db_session):
    """Test tìm quyền hạn với id không tồn tại -> trả về None"""
    perm = await permission_repo.get_permission_by_id(db_session, permission_id=999999)

    assert perm is None


@pytest.mark.asyncio
async def test_repo_get_list_permissions_success(db_session):
    """Test lấy danh sách quyền hạn đang hoạt động từ DB"""
    perms = await permission_repo.get_list_permissions(db_session)

    assert isinstance(perms, list)
    assert len(perms) >= 7
    assert {"manage_users", "manage_recipes", "view_ingredients"} <= {
        p.permission_name for p in perms
    }


# ==============================================================
# 2. TEST SERVICE - LIST & GET PERMISSION (permission_service)
# ==============================================================
@pytest.mark.asyncio
async def test_service_list_permissions_admin_success(db_session):
    """Test ADMIN lấy danh sách quyền hạn thành công"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    perms = await permission_service.list_permissions(db_session, token)

    assert isinstance(perms, list)
    assert len(perms) >= 7
    assert "manage_users" in {p.permission_name for p in perms}


@pytest.mark.asyncio
async def test_service_list_permissions_general_user_forbidden(db_session):
    """Test user thường lấy danh sách quyền hạn -> ném lỗi 403 Forbidden"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    with pytest.raises(HTTPException) as exc_info:
        await permission_service.list_permissions(db_session, token)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Người dùng không có quyền admin!"


@pytest.mark.asyncio
async def test_service_get_permission_success_and_not_found(db_session):
    """Test ADMIN xem chi tiết quyền hạn hợp lệ và 404 khi không tồn tại"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    perm = await permission_service.get_permission(db_session, token, 1)
    assert perm.permission_id == 1
    assert perm.permission_name == "manage_users"

    with pytest.raises(HTTPException) as exc_info:
        await permission_service.get_permission(db_session, token, 999999)

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Không tìm thấy quyền hạn!"


# ==============================================================
# 3. TEST API - GET /api/v1/permissions & GET /{permission_id}
# ==============================================================
@pytest.mark.asyncio
async def test_api_list_permissions_admin_success(api_client):
    """Test ADMIN gọi GET /api/v1/permissions -> 200 và trả về danh sách quyền"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Lấy danh sách quyền hạn thành công"
    assert isinstance(body["data"], list)
    assert len(body["data"]) >= 7
    for item in body["data"]:
        assert "permission_id" in item
        assert "permission_name" in item
        assert "description" in item
        assert "is_active" in item


@pytest.mark.asyncio
async def test_api_get_permission_by_id_admin_success(api_client):
    """Test ADMIN gọi GET /api/v1/permissions/1 -> 200"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/permissions/1",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["data"]["permission_id"] == 1
    assert body["data"]["permission_name"] == "manage_users"


@pytest.mark.asyncio
async def test_api_get_permission_by_id_not_found(api_client):
    """Test ADMIN gọi GET /api/v1/permissions/999999 -> 404"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/permissions/999999",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404
    assert res.json()["detail"] == "Không tìm thấy quyền hạn!"


@pytest.mark.asyncio
async def test_api_list_permissions_general_user_forbidden(api_client):
    """Test user thường gọi GET /api/v1/permissions -> 403"""
    token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})

    res = await api_client.get(
        "/api/v1/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Người dùng không có quyền admin!"


@pytest.mark.asyncio
async def test_api_list_permissions_editor_forbidden(api_client, temp_editor_user):
    """Test CONTENT_EDITOR gọi GET /api/v1/permissions -> 403"""
    token = create_access_token(
        {"sub": str(temp_editor_user.user_id), "email": temp_editor_user.email}
    )

    res = await api_client.get(
        "/api/v1/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403
    assert res.json()["detail"] == "Người dùng không có quyền admin!"


@pytest.mark.asyncio
async def test_api_list_permissions_missing_token(api_client):
    """Test gọi GET /api/v1/permissions không có token -> 401/403"""
    res = await api_client.get("/api/v1/permissions")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_list_permissions_invalid_token(api_client):
    """Test gọi GET /api/v1/permissions với token rác -> 401"""
    res = await api_client.get(
        "/api/v1/permissions",
        headers={"Authorization": "Bearer token_khong_hop_le"},
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_list_permissions_expired_token(api_client):
    """Test gọi GET /api/v1/permissions với token hết hạn -> 401"""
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
        "/api/v1/permissions",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_list_permissions_blacklisted_token(api_client):
    """Test gọi GET /api/v1/permissions với token bị blacklist -> 401"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    payload = decode_access_token(token)
    assert payload is not None
    await redis_service.add_token_to_blacklist(jti=payload["jti"], ttl_seconds=60)

    res = await api_client.get(
        "/api/v1/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_list_permissions_user_and_role_not_found(api_client):
    """Test user không tồn tại hoặc mất role -> 404"""
    ghost_token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})
    res_user = await api_client.get(
        "/api/v1/permissions",
        headers={"Authorization": f"Bearer {ghost_token}"},
    )
    assert res_user.status_code == 404

    admin_token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    with patch(
        "app.services.role_service.role_repo.get_role_by_id",
        new=AsyncMock(return_value=None),
    ):
        res_role = await api_client.get(
            "/api/v1/permissions",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
    assert res_role.status_code == 404


@pytest.mark.asyncio
async def test_api_list_permissions_redis_unavailable(api_client):
    """Test Redis lỗi khi kiểm tra blacklist -> 503"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    with patch(
        "app.services.user_service.redis_service.is_token_blacklisted",
        new=AsyncMock(side_effect=RedisError("Redis down")),
    ):
        res = await api_client.get(
            "/api/v1/permissions",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 503


# ==============================================================
# 4. TEST REPOSITORY & SERVICE - CREATE PERMISSION
# ==============================================================
@pytest.mark.asyncio
async def test_repo_check_permission_exists_and_create(db_session, cleanup_permissions):
    """Test kiểm tra trùng quyền hạn (không phân biệt hoa/thường) và tạo mới"""
    assert await permission_repo.check_permission_exists(db_session, "manage_users") is True
    assert await permission_repo.check_permission_exists(db_session, "MANAGE_USERS") is True
    assert (
        await permission_repo.check_permission_exists(
            db_session, _unique_perm_name("missing")
        )
        is False
    )

    perm_name = _unique_perm_name()
    cleanup_permissions.append(perm_name)
    created = await permission_repo.create_new_permission(
        db_session, perm_name, "Mô tả quyền thử nghiệm"
    )
    assert isinstance(created.permission_id, int)
    assert created.permission_name == perm_name
    assert created.is_active is True


@pytest.mark.asyncio
async def test_service_create_permission_admin_and_validation(
    db_session, cleanup_permissions
):
    """Test ADMIN tạo quyền hạn hợp lệ, chặn sai định dạng 400 và trùng tên 409"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    perm_name = _unique_perm_name("export_report")
    cleanup_permissions.append(perm_name)

    created = await permission_service.create_permission(
        db_session,
        token,
        PermissionCreate(
            permission_name=f"  {perm_name.upper()}  ",
            description="Xuất báo cáo",
        ),
    )
    assert created.permission_name == perm_name

    with pytest.raises(HTTPException) as exc_bad:
        await permission_service.create_permission(
            db_session, token, PermissionCreate(permission_name="bad perm!")
        )
    assert exc_bad.value.status_code == 400

    with pytest.raises(HTTPException) as exc_dup:
        await permission_service.create_permission(
            db_session, token, PermissionCreate(permission_name="MANAGE_USERS")
        )
    assert exc_dup.value.status_code == 409


# ==============================================================
# 5. TEST API - POST /api/v1/permissions
# ==============================================================
@pytest.mark.asyncio
async def test_api_create_permission_admin_success(
    api_client, db_session, cleanup_permissions
):
    """Test ADMIN tạo quyền hạn mới (tự chuẩn hóa chữ thường) -> 201"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    perm_name = _unique_perm_name("audit_log")
    cleanup_permissions.append(perm_name)

    res = await api_client.post(
        "/api/v1/permissions",
        json={
            "permission_name": f"  {perm_name.upper()}  ",
            "description": "Xem nhật ký hệ thống",
        },
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 201
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Tạo quyền hạn mới thành công"
    assert body["data"]["permission_name"] == perm_name
    assert body["data"]["description"] == "Xem nhật ký hệ thống"
    assert body["data"]["is_active"] is True
    assert await permission_repo.check_permission_exists(db_session, perm_name) is True


@pytest.mark.asyncio
async def test_api_create_permission_optional_description(
    api_client, db_session, cleanup_permissions
):
    """Test tạo quyền hạn mới không gửi description -> 201"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    perm_name = _unique_perm_name("view_stats")
    cleanup_permissions.append(perm_name)

    res = await api_client.post(
        "/api/v1/permissions",
        json={"permission_name": perm_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 201
    assert res.json()["data"]["description"] is None
    assert await permission_repo.check_permission_exists(db_session, perm_name) is True


@pytest.mark.parametrize(
    "bad_name",
    ["", "   ", "123_perm", "perm-name", "perm name", "perm@1", "a" * 101],
)
@pytest.mark.asyncio
async def test_api_create_permission_invalid_name_bad_request(api_client, bad_name):
    """Test mã quyền hạn không hợp lệ -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/permissions",
        json={"permission_name": bad_name, "description": "Sai định dạng"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.parametrize("dup_name", ["manage_users", "MANAGE_USERS"])
@pytest.mark.asyncio
async def test_api_create_permission_duplicate_conflict(api_client, dup_name):
    """Test tạo quyền hạn trùng tên trong DB -> 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.post(
        "/api/v1/permissions",
        json={"permission_name": dup_name, "description": "Trùng tên"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 409
    assert res.json()["detail"] == "Quyền hạn đã tồn tại!"


@pytest.mark.asyncio
async def test_api_create_permission_non_admin_forbidden(
    api_client, db_session, temp_editor_user
):
    """Test user thường và CONTENT_EDITOR tạo quyền -> 403 và không ghi DB"""
    perm_name = _unique_perm_name("forbidden_perm")

    for sub, email in [
        ("2", "user@dailymeal.vn"),
        (str(temp_editor_user.user_id), temp_editor_user.email),
    ]:
        token = create_access_token({"sub": sub, "email": email})
        res = await api_client.post(
            "/api/v1/permissions",
            json={"permission_name": perm_name},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 403

    assert await permission_repo.check_permission_exists(db_session, perm_name) is False


@pytest.mark.asyncio
async def test_api_create_permission_auth_errors(api_client):
    """Test thiếu token, token sai/hết hạn và Redis lỗi khi tạo quyền hạn"""
    res_missing = await api_client.post(
        "/api/v1/permissions", json={"permission_name": _unique_perm_name()}
    )
    assert res_missing.status_code in (401, 403)

    res_invalid = await api_client.post(
        "/api/v1/permissions",
        json={"permission_name": _unique_perm_name()},
        headers={"Authorization": "Bearer invalid_token"},
    )
    assert res_invalid.status_code == 401

    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    with patch(
        "app.services.user_service.redis_service.is_token_blacklisted",
        new=AsyncMock(side_effect=RedisError("Redis down")),
    ):
        res_redis = await api_client.post(
            "/api/v1/permissions",
            json={"permission_name": _unique_perm_name()},
            headers={"Authorization": f"Bearer {token}"},
        )
    assert res_redis.status_code == 503


@pytest_asyncio.fixture
async def temp_permission(db_session):
    """Tạo quyền hạn tạm phục vụ test update/delete và tự động xóa sau khi test xong."""
    perm = Permission(
        permission_name=_unique_perm_name("temp_perm"),
        description="Mô tả ban đầu",
    )
    db_session.add(perm)
    await db_session.commit()
    await db_session.refresh(perm)
    perm_id = perm.permission_id

    try:
        yield perm
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(Permission).where(Permission.permission_id == perm_id)
        )
        await db_session.commit()


# ==============================================================
# 6. TEST REPOSITORY & SERVICE - UPDATE PERMISSION
# ==============================================================
@pytest.mark.asyncio
async def test_repo_update_permission_success_and_not_found(db_session, temp_permission):
    """Test cập nhật quyền hạn qua repository và None khi không tìm thấy"""
    new_name = _unique_perm_name("repo_updated")
    updated = await permission_repo.update_permission(
        db_session, temp_permission.permission_id, new_name, "Mô tả mới từ repo"
    )
    assert updated is not None
    assert updated.permission_name == new_name
    assert updated.description == "Mô tả mới từ repo"

    assert (
        await permission_repo.update_permission(
            db_session, 999999, _unique_perm_name("missing"), "Mô tả"
        )
        is None
    )


@pytest.mark.asyncio
async def test_service_update_permission_cases(db_session, temp_permission):
    """Test service cập nhật tên/mô tả, giữ tên cũ đổi mô tả và bắt lỗi 404/400/409"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    # Trùng tên cũ nhưng đổi description -> cập nhật description
    same_name_updated = await permission_service.update_permission(
        db_session,
        token,
        temp_permission.permission_id,
        PermissionUpdate(
            permission_name=temp_permission.permission_name.upper(),
            description="Đổi mô tả giữ nguyên tên",
        ),
    )
    assert same_name_updated.permission_name == temp_permission.permission_name
    assert same_name_updated.description == "Đổi mô tả giữ nguyên tên"

    with pytest.raises(HTTPException) as exc_404:
        await permission_service.update_permission(
            db_session, token, 999999, PermissionUpdate(description="Không tồn tại")
        )
    assert exc_404.value.status_code == 404

    with pytest.raises(HTTPException) as exc_400:
        await permission_service.update_permission(
            db_session,
            token,
            temp_permission.permission_id,
            PermissionUpdate(
                permission_name=temp_permission.permission_name,
                description="Đổi mô tả giữ nguyên tên",
            ),
        )
    assert exc_400.value.status_code == 400

    with pytest.raises(HTTPException) as exc_409:
        await permission_service.update_permission(
            db_session,
            token,
            temp_permission.permission_id,
            PermissionUpdate(permission_name="MANAGE_USERS"),
        )
    assert exc_409.value.status_code == 409


# ==============================================================
# 7. TEST API - PUT /api/v1/permissions/{permission_id}
# ==============================================================
@pytest.mark.asyncio
async def test_api_update_permission_admin_success(
    api_client, db_session, temp_permission
):
    """Test ADMIN đổi cả tên và mô tả quyền hạn -> 200"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    new_name = _unique_perm_name("updated_api")

    res = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={
            "permission_name": f"  {new_name.upper()}  ",
            "description": "Mô tả mới qua API",
        },
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["message"] == "Cập nhật quyền hạn thành công"
    assert body["data"]["permission_name"] == new_name
    assert body["data"]["description"] == "Mô tả mới qua API"

    await db_session.refresh(temp_permission)
    assert temp_permission.permission_name == new_name
    assert temp_permission.description == "Mô tả mới qua API"


@pytest.mark.asyncio
async def test_api_update_permission_same_name_new_description(
    api_client, db_session, temp_permission
):
    """Test gửi trùng tên quyền cũ nhưng khác description -> 200 cập nhật mô tả"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    original_name = temp_permission.permission_name

    res = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={
            "permission_name": original_name.upper(),
            "description": "Mô tả cập nhật mới",
        },
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    assert res.json()["data"]["permission_name"] == original_name
    assert res.json()["data"]["description"] == "Mô tả cập nhật mới"

    await db_session.refresh(temp_permission)
    assert temp_permission.description == "Mô tả cập nhật mới"


@pytest.mark.asyncio
async def test_api_update_permission_partial_fields(
    api_client, db_session, temp_permission
):
    """Test chỉ gửi description hoặc chỉ gửi permission_name -> giữ trường còn lại"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    original_name = temp_permission.permission_name

    res_desc = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"description": "Chỉ đổi mô tả"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_desc.status_code == 200
    assert res_desc.json()["data"]["permission_name"] == original_name

    new_name = _unique_perm_name("only_name")
    res_name = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"permission_name": new_name},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_name.status_code == 200
    assert res_name.json()["data"]["permission_name"] == new_name
    assert res_name.json()["data"]["description"] == "Chỉ đổi mô tả"


@pytest.mark.asyncio
async def test_api_update_permission_not_found_and_no_changes(
    api_client, temp_permission
):
    """Test 404 khi không tìm thấy và 400 khi không có thay đổi"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res_404 = await api_client.put(
        "/api/v1/permissions/999999",
        json={"description": "Không tồn tại"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_404.status_code == 404

    res_empty = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_empty.status_code == 400

    res_same = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={
            "permission_name": temp_permission.permission_name,
            "description": temp_permission.description,
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_same.status_code == 400


@pytest.mark.parametrize(
    "bad_name",
    ["", "   ", "123_perm", "perm-name", "perm name", "perm@1", "a" * 101],
)
@pytest.mark.asyncio
async def test_api_update_permission_invalid_name_bad_request(
    api_client, temp_permission, bad_name
):
    """Test cập nhật permission_name sai định dạng -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"permission_name": bad_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.parametrize("dup_name", ["manage_users", "MANAGE_USERS"])
@pytest.mark.asyncio
async def test_api_update_permission_duplicate_conflict(
    api_client, temp_permission, dup_name
):
    """Test đổi sang tên quyền đã tồn tại ở bản ghi khác -> 409 Conflict"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"permission_name": dup_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 409
    assert res.json()["detail"] == "Quyền hạn đã tồn tại!"


@pytest.mark.asyncio
async def test_api_update_permission_non_admin_and_auth_errors(
    api_client, db_session, temp_permission, temp_editor_user
):
    """Test user thường/editor -> 403, thiếu/sai token -> 401/403"""
    original_desc = temp_permission.description

    for sub, email in [
        ("2", "user@dailymeal.vn"),
        (str(temp_editor_user.user_id), temp_editor_user.email),
    ]:
        token = create_access_token({"sub": sub, "email": email})
        res = await api_client.put(
            f"/api/v1/permissions/{temp_permission.permission_id}",
            json={"description": "Cố tình sửa"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 403

    await db_session.refresh(temp_permission)
    assert temp_permission.description == original_desc

    res_missing = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"description": "Thiếu token"},
    )
    assert res_missing.status_code in (401, 403)

    res_invalid = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"description": "Token rác"},
        headers={"Authorization": "Bearer invalid_token"},
    )
    assert res_invalid.status_code == 401


# ==============================================================
# 8. TEST DELETE (SOFT DELETE) & ROLLBACK PERMISSION
# ==============================================================
@pytest.mark.asyncio
async def test_repo_has_roles_with_permission_and_set_active(
    db_session, temp_permission
):
    """Test kiểm tra vai trò theo quyền hạn và bật/tắt is_active qua repository"""
    assert await permission_repo.has_roles_with_permission(db_session, 1) is True
    assert (
        await permission_repo.has_roles_with_permission(
            db_session, temp_permission.permission_id
        )
        is False
    )

    deactivated = await permission_repo.set_permission_active(
        db_session, temp_permission.permission_id, False
    )
    assert deactivated is not None
    assert deactivated.is_active is False

    restored = await permission_repo.set_permission_active(
        db_session, temp_permission.permission_id, True
    )
    assert restored is not None
    assert restored.is_active is True


@pytest.mark.asyncio
async def test_api_delete_permission_and_rollback_success(
    api_client, db_session, temp_permission
):
    """Test ADMIN xóa mềm quyền hạn (is_active=False) rồi rollback lại (is_active=True)"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    perm_id = temp_permission.permission_id

    # 1. Xóa mềm thành công
    res_del = await api_client.delete(
        f"/api/v1/permissions/{perm_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del.status_code == 200
    assert res_del.json()["success"] is True

    await db_session.refresh(temp_permission)
    assert temp_permission.is_active is False

    # 2. Danh sách mặc định ẩn quyền đã xóa mềm; include_inactive=true thì hiển thị
    res_list_default = await api_client.get(
        "/api/v1/permissions",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert perm_id not in [
        p["permission_id"] for p in res_list_default.json()["data"]
    ]

    res_list_all = await api_client.get(
        "/api/v1/permissions?include_inactive=true",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert perm_id in [p["permission_id"] for p in res_list_all.json()["data"]]

    # 3. Không cho cập nhật quyền đang bị vô hiệu hóa
    res_update_inactive = await api_client.put(
        f"/api/v1/permissions/{perm_id}",
        json={"description": "Sửa khi đã xóa"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_update_inactive.status_code == 400

    # 4. Xóa lại lần nữa khi đã is_active=False -> 400
    res_del_again = await api_client.delete(
        f"/api/v1/permissions/{perm_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del_again.status_code == 400

    # 5. Rollback khôi phục lại quyền hạn -> 200 & is_active=True
    res_rollback = await api_client.patch(
        f"/api/v1/permissions/{perm_id}/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rollback.status_code == 200
    assert res_rollback.json()["data"]["is_active"] is True

    await db_session.refresh(temp_permission)
    assert temp_permission.is_active is True

    # 6. Rollback lại khi đang active -> 400
    res_rollback_again = await api_client.patch(
        f"/api/v1/permissions/{perm_id}/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rollback_again.status_code == 400


@pytest.mark.asyncio
async def test_api_delete_permission_in_use_conflict(
    api_client, db_session, temp_permission
):
    """Test chặn xóa quyền hạn đang được gán cho vai trò đang hoạt động -> 409"""
    perm_id = temp_permission.permission_id
    rp = RolePermission(role_id=3, permission_id=perm_id)
    db_session.add(rp)
    await db_session.commit()

    try:
        token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
        res = await api_client.delete(
            f"/api/v1/permissions/{perm_id}",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert res.status_code == 409
        assert res.json()["detail"] == "Không thể xóa quyền hạn đang được gán cho vai trò!"
        await db_session.refresh(temp_permission)
        assert temp_permission.is_active is True
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(RolePermission).where(
                RolePermission.role_id == 3,
                RolePermission.permission_id == perm_id,
            )
        )
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_delete_and_rollback_permission_not_found(api_client):
    """Test xóa và rollback quyền hạn không tồn tại -> 404"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res_del = await api_client.delete(
        "/api/v1/permissions/999999",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_del.status_code == 404

    res_rb = await api_client.patch(
        "/api/v1/permissions/999999/rollback",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_rb.status_code == 404


@pytest.mark.asyncio
async def test_api_delete_and_rollback_permission_non_admin_forbidden(
    api_client, temp_permission, temp_editor_user
):
    """Test user thường và CONTENT_EDITOR không được xóa hoặc rollback quyền -> 403"""
    for sub, email in [
        ("2", "user@dailymeal.vn"),
        (str(temp_editor_user.user_id), temp_editor_user.email),
    ]:
        token = create_access_token({"sub": sub, "email": email})

        res_del = await api_client.delete(
            f"/api/v1/permissions/{temp_permission.permission_id}",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res_del.status_code == 403

        res_rb = await api_client.patch(
            f"/api/v1/permissions/{temp_permission.permission_id}/rollback",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res_rb.status_code == 403


@pytest.mark.asyncio
async def test_api_update_permission_clear_description_to_null(
    api_client, db_session, temp_permission
):
    """Test gửi description=None khi cập nhật permission -> xóa mô tả về null"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"description": None},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    assert res.json()["data"]["description"] is None
    await db_session.refresh(temp_permission)
    assert temp_permission.description is None


@pytest.mark.asyncio
async def test_api_update_permission_explicit_null_name_bad_request(
    api_client, temp_permission
):
    """Test gửi permission_name=None tường minh -> 400 Bad Request"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    res = await api_client.put(
        f"/api/v1/permissions/{temp_permission.permission_id}",
        json={"permission_name": None},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400
