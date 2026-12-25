from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
import uuid

import jwt
import pytest
import pytest_asyncio
from redis.exceptions import RedisError
from sqlalchemy import delete, select

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.models import Permission, Role, RolePermission, User
from app.services.redis_service import redis_service


@pytest_asyncio.fixture
async def rp_sandbox(db_session):
    """Tạo bộ role + permission tạm để test sâu E2E và các case biên của Role-Permission APIs."""
    suffix = uuid.uuid4().hex[:8].lower()

    active_role = Role(
        role_name=f"RP_ACTIVE_{suffix.upper()}",
        description="Active role for RP tests",
        is_active=True,
    )
    inactive_role = Role(
        role_name=f"RP_INACTIVE_{suffix.upper()}",
        description="Inactive role for RP tests",
        is_active=False,
    )
    p1 = Permission(permission_name=f"rp_p1_{suffix}", description="P1", is_active=True)
    p2 = Permission(permission_name=f"rp_p2_{suffix}", description="P2", is_active=True)
    p3 = Permission(permission_name=f"rp_p3_{suffix}", description="P3", is_active=True)
    p_inactive = Permission(
        permission_name=f"rp_pinactive_{suffix}", description="P inactive", is_active=False
    )
    editor_user = User(
        email=f"rp_editor_{suffix}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="RP Editor",
        role_id=2,
    )

    db_session.add_all([active_role, inactive_role, p1, p2, p3, p_inactive, editor_user])
    await db_session.commit()

    role_ids = [active_role.role_id, inactive_role.role_id]
    perm_ids = [p1.permission_id, p2.permission_id, p3.permission_id, p_inactive.permission_id]
    editor_id = editor_user.user_id

    try:
        yield {
            "active_role": active_role,
            "inactive_role": inactive_role,
            "p1": p1,
            "p2": p2,
            "p3": p3,
            "p_inactive": p_inactive,
            "editor": editor_user,
        }
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(RolePermission).where(RolePermission.role_id.in_(role_ids))
        )
        await db_session.execute(delete(User).where(User.user_id == editor_id))
        await db_session.execute(delete(Role).where(Role.role_id.in_(role_ids)))
        await db_session.execute(
            delete(Permission).where(Permission.permission_id.in_(perm_ids))
        )
        await db_session.commit()


# ==============================================================
# 1. END-TO-END WORKFLOW: GET -> PUT -> GET -> PUT -> DELETE -> GET
# ==============================================================
@pytest.mark.asyncio
async def test_e2e_role_permission_full_lifecycle(api_client, db_session, rp_sandbox):
    """Kiểm chứng toàn bộ vòng đời phân quyền: rỗng -> gán -> ghi đè -> idempotent -> gỡ lẻ -> gỡ hết"""
    admin_token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    headers = {"Authorization": f"Bearer {admin_token}"}
    role_id = rp_sandbox["active_role"].role_id
    p1 = rp_sandbox["p1"].permission_id
    p2 = rp_sandbox["p2"].permission_id
    p3 = rp_sandbox["p3"].permission_id

    # 1. Ban đầu rỗng
    r0 = await api_client.get(f"/api/v1/roles/{role_id}/permissions", headers=headers)
    assert r0.status_code == 200
    assert r0.json()["data"]["permissions"] == []

    # 2. Gán [p2, p1] -> GET trả về sắp xếp tăng dần theo permission_id
    r1 = await api_client.put(
        f"/api/v1/roles/{role_id}/permissions",
        json={"permission_ids": [p2, p1]},
        headers=headers,
    )
    assert r1.status_code == 200
    assert [p["permission_id"] for p in r1.json()["data"]["permissions"]] == sorted([p1, p2])

    # 3. Idempotent: gửi lại đúng [p1, p2] -> 200 giữ nguyên
    r2 = await api_client.put(
        f"/api/v1/roles/{role_id}/permissions",
        json={"permission_ids": [p1, p2]},
        headers=headers,
    )
    assert r2.status_code == 200
    assert [p["permission_id"] for p in r2.json()["data"]["permissions"]] == sorted([p1, p2])

    # 4. Ghi đè bằng [p2, p3, p2] -> bỏ p1, giữ p2, thêm p3, khử trùng lặp
    r3 = await api_client.put(
        f"/api/v1/roles/{role_id}/permissions",
        json={"permission_ids": [p2, p3, p2]},
        headers=headers,
    )
    assert r3.status_code == 200
    assert [p["permission_id"] for p in r3.json()["data"]["permissions"]] == sorted([p2, p3])

    # 5. Gỡ p2 -> chỉ còn p3
    r4 = await api_client.delete(
        f"/api/v1/roles/{role_id}/permissions/{p2}", headers=headers
    )
    assert r4.status_code == 200

    r5 = await api_client.get(f"/api/v1/roles/{role_id}/permissions", headers=headers)
    assert [p["permission_id"] for p in r5.json()["data"]["permissions"]] == [p3]

    # 6. Gỡ lại p2 lần 2 -> 404
    r6 = await api_client.delete(
        f"/api/v1/roles/{role_id}/permissions/{p2}", headers=headers
    )
    assert r6.status_code == 404

    # 7. Gỡ nốt p3 -> danh sách về rỗng
    r7 = await api_client.delete(
        f"/api/v1/roles/{role_id}/permissions/{p3}", headers=headers
    )
    assert r7.status_code == 200

    r8 = await api_client.get(f"/api/v1/roles/{role_id}/permissions", headers=headers)
    assert r8.json()["data"]["permissions"] == []


