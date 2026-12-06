from unittest.mock import AsyncMock, patch
import uuid

from fastapi import HTTPException
import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.models import User
from app.repositories import user_repo
from app.services import user_service
from app.services.redis_service import redis_service


@pytest_asyncio.fixture
async def temp_reset_user(db_session):
    """Tạo user tạm phục vụ test forgot-password / verify-otp / reset-password và dọn dẹp sau khi chạy xong."""
    admin = await user_repo.get_user_by_id(db_session, user_id=1)
    role_id = admin.role_id if admin else 1

    email = f"test_reset_{uuid.uuid4().hex[:8]}@dailymeal.vn"
    user = User(
        email=email,
        password_hash=user_service.hash_password("OldPass@123"),
        user_name="Reset Tester",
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
        for key in (
            f"reset_pw:{email}",
            f"reset_otp_attempts:{email}",
            f"reset_verified:{email}",
            f"pw_changed_at:{user_id}",
        ):
            try:
                await redis_service.delete_key(key)
            except Exception:
                pass
        await db_session.rollback()
        await db_session.execute(delete(User).where(User.user_id == user_id))
        await db_session.commit()


# ==============================================================
# 1. TEST API POST /api/v1/auth/forgot-password
# ==============================================================
@pytest.mark.asyncio
async def test_api_forgot_password_success(api_client, temp_reset_user):
    """1. Gửi OTP thành công -> 200, lưu OTP 6 số vào Redis và gọi send_otp_email"""
    with patch(
        "app.services.user_service.send_otp_email", new=AsyncMock()
    ) as mock_send:
        res = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )

    assert res.status_code == 200
    assert res.json()["success"] is True

    otp = await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
    assert otp is not None
    assert len(otp) == 6
    assert otp.isdigit()
    mock_send.assert_awaited_once_with(temp_reset_user.email, otp)


@pytest.mark.asyncio
async def test_api_forgot_password_uppercase_email_normalized(
    api_client, temp_reset_user
):
    """2. Email viết hoa vẫn tìm đúng user và chuẩn hóa về chữ thường"""
    with patch(
        "app.services.user_service.send_otp_email", new=AsyncMock()
    ) as mock_send:
        res = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email.upper()},
        )

    assert res.status_code == 200
    otp = await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
    assert otp is not None
    mock_send.assert_awaited_once_with(temp_reset_user.email, otp)


@pytest.mark.asyncio
async def test_api_forgot_password_email_not_found(api_client):
    """3. Email không tồn tại trong DB -> vẫn trả 200 (chống user enumeration) và không gửi email"""
    missing_email = "khongtontai_999@dailymeal.vn"
    with patch(
        "app.services.user_service.send_otp_email", new=AsyncMock()
    ) as mock_send:
        res = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": missing_email},
        )

    assert res.status_code == 200
    assert res.json()["success"] is True
    assert await redis_service.get_value(f"reset_pw:{missing_email}") is None
    mock_send.assert_not_awaited()


@pytest.mark.asyncio
async def test_api_forgot_password_cooldown_spam_blocked(
    api_client, temp_reset_user
):
    """4. Gửi lại liên tiếp trong vòng 60 giây -> bị chặn 429 Too Many Requests"""
    with patch(
        "app.services.user_service.send_otp_email", new=AsyncMock()
    ) as mock_send:
        res1 = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )
        res2 = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )

    assert res1.status_code == 200
    assert res2.status_code == 429
    assert mock_send.await_count == 1


@pytest.mark.parametrize(
    "bad_email", ["", "not-an-email", "abc@", "@gmail.com"]
)
@pytest.mark.asyncio
async def test_api_forgot_password_invalid_email_format(api_client, bad_email):
    """5. Định dạng email không hợp lệ -> 422"""
    res = await api_client.post(
        "/api/v1/auth/forgot-password",
        json={"email": bad_email},
    )

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_forgot_password_missing_email(api_client):
    """6. Thiếu trường email trong payload -> 422"""
    res = await api_client.post("/api/v1/auth/forgot-password", json={})

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_forgot_password_redis_unavailable(
    api_client, temp_reset_user
):
    """7. Redis mất kết nối -> 503 Service Unavailable"""
    with patch(
        "app.services.user_service.redis_service.get_value",
        new=AsyncMock(side_effect=ConnectionError("Redis down")),
    ):
        res = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )

    assert res.status_code == 503


