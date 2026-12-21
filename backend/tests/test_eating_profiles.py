from datetime import date
import uuid

import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.security import create_access_token
from app.models import EatingProfile, User
from app.repositories import user_repo


@pytest_asyncio.fixture
async def temp_user(db_session):
    """Tạo user tạm cho test eating_profile và dọn dẹp (cascade xóa hồ sơ) sau khi chạy xong."""
    admin = await user_repo.get_user_by_id(db_session, user_id=1)
    role_id = admin.role_id if admin else 1

    user = User(
        email=f"test_ep_{uuid.uuid4().hex[:8]}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="Eating Profile Tester",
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


def _auth_headers(user: User) -> dict:
    token = create_access_token({"sub": str(user.user_id), "email": user.email})
    return {"Authorization": f"Bearer {token}"}


# ==============================================================
# 1. TẠO HỒ SƠ HỢP LỆ & GIÁ TRỊ MẶC ĐỊNH
# ==============================================================
@pytest.mark.asyncio
async def test_create_eating_profile_valid_with_explicit_activity_level(
    api_client, temp_user
):
    current_year = date.today().year
    birth_year = current_year - 28

    res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": "Bố Minh",
            "birth_year": birth_year,
            "sex": "MALE",
            "activity_level": "MODERATE",
            "spice_level": 3,
        },
        headers=_auth_headers(temp_user),
    )

    assert res.status_code == 201
    data = res.json()["data"]
    assert data["profile_name"] == "Bố Minh"
    assert data["birth_year"] == birth_year
    assert data["age"] == 28
    assert data["sex"] == "MALE"
    assert data["activity_level"] == "MODERATE"
    assert data["is_child"] is False
    assert data["is_elderly"] is False
    assert data["spice_level"] == 3


@pytest.mark.asyncio
async def test_create_eating_profile_default_activity_level_light(
    api_client, temp_user
):
    current_year = date.today().year
    birth_year = current_year - 32

    res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": "Mẹ Lan",
            "birth_year": birth_year,
            "sex": "FEMALE",
        },
        headers=_auth_headers(temp_user),
    )

    assert res.status_code == 201
    data = res.json()["data"]
    assert data["activity_level"] == "LIGHT"
    assert data["birth_year"] == birth_year
    assert data["age"] == 32
    assert data["sex"] == "FEMALE"


# ==============================================================
# 2. THIẾU TRƯỜNG BẮT BUỘC KHI TẠO
# ==============================================================
@pytest.mark.asyncio
async def test_create_eating_profile_missing_birth_year_returns_422(
    api_client, temp_user
):
    res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": "Thiếu năm sinh",
            "sex": "MALE",
        },
        headers=_auth_headers(temp_user),
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_create_eating_profile_missing_sex_returns_422(api_client, temp_user):
    res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": "Thiếu giới tính",
            "birth_year": 1995,
        },
        headers=_auth_headers(temp_user),
    )
    assert res.status_code == 422


# ==============================================================
# 3. SAI MIỀN GIÁ TRỊ / ENUM
# ==============================================================
@pytest.mark.asyncio
@pytest.mark.parametrize(
    "bad_payload",
    [
        {"profile_name": "Năm quá nhỏ", "birth_year": 1899, "sex": "MALE"},
        {
            "profile_name": "Năm tương lai",
            "birth_year": date.today().year + 1,
            "sex": "FEMALE",
        },
        {"profile_name": "Giới tính sai", "birth_year": 1995, "sex": "UNKNOWN"},
        {
            "profile_name": "Vận động sai",
            "birth_year": 1995,
            "sex": "MALE",
            "activity_level": "EXTREME",
        },
    ],
)
async def test_create_eating_profile_invalid_domain_or_enum_returns_422(
    api_client, temp_user, bad_payload
):
    res = await api_client.post(
        "/api/v1/eating-profiles",
        json=bad_payload,
        headers=_auth_headers(temp_user),
    )
    assert res.status_code == 422


# ==============================================================
# 4. ĐỒNG BỘ CỜ TUỔI is_child (< 12) & is_elderly (>= 60)
# ==============================================================
@pytest.mark.asyncio
@pytest.mark.parametrize(
    "age,expected_child,expected_elderly",
    [
        (5, True, False),
        (11, True, False),
        (12, False, False),
        (30, False, False),
        (59, False, False),
        (60, False, True),
        (72, False, True),
    ],
)
async def test_create_syncs_age_flags_from_birth_year(
    api_client, temp_user, age, expected_child, expected_elderly
):
    current_year = date.today().year
    birth_year = current_year - age

    # Cố tình truyền cờ ngược để xác nhận backend luôn ghi đè theo birth_year
    res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": f"Thành viên {age} tuổi",
            "birth_year": birth_year,
            "sex": "FEMALE",
            "is_child": not expected_child,
            "is_elderly": False,
        },
        headers=_auth_headers(temp_user),
    )

    assert res.status_code == 201
    data = res.json()["data"]
    assert data["age"] == age
    assert data["is_child"] is expected_child
    assert data["is_elderly"] is expected_elderly