# ==============================================================
# 2. TRANSACTION / ATOMICITY & INACTIVE ROLE CASES
# ==============================================================
@pytest.mark.asyncio
async def test_put_role_permissions_mixed_invalid_does_not_mutate_db(
    api_client, db_session, rp_sandbox
):
    """PUT chứa lẫn ID hợp lệ và ID không tồn tại / inactive -> 400 và KHÔNG thay đổi dữ liệu cũ trong DB"""
    admin_token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    headers = {"Authorization": f"Bearer {admin_token}"}
    role_id = rp_sandbox["active_role"].role_id
    p1 = rp_sandbox["p1"].permission_id
    p2 = rp_sandbox["p2"].permission_id
    p_inactive = rp_sandbox["p_inactive"].permission_id

    # Gán sẵn p1
    res_init = await api_client.put(
        f"/api/v1/roles/{role_id}/permissions",
        json={"permission_ids": [p1]},
        headers=headers,
    )
    assert res_init.status_code == 200

    # Gửi lẫn [p2, 999999] -> 400
    res_bad1 = await api_client.put(
        f"/api/v1/roles/{role_id}/permissions",
        json={"permission_ids": [p2, 999999]},
        headers=headers,
    )
    assert res_bad1.status_code == 400

    # Gửi lẫn [p2, p_inactive] -> 400
    res_bad2 = await api_client.put(
        f"/api/v1/roles/{role_id}/permissions",
        json={"permission_ids": [p2, p_inactive]},
        headers=headers,
    )
    assert res_bad2.status_code == 400

    # DB vẫn còn nguyên chỉ mình p1
    rows = (
        await db_session.execute(
            select(RolePermission.permission_id).where(RolePermission.role_id == role_id)
        )
    ).scalars().all()
    assert list(rows) == [p1]


@pytest.mark.asyncio
async def test_put_and_delete_on_inactive_role_returns_404(api_client, rp_sandbox):
    """PUT và DELETE trên role đã bị xóa mềm (is_active=False) -> 404"""
    admin_token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    headers = {"Authorization": f"Bearer {admin_token}"}
    inactive_role_id = rp_sandbox["inactive_role"].role_id
    p1 = rp_sandbox["p1"].permission_id

    res_put = await api_client.put(
        f"/api/v1/roles/{inactive_role_id}/permissions",
        json={"permission_ids": [p1]},
        headers=headers,
    )
    assert res_put.status_code == 404

    res_del = await api_client.delete(
        f"/api/v1/roles/{inactive_role_id}/permissions/{p1}",
        headers=headers,
    )
    assert res_del.status_code == 404