@pytest.mark.asyncio
async def test_service_request_password_reset_smtp_failure_cleans_otp(
    db_session, temp_reset_user
):
    """8. Gửi SMTP thất bại (không dùng BackgroundTasks) -> 502 và xóa OTP khỏi Redis"""
    with patch(
        "app.services.user_service.send_otp_email",
        new=AsyncMock(side_effect=RuntimeError("SMTP failed")),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await user_service.request_password_reset(
                db_session, temp_reset_user.email, background_tasks=None
            )

    assert exc_info.value.status_code == 502
    assert (
        await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
        is None
    )


# ==============================================================
# 2. TEST API POST /api/v1/auth/verify-otp
# ==============================================================
@pytest.mark.asyncio
async def test_api_verify_otp_success(api_client, temp_reset_user):
    """9. Xác thực OTP đúng -> 200, lưu reset_verified và xóa reset_pw"""
    await redis_service.set_value(
        f"reset_pw:{temp_reset_user.email}", "123456", expire_seconds=60
    )

    res = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "123456"},
    )

    assert res.status_code == 200
    assert res.json()["success"] is True
    assert (
        await redis_service.get_value(f"reset_verified:{temp_reset_user.email}")
        == "1"
    )
    assert (
        await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
        is None
    )


@pytest.mark.asyncio
async def test_api_verify_otp_cannot_be_reused(api_client, temp_reset_user):
    """10. OTP đã verify thành công không thể dùng lại lần 2 -> 400"""
    await redis_service.set_value(
        f"reset_pw:{temp_reset_user.email}", "123456", expire_seconds=60
    )

    res1 = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "123456"},
    )
    assert res1.status_code == 200

    res2 = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "123456"},
    )
    assert res2.status_code == 400


@pytest.mark.asyncio
async def test_api_verify_otp_expired_or_missing(api_client, temp_reset_user):
    """11. OTP hết hạn hoặc chưa yêu cầu -> 400"""
    res = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "123456"},
    )

    assert res.status_code == 400


@pytest.mark.asyncio
async def test_api_verify_otp_wrong_code(api_client, temp_reset_user):
    """12. Nhập sai mã OTP -> 400 và không tạo cờ reset_verified"""
    await redis_service.set_value(
        f"reset_pw:{temp_reset_user.email}", "123456", expire_seconds=60
    )

    res = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "000000"},
    )

    assert res.status_code == 400
    assert (
        await redis_service.get_value(f"reset_verified:{temp_reset_user.email}")
        is None
    )


@pytest.mark.asyncio
async def test_api_verify_otp_uppercase_email(api_client, temp_reset_user):
    """13. Email viết hoa khi verify vẫn khớp key chữ thường -> 200"""
    await redis_service.set_value(
        f"reset_pw:{temp_reset_user.email}", "654321", expire_seconds=60
    )

    res = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email.upper(), "reset_code": "654321"},
    )

    assert res.status_code == 200
    assert (
        await redis_service.get_value(f"reset_verified:{temp_reset_user.email}")
        == "1"
    )


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"email": "a@b.com"},
        {"reset_code": "123456"},
    ],
)
@pytest.mark.asyncio
async def test_api_verify_otp_missing_fields(api_client, payload):
    """14. Thiếu trường bắt buộc khi verify OTP -> 422"""
    res = await api_client.post("/api/v1/auth/verify-otp", json=payload)

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_verify_otp_redis_unavailable(api_client, temp_reset_user):
    """15. Redis mất kết nối khi verify OTP -> 503"""
    with patch(
        "app.services.user_service.redis_service.get_value",
        new=AsyncMock(side_effect=ConnectionError("Redis down")),
    ):
        res = await api_client.post(
            "/api/v1/auth/verify-otp",
            json={"email": temp_reset_user.email, "reset_code": "123456"},
        )

    assert res.status_code == 503


