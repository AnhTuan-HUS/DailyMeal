import uuid
import pytest
import pytest_asyncio
from fastapi import HTTPException
from sqlalchemy import delete
from app.models import Role, User
from app.repositories import user_repo
from app.services import user_service
from app.core.security import create_access_token


# ==============================================================
# 1. TEST REPOSITORY
# ==============================================================
@pytest.mark.asyncio
async def test_repo_get_user_by_id_success(db_session):
    """Test tìm thấy user hợp lệ theo id trong DB"""
    user = await user_repo.get_user_by_id(db_session, user_id=1)

    assert user is not None
    assert user.user_id == 1
    assert user.email == "admin@dailymeal.vn"


@pytest.mark.asyncio
async def test_repo_get_user_by_id_not_found(db_session):
    """Test tìm user với id không tồn tại (ví dụ 999999) -> phải trả về None"""
    user = await user_repo.get_user_by_id(db_session, user_id=999999)

    assert user is None


# ==============================================================
# 2. TEST SERVICE GET_CURRENT_USER & GET_CURRENT_USER_INFO
# ==============================================================
@pytest.mark.asyncio
async def test_service_get_current_user_success(db_session):
    """Test service giải mã token và trả về thông tin UserOut thành công"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    current_user = await user_service.get_current_user(db=db_session, token=token)
    user_out = await user_service.get_current_user_info(
        db=db_session, current_user=current_user
    )

    assert user_out.user_id == 1
    assert user_out.email == "admin@dailymeal.vn"
    assert user_out.role is not None
    assert user_out.role.role_name == "ADMIN"


@pytest.mark.asyncio
async def test_service_get_current_user_orm_success(db_session):
    """Test service trả về ORM User model thành công"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})

    user = await user_service.get_current_user(db=db_session, token=token)

    assert user.user_id == 1
    assert user.email == "admin@dailymeal.vn"


@pytest.mark.asyncio
async def test_service_get_current_user_invalid_token(db_session):
    """Test truyền token rác/sai -> Phải ném lỗi 401 Unauthorized"""
    invalid_token = "day_la_token_rac_khong_hop_le"

    with pytest.raises(HTTPException) as exc_info:
        await user_service.get_current_user(db=db_session, token=invalid_token)

    assert exc_info.value.status_code == 401
    assert "Token không hợp lệ" in exc_info.value.detail


# ==============================================================
# 3. TEST API GET /api/v1/users/me
# ==============================================================
@pytest.mark.asyncio
async def test_api_get_current_user_me_success(api_client):
    """Test gọi GET /api/v1/users/me với token hợp lệ -> 200"""
    token = create_access_token({"sub": "1", "email": "admin@dailymeal.vn"})
    res = await api_client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["data"]["user_id"] == 1
    assert body["data"]["email"] == "admin@dailymeal.vn"


@pytest.mark.asyncio
async def test_api_get_current_user_me_unauthorized(api_client):
    """Test gọi GET /api/v1/users/me không có token -> 401/403"""
    res = await api_client.get("/api/v1/users/me")

    assert res.status_code in (401, 403)