# ==============================================================
# 3. AUTH / SECURITY / SCHEMA / REDIS EDGE CASES
# ==============================================================
@pytest.mark.asyncio
async def test_role_permissions_editor_forbidden_all_methods(api_client, rp_sandbox):
    """CONTENT_EDITOR bị chặn 403 trên cả GET, PUT, DELETE"""
    editor = rp_sandbox["editor"]
    token = create_access_token({"sub": str(editor.user_id), "email": editor.email})
    headers = {"Authorization": f"Bearer {token}"}
    role_id = rp_sandbox["active_role"].role_id
    p1 = rp_sandbox["p1"].permission_id

    assert (await api_client.get(f"/api/v1/roles/{role_id}/permissions", headers=headers)).status_code == 403
    assert (
        await api_client.put(
            f"/api/v1/roles/{role_id}/permissions",
            json={"permission_ids": [p1]},
            headers=headers,
        )
    ).status_code == 403
    assert (
        await api_client.delete(
            f"/api/v1/roles/{role_id}/permissions/{p1}", headers=headers
        )
    ).status_code == 403


@pytest.mark.asyncio
async def test_role_permissions_invalid_expired_blacklisted_tokens(
    api_client, rp_sandbox
):
    """Token rác, hết hạn và đã blacklist đều bị trả 401 trên cả GET, PUT, DELETE"""
    role_id = rp_sandbox["active_role"].role_id
    p1 = rp_sandbox["p1"].permission_id

    expired = jwt.encode(
        {
            "sub": "1",
            "jti": uuid.uuid4().hex,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
        },
        key=settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    blacklisted = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    jti = decode_access_token(blacklisted)["jti"]
    await redis_service.add_token_to_blacklist(jti, 60)

    try:
        for tok in ("garbage_token", expired, blacklisted):
            h = {"Authorization": f"Bearer {tok}"}
            assert (await api_client.get(f"/api/v1/roles/{role_id}/permissions", headers=h)).status_code == 401
            assert (
                await api_client.put(
                    f"/api/v1/roles/{role_id}/permissions",
                    json={"permission_ids": [p1]},
                    headers=h,
                )
            ).status_code == 401
            assert (
                await api_client.delete(
                    f"/api/v1/roles/{role_id}/permissions/{p1}", headers=h
                )
            ).status_code == 401
    finally:
        await redis_service.delete_key(f"blacklist:{jti}")


@pytest.mark.asyncio
async def test_role_permissions_redis_unavailable_returns_503(api_client, rp_sandbox):
    """Redis gián đoạn khi kiểm tra auth -> 503 trên GET, PUT, DELETE"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    h = {"Authorization": f"Bearer {token}"}
    role_id = rp_sandbox["active_role"].role_id
    p1 = rp_sandbox["p1"].permission_id

    with patch(
        "app.services.user_service.redis_service.is_token_blacklisted",
        new=AsyncMock(side_effect=RedisError("Redis down")),
    ):
        assert (await api_client.get(f"/api/v1/roles/{role_id}/permissions", headers=h)).status_code == 503
        assert (
            await api_client.put(
                f"/api/v1/roles/{role_id}/permissions",
                json={"permission_ids": [p1]},
                headers=h,
            )
        ).status_code == 503
        assert (
            await api_client.delete(
                f"/api/v1/roles/{role_id}/permissions/{p1}", headers=h
            )
        ).status_code == 503


@pytest.mark.asyncio
async def test_role_permissions_schema_and_path_type_validation(api_client, rp_sandbox):
    """Sai kiểu path param hoặc payload PUT sai schema -> 422"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    h = {"Authorization": f"Bearer {token}"}
    role_id = rp_sandbox["active_role"].role_id

    assert (await api_client.get("/api/v1/roles/abc/permissions", headers=h)).status_code == 422
    assert (await api_client.delete("/api/v1/roles/abc/permissions/1", headers=h)).status_code == 422
    assert (await api_client.delete(f"/api/v1/roles/{role_id}/permissions/abc", headers=h)).status_code == 422
    assert (
        await api_client.put(f"/api/v1/roles/{role_id}/permissions", json={}, headers=h)
    ).status_code == 422
    assert (
        await api_client.put(
            f"/api/v1/roles/{role_id}/permissions",
            json={"permission_ids": "not-a-list"},
            headers=h,
        )
    ).status_code == 422