# ==============================================================
# 3. TEST API POST /api/v1/auth/reset-password
# ==============================================================
@pytest.mark.asyncio
async def test_api_reset_password_success_end_to_end(
    api_client, db_session, temp_reset_user
):
    """16. Luồng đủ 3 bước: forgot-password -> verify-otp -> reset-password thành công"""
    with patch("app.services.user_service.send_otp_email", new=AsyncMock()):
        res_forgot = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )
    assert res_forgot.status_code == 200

    otp = await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
    assert otp is not None

    res_verify = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": otp},
    )
    assert res_verify.status_code == 200

    res_reset = await api_client.post(
        "/api/v1/auth/reset-password",
        json={"email": temp_reset_user.email, "new_password": "NewPass@123"},
    )

    assert res_reset.status_code == 200
    assert res_reset.json()["success"] is True

    await db_session.refresh(temp_reset_user)
    assert temp_reset_user.password_hash == user_service.hash_password(
        "NewPass@123"
    )
    assert (
        await redis_service.get_value(f"reset_verified:{temp_reset_user.email}")
        is None
    )


@pytest.mark.asyncio
async def test_api_reset_password_without_verify_otp_blocked(
    api_client, db_session, temp_reset_user
):
    """17. Gọi thẳng reset-password khi chưa verify-otp -> bị chặn 400"""
    old_hash = temp_reset_user.password_hash

    res = await api_client.post(
        "/api/v1/auth/reset-password",
        json={"email": temp_reset_user.email, "new_password": "NewPass@123"},
    )

    assert res.status_code == 400
    await db_session.refresh(temp_reset_user)
    assert temp_reset_user.password_hash == old_hash


@pytest.mark.asyncio
async def test_api_reset_password_cannot_use_other_users_verification(
    api_client, db_session, temp_reset_user
):
    """18. Không thể dùng cờ verify của email khác để đổi mật khẩu cho email nạn nhân"""
    other_email = "other@dailymeal.vn"
    await redis_service.set_value(
        f"reset_verified:{other_email}", "1", expire_seconds=300
    )
    try:
        res = await api_client.post(
            "/api/v1/auth/reset-password",
            json={
                "email": temp_reset_user.email,
                "new_password": "HackPass@123",
            },
        )
        assert res.status_code == 400
    finally:
        await redis_service.delete_key(f"reset_verified:{other_email}")


@pytest.mark.asyncio
async def test_api_reset_password_verified_flag_cannot_be_reused(
    api_client, temp_reset_user
):
    """19. Cờ reset_verified bị xóa sau khi đổi mật khẩu -> gọi lần 2 bị chặn 400"""
    await redis_service.set_value(
        f"reset_verified:{temp_reset_user.email}", "1", expire_seconds=300
    )

    res1 = await api_client.post(
        "/api/v1/auth/reset-password",
        json={"email": temp_reset_user.email, "new_password": "NewPass@123"},
    )
    assert res1.status_code == 200

    res2 = await api_client.post(
        "/api/v1/auth/reset-password",
        json={"email": temp_reset_user.email, "new_password": "Another@123"},
    )
    assert res2.status_code == 400


@pytest.mark.asyncio
async def test_api_reset_password_uppercase_email_works(
    api_client, db_session, temp_reset_user
):
    """20. Email viết hoa ở bước reset-password vẫn khớp key chữ thường -> 200"""
    await redis_service.set_value(
        f"reset_verified:{temp_reset_user.email}", "1", expire_seconds=300
    )

    res = await api_client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": temp_reset_user.email.upper(),
            "new_password": "NewPass@123",
        },
    )

    assert res.status_code == 200
    await db_session.refresh(temp_reset_user)
    assert temp_reset_user.password_hash == user_service.hash_password(
        "NewPass@123"
    )


@pytest.mark.asyncio
async def test_api_forgot_password_background_smtp_failure_cleans_otp(
    api_client, temp_reset_user
):
    """26. Gửi SMTP trong BackgroundTasks thất bại -> dọn reset_pw để user gửi lại ngay không bị 429"""
    with patch(
        "app.services.user_service.send_otp_email",
        new=AsyncMock(side_effect=RuntimeError("SMTP failed")),
    ):
        res1 = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )
    assert res1.status_code == 200
    assert (
        await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
        is None
    )

    with patch(
        "app.services.user_service.send_otp_email", new=AsyncMock()
    ) as mock_send:
        res2 = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )
    assert res2.status_code == 200
    mock_send.assert_awaited_once()