# ==============================================================
# 4. TEST API PATCH /api/v1/users/{user_id}/role
# ==============================================================
@pytest_asyncio.fixture
async def role_update_fixtures(db_session):
    """Tạo các role và user tạm phục vụ kiểm thử PATCH /api/v1/users/{user_id}/role."""
    admin = await user_repo.get_user_by_id(db_session, user_id=1)
    assert admin is not None

    suffix = uuid.uuid4().hex[:8].upper()
    initial_role = Role(
        role_name=f"TEMP_INIT_{suffix}",
        description="Initial temp role",
        is_active=True,
    )
    target_role = Role(
        role_name=f"TEMP_TARGET_{suffix}",
        description="Active target temp role",
        is_active=True,
    )
    inactive_role = Role(
        role_name=f"TEMP_INACTIVE_{suffix}",
        description="Inactive temp role",
        is_active=False,
    )
    db_session.add_all([initial_role, target_role, inactive_role])
    await db_session.flush()

    member_user = User(
        email=f"role_member_{suffix.lower()}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="Role Test Member",
        avatar_url=None,
        role_id=initial_role.role_id,
    )
    db_session.add(member_user)
    await db_session.commit()
    await db_session.refresh(member_user)

    role_ids = [initial_role.role_id, target_role.role_id, inactive_role.role_id]
    member_id = member_user.user_id

    try:
        yield {
            "admin": admin,
            "member": member_user,
            "initial_role": initial_role,
            "target_role": target_role,
            "inactive_role": inactive_role,
        }
    finally:
        await db_session.rollback()
        await db_session.execute(delete(User).where(User.user_id == member_id))
        await db_session.execute(delete(Role).where(Role.role_id.in_(role_ids)))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_update_user_role_success(api_client, db_session, role_update_fixtures):
    """Admin gán role active cho user khác -> 200, không crash MissingGreenlet và trả về role mới."""
    admin = role_update_fixtures["admin"]
    member = role_update_fixtures["member"]
    target_role = role_update_fixtures["target_role"]
    token = create_access_token({"sub": str(admin.user_id), "email": admin.email})

    res = await api_client.patch(
        f"/api/v1/users/{member.user_id}/role",
        json={"role_id": target_role.role_id},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["data"]["user_id"] == member.user_id
    assert body["data"]["role_id"] == target_role.role_id
    assert body["data"]["role"]["role_name"] == target_role.role_name

    await db_session.refresh(member)
    assert member.role_id == target_role.role_id


@pytest.mark.asyncio
async def test_api_update_user_role_forbidden_non_admin(api_client, role_update_fixtures):
    """Người dùng không phải ADMIN gọi endpoint -> 403."""
    member = role_update_fixtures["member"]
    target_role = role_update_fixtures["target_role"]
    token = create_access_token({"sub": str(member.user_id), "email": member.email})

    res = await api_client.patch(
        f"/api/v1/users/{member.user_id}/role",
        json={"role_id": target_role.role_id},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403


@pytest.mark.asyncio
async def test_api_update_user_role_self_change_blocked(api_client, role_update_fixtures):
    """ADMIN tự đổi vai trò của chính mình -> bị chặn 400."""
    admin = role_update_fixtures["admin"]
    target_role = role_update_fixtures["target_role"]
    token = create_access_token({"sub": str(admin.user_id), "email": admin.email})

    res = await api_client.patch(
        f"/api/v1/users/{admin.user_id}/role",
        json={"role_id": target_role.role_id},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.asyncio
async def test_api_update_user_role_inactive_role_blocked(api_client, role_update_fixtures):
    """ADMIN gán vai trò đã bị vô hiệu hóa (is_active=False) -> bị chặn 400."""
    admin = role_update_fixtures["admin"]
    member = role_update_fixtures["member"]
    inactive_role = role_update_fixtures["inactive_role"]
    token = create_access_token({"sub": str(admin.user_id), "email": admin.email})

    res = await api_client.patch(
        f"/api/v1/users/{member.user_id}/role",
        json={"role_id": inactive_role.role_id},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.asyncio
async def test_api_update_user_role_user_not_found(api_client, role_update_fixtures):
    """User mục tiêu không tồn tại -> 404."""
    admin = role_update_fixtures["admin"]
    target_role = role_update_fixtures["target_role"]
    token = create_access_token({"sub": str(admin.user_id), "email": admin.email})

    res = await api_client.patch(
        "/api/v1/users/999999/role",
        json={"role_id": target_role.role_id},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.asyncio
async def test_api_update_user_role_not_found(api_client, role_update_fixtures):
    """Role mục tiêu không tồn tại -> 404."""
    admin = role_update_fixtures["admin"]
    member = role_update_fixtures["member"]
    token = create_access_token({"sub": str(admin.user_id), "email": admin.email})

    res = await api_client.patch(
        f"/api/v1/users/{member.user_id}/role",
        json={"role_id": 999999},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.parametrize("bad_role_id", [0, -1])
@pytest.mark.asyncio
async def test_api_update_user_role_invalid_role_id(
    api_client, role_update_fixtures, bad_role_id
):
    """role_id <= 0 -> 422."""
    admin = role_update_fixtures["admin"]
    member = role_update_fixtures["member"]
    token = create_access_token({"sub": str(admin.user_id), "email": admin.email})

    res = await api_client.patch(
        f"/api/v1/users/{member.user_id}/role",
        json={"role_id": bad_role_id},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


# ==============================================================
# 5. TEST API GET /api/v1/users (ADMIN)
# ==============================================================
@pytest.mark.asyncio
async def test_api_list_users_admin_filters_and_security(api_client, role_update_fixtures):
    """Admin lấy danh sách user có lọc q, role_id, phân trang, kèm role và không lộ password_hash."""
    admin = role_update_fixtures["admin"]
    member = role_update_fixtures["member"]
    token = create_access_token({"sub": str(admin.user_id), "email": admin.email})
    headers = {"Authorization": f"Bearer {token}"}

    # Lọc theo q (email) & role_id
    res = await api_client.get(
        "/api/v1/users",
        params={"q": member.email.upper(), "role_id": member.role_id, "page": 1, "limit": 10},
        headers=headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["meta"]["total_items"] == 1
    assert len(body["data"]) == 1
    item = body["data"][0]
    assert item["user_id"] == member.user_id
    assert item["email"] == member.email
    assert item["role"] is not None
    assert item["role"]["role_id"] == member.role_id
    assert "password_hash" not in item


@pytest.mark.asyncio
async def test_api_list_users_auth_and_forbidden(api_client):
    """Chưa đăng nhập -> 401/403; user thường -> 403."""
    assert (await api_client.get("/api/v1/users")).status_code in (401, 403)

    user_token = create_access_token({"sub": "2", "email": "user@dailymeal.vn"})
    res_403 = await api_client.get(
        "/api/v1/users",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_403.status_code == 403


