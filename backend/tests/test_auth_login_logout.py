from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
import uuid

import jwt
import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.models import User
from app.repositories import user_repo
from app.services import user_service
from app.services.redis_service import redis_service


@pytest_asyncio.fixture
async def temp_login_user(db_session):
    """Tạo user tạm phục vụ kiểm thử login/logout và dọn dẹp sau khi chạy xong."""
    role_id = await user_repo.get_role_id_by_name(db_session, "GENERAL_USER")
    assert role_id is not None

    email = f"test_login_{uuid.uuid4().hex[:8]}@dailymeal.vn"
    user = User(
        email=email,
        password_hash=user_service.hash_password("LoginPass@123"),
        user_name="Login Tester",
        avatar_url=None,
        role_id=role_id,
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
# 1. TEST SYSTEM ENDPOINTS (GET / và GET /health)
# ==============================================================
@pytest.mark.asyncio
async def test_api_root_and_health(api_client):
    """GET / và GET /health hoạt động ổn định -> 200"""
    res_root = await api_client.get("/")
    assert res_root.status_code == 200
    assert "docs" in res_root.json()

    res_health = await api_client.get("/health")
    assert res_health.status_code == 200
    assert res_health.json()["status"] == "healthy"


# ==============================================================
# 2. TEST API POST /api/v1/auth/login
# ==============================================================
@pytest.mark.asyncio
async def test_api_login_success_and_token_works(api_client, temp_login_user):
    """Đăng nhập đúng email/mật khẩu -> 200, trả JWT dùng được cho /users/me"""
    res = await api_client.post(
        "/api/v1/auth/login",
        json={"email": temp_login_user.email, "password": "LoginPass@123"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    data = body["data"]
    assert data["token_type"] == "Bearer"
    assert data["expires_in"] == settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    assert data["user"]["email"] == temp_login_user.email
    assert data["user"]["role"]["role_name"] == "GENERAL_USER"
    assert isinstance(data["user"]["permissions"], list)

    token = data["access_token"]
    res_me = await api_client.get(
        "/api/v1/users/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert res_me.status_code == 200
    assert res_me.json()["data"]["user_id"] == temp_login_user.user_id


@pytest.mark.asyncio
async def test_api_login_uppercase_and_whitespace_email(api_client, temp_login_user):
    """Email viết hoa và có khoảng trắng 2 đầu vẫn đăng nhập thành công -> 200"""
    res = await api_client.post(
        "/api/v1/auth/login",
        json={
            "email": f"  {temp_login_user.email.upper()}  ",
            "password": "LoginPass@123",
        },
    )
    assert res.status_code == 200
    assert res.json()["data"]["user"]["email"] == temp_login_user.email


@pytest.mark.asyncio
async def test_api_login_wrong_password_and_unknown_email(api_client, temp_login_user):
    """Sai mật khẩu hoặc email không tồn tại -> 401 Unauthorized"""
    res_wrong_pw = await api_client.post(
        "/api/v1/auth/login",
        json={"email": temp_login_user.email, "password": "WrongPass@123"},
    )
    assert res_wrong_pw.status_code == 401

    res_no_email = await api_client.post(
        "/api/v1/auth/login",
        json={"email": "doesnotexist_xyz@dailymeal.vn", "password": "LoginPass@123"},
    )
    assert res_no_email.status_code == 401


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"email": "not-an-email", "password": "LoginPass@123"},
        {"email": "valid@dailymeal.vn"},
        {"password": "LoginPass@123"},
    ],
)
@pytest.mark.asyncio
async def test_api_login_validation_errors(api_client, payload):
    """Payload thiếu trường hoặc sai định dạng email -> 422"""
    res = await api_client.post("/api/v1/auth/login", json=payload)
    assert res.status_code == 422


# ==============================================================
# 3. TEST API POST /api/v1/auth/logout
# ==============================================================
@pytest.mark.asyncio
async def test_api_logout_blacklists_token_and_blocks_reuse(
    api_client, temp_login_user
):
    """Đăng xuất -> 200, đưa token vào blacklist, không thể gọi /users/me hoặc /logout lần 2"""
    token = create_access_token(
        {"sub": str(temp_login_user.user_id), "email": temp_login_user.email}
    )
    jti = decode_access_token(token)["jti"]

    try:
        res_logout = await api_client.post(
            "/api/v1/auth/logout",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res_logout.status_code == 200
        assert await redis_service.is_token_blacklisted(jti) is True

        res_me = await api_client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res_me.status_code == 401

        res_logout_again = await api_client.post(
            "/api/v1/auth/logout",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res_logout_again.status_code == 401
    finally:
        await redis_service.delete_key(f"blacklist:{jti}")


@pytest.mark.asyncio
async def test_api_logout_invalid_expired_and_missing_token(api_client):
    """Logout với token thiếu -> 401/403; token rác hoặc hết hạn -> 401"""
    res_no_token = await api_client.post("/api/v1/auth/logout")
    assert res_no_token.status_code in (401, 403)

    res_bad = await api_client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": "Bearer invalid_token"},
    )
    assert res_bad.status_code == 401

    expired_token = jwt.encode(
        {
            "sub": "1",
            "jti": uuid.uuid4().hex,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        key=settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    res_exp = await api_client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert res_exp.status_code == 401


# ==============================================================
# 4. REGISTER EXTRA EDGE CASES
# ==============================================================
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"user_name": "Tester", "email": "not-an-email", "password": "ValidPass@123"},
        {"user_name": "a" * 101, "email": "long@dailymeal.vn", "password": "ValidPass@123"},
        {"user_name": "Tester", "email": "longpw@dailymeal.vn", "password": "Aa1@" + "a" * 97},
    ],
)
@pytest.mark.asyncio
async def test_api_register_schema_validation_errors(api_client, payload):
    """Đăng ký thiếu trường, email lỗi hoặc vượt độ dài tối đa -> 422"""
    res = await api_client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_register_missing_default_role_returns_500(api_client):
    """Thiếu role mặc định GENERAL_USER trong DB -> 500"""
    with patch(
        "app.services.user_service.user_repo.get_role_id_by_name",
        new=AsyncMock(return_value=None),
    ):
        res = await api_client.post(
            "/api/v1/auth/register",
            json={
                "user_name": "No Role User",
                "email": f"norole_{uuid.uuid4().hex[:8]}@dailymeal.vn",
                "password": "ValidPass@123",
            },
        )
    assert res.status_code == 500
