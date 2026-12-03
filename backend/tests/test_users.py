from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
import uuid

import jwt
import pytest
import pytest_asyncio
from fastapi import HTTPException
from sqlalchemy import delete

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.models import User
from app.repositories import user_repo
from app.services import user_service
from app.services.redis_service import redis_service


@pytest_asyncio.fixture
async def temp_user(db_session):
    """Tạo user tạm phục vụ test PATCH /api/v1/users/me và dọn dẹp sau khi chạy xong."""
    admin = await user_repo.get_user_by_id(db_session, user_id=1)
    role_id = admin.role_id if admin else 1

    user = User(
        email=f"test_profile_{uuid.uuid4().hex[:8]}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="Original Name",
        avatar_url="https://example.com/old-avatar.png",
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


# ==============================================================
# 4. TEST API PATCH /api/v1/users/me
# ==============================================================
@pytest.mark.asyncio
async def test_api_update_profile_both_fields_success(api_client, db_session, temp_user):
    """1. Cập nhật đồng thời cả user_name và avatar_url -> 200 & lưu xuống DB"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})
    payload = {
        "user_name": "Ten Moi",
        "avatar_url": "https://example.com/new-avatar.png",
    }

    res = await api_client.patch(
        "/api/v1/users/me",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["data"]["user_name"] == "Ten Moi"
    assert body["data"]["avatar_url"] == "https://example.com/new-avatar.png"

    await db_session.refresh(temp_user)
    assert temp_user.user_name == "Ten Moi"
    assert temp_user.avatar_url == "https://example.com/new-avatar.png"


@pytest.mark.asyncio
async def test_api_update_profile_only_user_name_keeps_avatar(api_client, db_session, temp_user):
    """2. Chỉ gửi user_name -> giữ nguyên avatar_url cũ"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Chi Doi Ten"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["user_name"] == "Chi Doi Ten"
    assert data["avatar_url"] == "https://example.com/old-avatar.png"

    await db_session.refresh(temp_user)
    assert temp_user.user_name == "Chi Doi Ten"
    assert temp_user.avatar_url == "https://example.com/old-avatar.png"


@pytest.mark.asyncio
async def test_api_update_profile_only_avatar_keeps_user_name(api_client, db_session, temp_user):
    """3. Chỉ gửi avatar_url -> giữ nguyên user_name cũ"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"avatar_url": "https://example.com/new.png"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["user_name"] == "Original Name"
    assert data["avatar_url"] == "https://example.com/new.png"

    await db_session.refresh(temp_user)
    assert temp_user.user_name == "Original Name"
    assert temp_user.avatar_url == "https://example.com/new.png"


@pytest.mark.asyncio
async def test_api_update_profile_clear_avatar_to_null(api_client, db_session, temp_user):
    """4. Gửi avatar_url=None -> xóa avatar về null, giữ nguyên user_name"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"avatar_url": None},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["avatar_url"] is None
    assert data["user_name"] == "Original Name"

    await db_session.refresh(temp_user)
    assert temp_user.avatar_url is None


@pytest.mark.asyncio
async def test_api_update_profile_empty_payload(api_client, temp_user):
    """5. Gửi body rỗng {} -> 200, giữ nguyên toàn bộ thông tin"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["user_name"] == "Original Name"
    assert data["avatar_url"] == "https://example.com/old-avatar.png"


@pytest.mark.asyncio
async def test_api_update_profile_missing_token(api_client):
    """6. Không gửi token -> 401/403"""
    res = await api_client.patch("/api/v1/users/me", json={"user_name": "No Token"})

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_update_profile_invalid_token(api_client):
    """7. Gửi token sai/rác -> 401"""
    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Bad Token"},
        headers={"Authorization": "Bearer token_rac_khong_hop_le"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_profile_expired_token(api_client, temp_user):
    """8. Gửi token đã hết hạn -> 401"""
    expired_token = jwt.encode(
        {
            "sub": str(temp_user.user_id),
            "email": temp_user.email,
            "jti": uuid.uuid4().hex,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        key=settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Expired"},
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_profile_blacklisted_token(api_client, temp_user):
    """9. Gửi token đã bị đưa vào blacklist (đã logout) -> 401"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})
    payload = decode_access_token(token)
    jti = payload["jti"]

    await redis_service.add_token_to_blacklist(jti, 60)
    try:
        res = await api_client.patch(
            "/api/v1/users/me",
            json={"user_name": "Logged Out"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 401
    finally:
        await redis_service.delete_key(f"blacklist:{jti}")


@pytest.mark.asyncio
async def test_api_update_profile_user_not_found(api_client):
    """10. Token hợp lệ nhưng user_id không tồn tại trong DB -> 404"""
    token = create_access_token({"sub": "999999", "email": "ghost@dailymeal.vn"})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Ghost"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 404


@pytest.mark.parametrize(
    "claims",
    [
        {"sub": "1"},
        {"sub": "not_an_int", "jti": "abc"},
        {"jti": "abc"},
    ],
)
@pytest.mark.asyncio
async def test_api_update_profile_malformed_token_claims(api_client, claims):
    """11. Token ký đúng SECRET_KEY nhưng thiếu jti / sai kiểu sub -> 401"""
    malformed_token = jwt.encode(
        {**claims, "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        key=settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Malformed"},
        headers={"Authorization": f"Bearer {malformed_token}"},
    )

    assert res.status_code == 401


@pytest.mark.asyncio
async def test_api_update_profile_invalid_json_syntax(api_client, temp_user):
    """12. Body sai cú pháp JSON -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        content=b'{ user_name = "Tuan", }',
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )

    assert res.status_code == 422


@pytest.mark.parametrize("bad_name", ["", "A"])
@pytest.mark.asyncio
async def test_api_update_profile_user_name_too_short(api_client, temp_user, bad_name):
    """13. user_name ngắn hơn min_length=2 -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": bad_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_update_profile_user_name_too_long(api_client, temp_user):
    """14. user_name dài hơn max_length=100 -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "a" * 101},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.parametrize(
    "payload",
    [
        {"user_name": 12345},
        {"avatar_url": ["https://a.com"]},
    ],
)
@pytest.mark.asyncio
async def test_api_update_profile_wrong_field_types(api_client, temp_user, payload):
    """15. Sai kiểu dữ liệu của field -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_update_profile_user_name_null_bug(api_client, temp_user):
    """16. Gửi user_name=null -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": None},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.parametrize("bad_name", ["   ", " a "])
@pytest.mark.asyncio
async def test_api_update_profile_user_name_whitespace_only_bug(api_client, temp_user, bad_name):
    """17. Gửi user_name toàn khoảng trắng hoặc sau strip < 2 ký tự -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": bad_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_update_profile_ignores_protected_fields(api_client, db_session, temp_user):
    """18. Gửi kèm email/role_id/user_id -> phải bị bỏ qua (chống mass assignment)"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={
            "user_name": "Safe Name",
            "email": "hack@evil.com",
            "role_id": 999,
            "user_id": 999,
        },
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["user_name"] == "Safe Name"
    assert data["email"] == temp_user.email
    assert data["role_id"] == temp_user.role_id
    assert data["user_id"] == temp_user.user_id

    await db_session.refresh(temp_user)
    assert temp_user.email != "hack@evil.com"
    assert temp_user.role_id != 999


@pytest.mark.parametrize("valid_name", ["An", "a" * 100, "Nguyễn Anh Tuấn 🍜"])
@pytest.mark.asyncio
async def test_api_update_profile_boundary_and_unicode_user_name(
    api_client, db_session, temp_user, valid_name
):
    """19. Giá trị biên hợp lệ (2 ký tự, 100 ký tự, tiếng Việt/emoji) -> 200"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": valid_name},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    assert res.json()["data"]["user_name"] == valid_name

    await db_session.refresh(temp_user)
    assert temp_user.user_name == valid_name


@pytest.mark.asyncio
async def test_api_update_profile_sequential_updates(api_client, db_session, temp_user):
    """20. Cập nhật 2 lần liên tiếp -> cả response và DB phải phản ánh giá trị mới nhất"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res1 = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Lan 1", "avatar_url": "https://example.com/1.png"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res1.status_code == 200
    assert res1.json()["data"]["user_name"] == "Lan 1"
    assert res1.json()["data"]["avatar_url"] == "https://example.com/1.png"

    res2 = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Lan 2", "avatar_url": "https://example.com/2.png"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res2.status_code == 200
    assert res2.json()["data"]["user_name"] == "Lan 2"
    assert res2.json()["data"]["avatar_url"] == "https://example.com/2.png"

    await db_session.refresh(temp_user)
    assert temp_user.user_name == "Lan 2"
    assert temp_user.avatar_url == "https://example.com/2.png"


@pytest.mark.parametrize(
    "bad_url",
    [
        "",
        "   ",
        "khong-phai-url",
        "javascript:alert(1)",
        "ftp://example.com/a.png",
        "http://",
    ],
)
@pytest.mark.asyncio
async def test_api_update_profile_invalid_avatar_url(api_client, temp_user, bad_url):
    """21. avatar_url rỗng hoặc không phải http(s):// hợp lệ -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        json={"avatar_url": bad_url},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_update_profile_wrong_auth_scheme(api_client):
    """22. Dùng sai scheme Authorization (Basic thay vì Bearer) -> 401/403"""
    res = await api_client.patch(
        "/api/v1/users/me",
        json={"user_name": "Wrong Scheme"},
        headers={"Authorization": "Basic dXNlcjpwYXNz"},
    )

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_update_profile_missing_body(api_client, temp_user):
    """23. Không gửi body nào cả -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        content=b"",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_update_profile_wrong_content_type(api_client, temp_user):
    """24. Gửi sai Content-Type (text/plain) -> 422"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    res = await api_client.patch(
        "/api/v1/users/me",
        content=b'{"user_name": "Tuan"}',
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "text/plain",
        },
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_update_profile_redis_unavailable(api_client, temp_user):
    """25. Redis mất kết nối khi kiểm tra blacklist -> 503 Service Unavailable"""
    token = create_access_token({"sub": str(temp_user.user_id), "email": temp_user.email})

    with patch(
        "app.services.user_service.redis_service.is_token_blacklisted",
        new=AsyncMock(side_effect=ConnectionError("Redis down")),
    ):
        res = await api_client.patch(
            "/api/v1/users/me",
            json={"user_name": "Redis Down"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 503