@pytest.mark.asyncio
async def test_update_birth_year_resyncs_age_and_flags(api_client, temp_user):
    current_year = date.today().year
    headers = _auth_headers(temp_user)

    create_res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": "Bé Bo",
            "birth_year": current_year - 6,
            "sex": "MALE",
        },
        headers=headers,
    )
    assert create_res.status_code == 201
    profile_id = create_res.json()["data"]["profile_id"]
    assert create_res.json()["data"]["is_child"] is True
    assert create_res.json()["data"]["is_elderly"] is False

    # Đổi sang 65 tuổi -> is_child=False, is_elderly=True
    update_res = await api_client.put(
        f"/api/v1/eating-profiles/{profile_id}",
        json={"birth_year": current_year - 65, "activity_level": "HEAVY"},
        headers=headers,
    )
    assert update_res.status_code == 200
    updated = update_res.json()["data"]
    assert updated["age"] == 65
    assert updated["is_child"] is False
    assert updated["is_elderly"] is True
    assert updated["activity_level"] == "HEAVY"


# ==============================================================
# 5. CHẶN GỬI NULL KHI CẬP NHẬT & PARTIAL UPDATE
# ==============================================================
@pytest.mark.asyncio
@pytest.mark.parametrize(
    "null_payload",
    [
        {"birth_year": None},
        {"sex": None},
        {"activity_level": None},
        {"profile_name": None},
    ],
)
async def test_update_rejects_explicit_null_fields(
    api_client, temp_user, null_payload
):
    headers = _auth_headers(temp_user)
    create_res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": "Hồ sơ chuẩn",
            "birth_year": 1995,
            "sex": "MALE",
            "activity_level": "MODERATE",
        },
        headers=headers,
    )
    profile_id = create_res.json()["data"]["profile_id"]

    res = await api_client.put(
        f"/api/v1/eating-profiles/{profile_id}",
        json=null_payload,
        headers=headers,
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_update_partial_omitted_fields_preserves_existing_values(
    api_client, temp_user
):
    headers = _auth_headers(temp_user)
    create_res = await api_client.post(
        "/api/v1/eating-profiles",
        json={
            "profile_name": "Tên cũ",
            "birth_year": 1992,
            "sex": "FEMALE",
            "activity_level": "MODERATE",
            "spice_level": 2,
        },
        headers=headers,
    )
    profile_id = create_res.json()["data"]["profile_id"]

    # Chỉ gửi profile_name và restrictions=None -> giữ nguyên các trường còn lại
    res = await api_client.put(
        f"/api/v1/eating-profiles/{profile_id}",
        json={"profile_name": "Tên mới", "restrictions": None},
        headers=headers,
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["profile_name"] == "Tên mới"
    assert data["birth_year"] == 1992
    assert data["sex"] == "FEMALE"
    assert data["activity_level"] == "MODERATE"
    assert data["spice_level"] == 2


# ==============================================================
# 6. TƯƠNG THÍCH & CẬP NHẬT HỒ SƠ CŨ (birth_year=NULL, sex=NULL)
# ==============================================================
@pytest.mark.asyncio
async def test_legacy_profile_read_and_update_compatibility(
    api_client, db_session, temp_user
):
    headers = _auth_headers(temp_user)
    current_year = date.today().year

    # Chèn trực tiếp bản ghi hồ sơ cũ chưa có birth_year và sex
    legacy = EatingProfile(
        user_id=temp_user.user_id,
        profile_name="Hồ sơ cũ",
        birth_year=None,
        sex=None,
        activity_level="LIGHT",
        is_child=True,
        is_elderly=False,
        spice_level=1,
    )
    db_session.add(legacy)
    await db_session.commit()
    await db_session.refresh(legacy)
    profile_id = legacy.profile_id

    # 1) Đọc hồ sơ cũ -> age=None, birth_year=None, sex=None, activity_level='LIGHT'
    get_res = await api_client.get(
        f"/api/v1/eating-profiles/{profile_id}",
        headers=headers,
    )
    assert get_res.status_code == 200
    get_data = get_res.json()["data"]
    assert get_data["birth_year"] is None
    assert get_data["age"] is None
    assert get_data["sex"] is None
    assert get_data["activity_level"] == "LIGHT"
    assert get_data["is_child"] is True

    # 2) Cập nhật một phần (chỉ tên & độ cay) trên hồ sơ cũ -> thành công, giữ null cũ
    partial_res = await api_client.put(
        f"/api/v1/eating-profiles/{profile_id}",
        json={"profile_name": "Hồ sơ cũ đã đổi tên", "spice_level": 0},
        headers=headers,
    )
    assert partial_res.status_code == 200
    partial_data = partial_res.json()["data"]
    assert partial_data["profile_name"] == "Hồ sơ cũ đã đổi tên"
    assert partial_data["spice_level"] == 0
    assert partial_data["birth_year"] is None
    assert partial_data["age"] is None
    assert partial_data["sex"] is None
    assert partial_data["is_child"] is True

    # 3) Bổ sung birth_year & sex cho hồ sơ cũ -> tự tính age và đồng bộ cờ tuổi
    backfill_res = await api_client.put(
        f"/api/v1/eating-profiles/{profile_id}",
        json={
            "birth_year": current_year - 68,
            "sex": "MALE",
            "activity_level": "MODERATE",
        },
        headers=headers,
    )
    assert backfill_res.status_code == 200
    backfill_data = backfill_res.json()["data"]
    assert backfill_data["birth_year"] == current_year - 68
    assert backfill_data["age"] == 68
    assert backfill_data["sex"] == "MALE"
    assert backfill_data["activity_level"] == "MODERATE"
    assert backfill_data["is_child"] is False
    assert backfill_data["is_elderly"] is True
