import uuid
import pytest
from sqlalchemy import delete

from app.models import User


@pytest.mark.asyncio
async def test_api_register_normalizes_username_and_email(api_client, db_session):
    """Đăng ký thành công -> strip user_name, strip+lower email và lưu DB chuẩn hóa."""
    raw_email = f"  Test_Reg_{uuid.uuid4().hex[:8]}@DailyMeal.VN  "
    expected_email = raw_email.strip().lower()

    try:
        res = await api_client.post(
            "/api/v1/auth/register",
            json={
                "user_name": "  Nguyen Van A  ",
                "email": raw_email,
                "password": "ValidPass@123",
            },
        )
        assert res.status_code == 201
        body = res.json()
        assert body["success"] is True
        assert body["data"]["user_name"] == "Nguyen Van A"
        assert body["data"]["email"] == expected_email
    finally:
        await db_session.rollback()
        await db_session.execute(delete(User).where(User.email == expected_email))
        await db_session.commit()


@pytest.mark.parametrize("bad_name", ["   ", " a ", "a"])
@pytest.mark.asyncio
async def test_api_register_invalid_username_after_strip(api_client, bad_name):
    """user_name rỗng hoặc quá ngắn sau khi strip khoảng trắng -> 422."""
    res = await api_client.post(
        "/api/v1/auth/register",
        json={
            "user_name": bad_name,
            "email": f"bad_name_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            "password": "ValidPass@123",
        },
    )
    assert res.status_code == 422


@pytest.mark.parametrize("short_pw", ["123456", "Aa1@567"])
@pytest.mark.asyncio
async def test_api_register_short_password_rejected(api_client, short_pw):
    """Mật khẩu dưới 8 ký tự khi đăng ký -> bị schema chặn 422."""
    res = await api_client.post(
        "/api/v1/auth/register",
        json={
            "user_name": "Tester",
            "email": f"short_pw_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            "password": short_pw,
        },
    )
    assert res.status_code == 422


@pytest.mark.parametrize(
    "weak_pw",
    [
        "alllower@1",
        "ALLUPPER@1",
        "NoDigits@@",
        "NoSpecial1",
        "New Pass@1",
        "MậtKhẩu@1",
    ],
)
@pytest.mark.asyncio
async def test_api_register_weak_password_rejected(api_client, weak_pw):
    """Mật khẩu không đủ độ mạnh hoặc chứa khoảng trắng / ký tự không hợp lệ -> 400."""
    res = await api_client.post(
        "/api/v1/auth/register",
        json={
            "user_name": "Tester",
            "email": f"weak_pw_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            "password": weak_pw,
        },
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_api_register_duplicate_email_after_normalization(api_client, db_session):
    """Đăng ký trùng email (khác hoa/thường và có khoảng trắng) -> 400."""
    base_email = f"dup_reg_{uuid.uuid4().hex[:8]}@dailymeal.vn"

    try:
        res1 = await api_client.post(
            "/api/v1/auth/register",
            json={
                "user_name": "User One",
                "email": base_email,
                "password": "ValidPass@123",
            },
        )
        assert res1.status_code == 201

        res2 = await api_client.post(
            "/api/v1/auth/register",
            json={
                "user_name": "User Two",
                "email": f"  {base_email.upper()}  ",
                "password": "ValidPass@123",
            },
        )
        assert res2.status_code == 400
    finally:
        await db_session.rollback()
        await db_session.execute(delete(User).where(User.email == base_email))
        await db_session.commit()