@pytest.mark.asyncio
async def test_api_verify_otp_max_attempts_invalidates_otp(
    api_client, temp_reset_user
):
    """27. Nhập sai OTP 5 lần -> trả 429 và vô hiệu hóa OTP hiện tại"""
    await redis_service.set_value(
        f"reset_pw:{temp_reset_user.email}", "123456", expire_seconds=60
    )

    for _ in range(4):
        res_bad = await api_client.post(
            "/api/v1/auth/verify-otp",
            json={"email": temp_reset_user.email, "reset_code": "000000"},
        )
        assert res_bad.status_code == 400

    res_fifth = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "000000"},
    )
    assert res_fifth.status_code == 429
    assert (
        await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
        is None
    )

    res_after = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "123456"},
    )
    assert res_after.status_code == 400


@pytest.mark.asyncio
async def test_api_reset_password_invalidates_existing_tokens(
    api_client, temp_reset_user
):
    """28. Token cấp trước khi reset-password bị thu hồi (401), token cấp sau dùng được (200)"""
    from app.core.security import create_access_token

    old_token = create_access_token(
        {"sub": str(temp_reset_user.user_id), "email": temp_reset_user.email}
    )
    await redis_service.set_value(
        f"reset_verified:{temp_reset_user.email}", "1", expire_seconds=300
    )

    res_reset = await api_client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": temp_reset_user.email,
            "new_password": "NewPass@123",
        },
    )
    assert res_reset.status_code == 200

    res_old = await api_client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {old_token}"},
    )
    assert res_old.status_code == 401

    new_token = create_access_token(
        {"sub": str(temp_reset_user.user_id), "email": temp_reset_user.email}
    )
    res_new = await api_client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {new_token}"},
    )
    assert res_new.status_code == 200


@pytest.mark.parametrize(
    "bad_pw,expected_status",
    [
        ("Aa1@", 422),
        ("Aa1@567", 422),
        ("Aa1@" + "a" * 97, 422),
        ("        ", 400),
        ("New Pass@1", 400),
        ("ALLUPPER@1", 400),
        ("alllower@1", 400),
        ("NoDigits@@", 400),
        ("NoSpecial1", 400),
        ("MậtKhẩu@1", 400),
    ],
)
@pytest.mark.asyncio
async def test_api_reset_password_invalid_new_password(
    api_client, db_session, temp_reset_user, bad_pw, expected_status
):
    """21. Mật khẩu mới vi phạm ràng buộc độ dài/độ mạnh/ký tự -> 400/422 & giữ nguyên DB"""
    old_hash = temp_reset_user.password_hash
    await redis_service.set_value(
        f"reset_verified:{temp_reset_user.email}", "1", expire_seconds=300
    )

    res = await api_client.post(
        "/api/v1/auth/reset-password",
        json={"email": temp_reset_user.email, "new_password": bad_pw},
    )

    assert res.status_code == expected_status
    await db_session.refresh(temp_reset_user)
    assert temp_reset_user.password_hash == old_hash


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"email": "a@b.com"},
        {"new_password": "NewPass@123"},
    ],
)
@pytest.mark.asyncio
async def test_api_reset_password_missing_fields(api_client, payload):
    """22. Thiếu trường bắt buộc -> 422"""
    res = await api_client.post("/api/v1/auth/reset-password", json=payload)

    assert res.status_code == 422


@pytest.mark.asyncio
async def test_api_reset_password_redis_unavailable(
    api_client, temp_reset_user
):
    """23. Redis mất kết nối khi kiểm tra cờ verify -> 503 Service Unavailable"""
    with patch(
        "app.services.user_service.redis_service.get_value",
        new=AsyncMock(side_effect=ConnectionError("Redis down")),
    ):
        res = await api_client.post(
            "/api/v1/auth/reset-password",
            json={
                "email": temp_reset_user.email,
                "new_password": "NewPass@123",
            },
        )

    assert res.status_code == 503


