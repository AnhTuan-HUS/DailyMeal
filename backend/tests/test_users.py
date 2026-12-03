import pytest
from fastapi import HTTPException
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

    user_out = await user_service.get_current_user_info(db=db_session, token=token)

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

