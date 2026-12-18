import uuid
from unittest.mock import AsyncMock, patch
import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.security import create_access_token, decode_access_token
from app.models import User
from app.repositories import user_repo
from app.services import user_service
from app.services.redis_service import redis_service


# ==============================================================
# 5. TEST API PATCH /api/v1/users/me/password
# ==============================================================
@pytest_asyncio.fixture
async def temp_user_with_password(db_session):
    """Tạo user tạm có password_hash hợp lệ để test đổi mật khẩu."""
    admin = await user_repo.get_user_by_id(db_session, user_id=1)
    role_id = admin.role_id if admin else 1

    user = User(
        email=f"test_pw_{uuid.uuid4().hex[:8]}@dailymeal.vn",
        password_hash=user_service.hash_password("OldPass@123"),
        user_name="Password Tester",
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


@pytest.mark.asyncio
async def test_api_change_password_success(
    api_client, db_session, temp_user_with_password
):
    """1. Đổi mật khẩu thành công -> 200 & lưu hash mới vào DB"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": "NewPass@123"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    assert res.json()["success"] is True

    await db_session.refresh(user)
    assert user.password_hash == user_service.hash_password("NewPass@123")


@pytest.mark.asyncio
async def test_api_change_password_wrong_current_password(
    api_client, db_session, temp_user_with_password
):
    """2. Nhập sai mật khẩu hiện tại -> 400 & DB giữ nguyên hash cũ"""
    user = temp_user_with_password
    old_hash = user.password_hash
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "WrongPass@123", "new_password": "NewPass@123"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400
    await db_session.refresh(user)
    assert user.password_hash == old_hash


@pytest.mark.asyncio
async def test_api_change_password_same_as_old(api_client, temp_user_with_password):
    """3. Mật khẩu mới trùng với mật khẩu cũ -> 400"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": "OldPass@123"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.parametrize(
    "short_pw,expected_status",
    [
        ("Aa1@", 422),      # < 8 ký tự: bị schema ChangePasswordRequest chặn
        ("Aa1@567", 422),   # < 8 ký tự: bị schema ChangePasswordRequest chặn
    ],
)
@pytest.mark.asyncio
async def test_api_change_password_too_short(
    api_client, temp_user_with_password, short_pw, expected_status
):
    """4. Mật khẩu mới không đủ ký tự (< 8 ký tự) -> 400/422"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": short_pw},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == expected_status


@pytest.mark.asyncio
async def test_api_change_password_too_long(api_client, temp_user_with_password):
    """5. Mật khẩu mới vượt quá 100 ký tự -> 422"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": "Aa1@" + "a" * 97},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.parametrize("ws_pw", ["        ", "New Pass@1", " NewPass@1"])
@pytest.mark.asyncio
async def test_api_change_password_whitespace(
    api_client, temp_user_with_password, ws_pw
):
    """6. Mật khẩu mới toàn khoảng trắng hoặc chứa khoảng trắng -> 400"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": ws_pw},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.parametrize(
    "weak_pw",
    [
        "ALLUPPER@1",   # thiếu chữ thường
        "alllower@1",   # thiếu chữ hoa
        "NoDigits@@",   # thiếu chữ số
        "NoSpecial1",   # thiếu ký tự đặc biệt
    ],
)
@pytest.mark.asyncio
async def test_api_change_password_weak_strength(
    api_client, temp_user_with_password, weak_pw
):
    """7. Mật khẩu mới không đủ điều kiện độ mạnh -> 400"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": weak_pw},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.parametrize(
    "bad_char_pw",
    [
        "MậtKhẩu@1",     # chữ có dấu
        "PassWord@1😀",  # emoji
        "PassWord\n@1",  # ký tự điều khiển
    ],
)
@pytest.mark.asyncio
async def test_api_change_password_invalid_characters(
    api_client, temp_user_with_password, bad_char_pw
):
    """8. Mật khẩu chứa ký tự ngoài ASCII chuẩn (dấu, emoji, control char) -> 400"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": bad_char_pw},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 400


@pytest.mark.asyncio
async def test_api_change_password_missing_token(api_client):
    """9. Không gửi token -> 401/403"""
    res = await api_client.patch(
        "/api/v1/users/me/password",
        json={"current_password": "OldPass@123", "new_password": "NewPass@123"},
    )

    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_api_change_password_blacklisted_token(api_client, temp_user_with_password):
    """10. Dùng token đã logout (blacklist) -> 401"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})
    jti = decode_access_token(token)["jti"]

    await redis_service.add_token_to_blacklist(jti, 60)
    try:
        res = await api_client.patch(
            "/api/v1/users/me/password",
            json={"current_password": "OldPass@123", "new_password": "NewPass@123"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 401
    finally:
        await redis_service.delete_key(f"blacklist:{jti}")


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"current_password": "OldPass@123"},
        {"new_password": "NewPass@123"},
    ],
)
@pytest.mark.asyncio
async def test_api_change_password_missing_fields(
    api_client, temp_user_with_password, payload
):
    """11. Thiếu trường bắt buộc trong payload -> 422"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    res = await api_client.patch(
        "/api/v1/users/me/password",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_change_password_old_password_rejected_after_change(
    api_client, temp_user_with_password
):
    """12. Sau khi đổi mật khẩu: token cũ bị hủy (401) và mật khẩu cũ bị từ chối khi dùng token mới (400)"""
    user = temp_user_with_password
    old_token = create_access_token({"sub": str(user.user_id), "email": user.email})
    old_jti = decode_access_token(old_token)["jti"]

    try:
        res1 = await api_client.patch(
            "/api/v1/users/me/password",
            json={"current_password": "OldPass@123", "new_password": "NewPass@123"},
            headers={"Authorization": f"Bearer {old_token}"},
        )
        assert res1.status_code == 200

        # Token cũ phải bị hủy (yêu cầu đăng nhập lại)
        res_old_token = await api_client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {old_token}"},
        )
        assert res_old_token.status_code == 401

        # Đăng nhập lại (token mới) nhưng nhập lại mật khẩu cũ -> 400
        new_token = create_access_token({"sub": str(user.user_id), "email": user.email})
        res2 = await api_client.patch(
            "/api/v1/users/me/password",
            json={"current_password": "OldPass@123", "new_password": "Another@123"},
            headers={"Authorization": f"Bearer {new_token}"},
        )
        assert res2.status_code == 400
    finally:
        await redis_service.delete_key(f"blacklist:{old_jti}")


@pytest.mark.asyncio
async def test_api_change_password_redis_blacklist_failure_still_succeeds(
    api_client, db_session, temp_user_with_password
):
    """13. Redis lỗi khi ghi blacklist sau khi đổi mật khẩu -> DB vẫn cập nhật và API trả 200"""
    user = temp_user_with_password
    token = create_access_token({"sub": str(user.user_id), "email": user.email})

    with patch(
        "app.services.user_service.redis_service.add_token_to_blacklist",
        new=AsyncMock(side_effect=ConnectionError("Redis down")),
    ):
        res = await api_client.patch(
            "/api/v1/users/me/password",
            json={"current_password": "OldPass@123", "new_password": "NewPass@123"},
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 200
    await db_session.refresh(user)
    assert user.password_hash == user_service.hash_password("NewPass@123")