@pytest.mark.asyncio
async def test_api_reset_password_user_not_found(api_client):
    """24. Có cờ reset_verified trong Redis nhưng user không tồn tại trong DB -> 404"""
    ghost_email = "ghost_reset@dailymeal.vn"
    await redis_service.set_value(
        f"reset_verified:{ghost_email}", "1", expire_seconds=300
    )
    try:
        res = await api_client.post(
            "/api/v1/auth/reset-password",
            json={"email": ghost_email, "new_password": "NewPass@123"},
        )
        assert res.status_code == 404
    finally:
        await redis_service.delete_key(f"reset_verified:{ghost_email}")


@pytest.mark.asyncio
async def test_api_reset_password_delete_verified_redis_failure_still_succeeds(
    api_client, db_session, temp_reset_user
):
    """25. DB đã đổi mật khẩu xong nhưng Redis lỗi lúc xóa cờ verify -> vẫn trả 200"""
    await redis_service.set_value(
        f"reset_verified:{temp_reset_user.email}", "1", expire_seconds=300
    )

    with patch(
        "app.services.user_service.redis_service.delete_key",
        new=AsyncMock(side_effect=ConnectionError("Redis hiccup")),
    ):
        res = await api_client.post(
            "/api/v1/auth/reset-password",
            json={
                "email": temp_reset_user.email,
                "new_password": "NewPass@123",
            },
        )

    assert res.status_code == 200
    await db_session.refresh(temp_reset_user)
    assert temp_reset_user.password_hash == user_service.hash_password(
        "NewPass@123"
    )


@pytest.mark.asyncio
async def test_api_forgot_password_background_smtp_failure_cleans_otp(
    api_client, temp_reset_user
):
    """26. Gửi SMTP trong BackgroundTasks thất bại -> dọn reset_pw để user gửi lại ngay không bị 429"""
    with patch(
        "app.services.user_service.send_otp_email",
        new=AsyncMock(side_effect=RuntimeError("SMTP failed")),
    ):
        res1 = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )
    assert res1.status_code == 200
    assert (
        await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
        is None
    )

    with patch(
        "app.services.user_service.send_otp_email", new=AsyncMock()
    ) as mock_send:
        res2 = await api_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": temp_reset_user.email},
        )
    assert res2.status_code == 200
    mock_send.assert_awaited_once()


@pytest.mark.asyncio
async def test_api_verify_otp_max_attempts_invalidates_otp(
    api_client, temp_reset_user
):
    """27. Nhập sai OTP 5 lần -> trả 429 và vô hiệu hóa OTP hiện tại"""
    await redis_service.set_value(
        f"reset_pw:{temp_reset_user.email}", "123456", expire_seconds=60
    )

    for _ in range(4):
        res_bad = await api_client.post(
            "/api/v1/auth/verify-otp",
            json={"email": temp_reset_user.email, "reset_code": "000000"},
        )
        assert res_bad.status_code == 400

    res_fifth = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "000000"},
    )
    assert res_fifth.status_code == 429
    assert (
        await redis_service.get_value(f"reset_pw:{temp_reset_user.email}")
        is None
    )

    res_after = await api_client.post(
        "/api/v1/auth/verify-otp",
        json={"email": temp_reset_user.email, "reset_code": "123456"},
    )
    assert res_after.status_code == 400


@pytest.mark.asyncio
async def test_api_reset_password_invalidates_existing_tokens(
    api_client, temp_reset_user
):
    """28. Token cấp trước khi reset-password bị thu hồi (401), token cấp sau dùng được (200)"""
    from app.core.security import create_access_token

    old_token = create_access_token(
        {"sub": str(temp_reset_user.user_id), "email": temp_reset_user.email}
    )
    await redis_service.set_value(
        f"reset_verified:{temp_reset_user.email}", "1", expire_seconds=300
    )

    res_reset = await api_client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": temp_reset_user.email,
            "new_password": "NewPass@123",
        },
    )
    assert res_reset.status_code == 200

    res_old = await api_client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {old_token}"},
    )
    assert res_old.status_code == 401

    new_token = create_access_token(
        {"sub": str(temp_reset_user.user_id), "email": temp_reset_user.email}
    )
    res_new = await api_client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {new_token}"},
    )
    assert res_new.status_code == 200
