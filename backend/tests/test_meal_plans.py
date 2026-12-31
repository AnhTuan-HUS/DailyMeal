import asyncio
from datetime import date, timedelta
import uuid

import pytest
import pytest_asyncio
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.chat.context_builder import context_builder
from app.core.security import create_access_token
from app.models import MealPlanItem, Recipe, User
from app.schemas.meal_plan import MealPlanDayUpsert, MealPlanSlotItemIn
from app.services import meal_plan_service
from tests.conftest import _get_test_database_uri


@pytest_asyncio.fixture
async def temp_users(db_session):
    """Factory tạo user tạm để kiểm thử cô lập dữ liệu thực đơn giữa các tài khoản."""
    created_ids: list[int] = []

    async def _create() -> tuple[int, dict]:
        user = User(
            email=f"test_mp_{uuid.uuid4().hex[:8]}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name="Meal Plan Tester",
            role_id=3,
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)
        uid = user.user_id
        created_ids.append(uid)
        token = create_access_token({"sub": str(uid), "email": user.email})
        return uid, {"Authorization": f"Bearer {token}"}

    try:
        yield _create
    finally:
        if created_ids:
            await db_session.rollback()
            await db_session.execute(
                delete(MealPlanItem).where(MealPlanItem.user_id.in_(created_ids))
            )
            await db_session.execute(delete(User).where(User.user_id.in_(created_ids)))
            await db_session.commit()


@pytest_asyncio.fixture
async def temp_recipes(db_session):
    """Tạo 3 công thức tạm phục vụ test kế hoạch thực đơn."""
    suffix = uuid.uuid4().hex[:6]
    r1 = Recipe(
        recipe_name=f"Phở bò tái {suffix}",
        instructions="Nấu phở bò",
        cooking_time=25,
        servings=1,
        dish_type_id=1,
        cooking_method_id=1,
    )
    r2 = Recipe(
        recipe_name=f"Thịt kho tàu {suffix}",
        instructions="Kho thịt trứng",
        cooking_time=40,
        servings=1,
        dish_type_id=1,
        cooking_method_id=1,
    )
    r3 = Recipe(
        recipe_name=f"Canh chua cá lóc {suffix}",
        instructions="Nấu canh chua",
        cooking_time=20,
        servings=1,
        dish_type_id=2,
        cooking_method_id=1,
    )
    db_session.add_all([r1, r2, r3])
    await db_session.commit()
    await db_session.refresh(r1)
    await db_session.refresh(r2)
    await db_session.refresh(r3)
    ids = [r1.recipe_id, r2.recipe_id, r3.recipe_id]
    try:
        yield (r1, r2, r3)
    finally:
        await db_session.rollback()
        await db_session.execute(
            delete(MealPlanItem).where(MealPlanItem.recipe_id.in_(ids))
        )
        await db_session.execute(delete(Recipe).where(Recipe.recipe_id.in_(ids)))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_meal_plans_requires_auth(api_client):
    """Cả 4 endpoint /api/v1/meal-plans đều bắt buộc đăng nhập."""
    today = date.today().isoformat()
    assert (await api_client.get("/api/v1/meal-plans")).status_code in (401, 403)
    assert (
        await api_client.put(
            f"/api/v1/meal-plans/days/{today}",
            json={"servings": 2, "breakfast": []},
        )
    ).status_code in (401, 403)
    assert (
        await api_client.put(
            "/api/v1/meal-plans/week",
            json={"from_date": today, "to_date": today, "days": []},
        )
    ).status_code in (401, 403)
    assert (await api_client.delete(f"/api/v1/meal-plans/days/{today}")).status_code in (
        401,
        403,
    )


@pytest.mark.asyncio
async def test_api_meal_plans_day_crud_partial_update_and_delete(
    api_client, temp_users, temp_recipes
):
    """Test đầy đủ vòng đời theo ngày: GET rỗng -> PUT cả ngày -> partial update -> cập nhật servings -> DELETE 1 bữa & cả ngày."""
    _, headers_a = await temp_users()
    _, headers_b = await temp_users()
    r1, r2, r3 = temp_recipes
    target_day = date(2026, 12, 30)
    day_str = target_day.isoformat()

    # 1. GET mặc định (tuần hiện tại) trả về days rỗng
    res_default = await api_client.get("/api/v1/meal-plans", headers=headers_a)
    assert res_default.status_code == 200
    body_default = res_default.json()
    assert body_default["success"] is True
    assert body_default["data"]["days"] == []

    # 2. PUT lưu cả ngày (có recipe_id lặp trong bữa trưa để kiểm tra tự khử trùng)
    res_put = await api_client.put(
        f"/api/v1/meal-plans/days/{day_str}",
        json={
            "servings": 2,
            "breakfast": [{"recipe_id": r1.recipe_id, "dish_role": "breakfast"}],
            "lunch": [
                {"recipe_id": r2.recipe_id, "dish_role": "main"},
                {"recipe_id": r3.recipe_id, "dish_role": "soup"},
                {"recipe_id": r2.recipe_id, "dish_role": "side"},
            ],
            "dinner": [{"recipe_id": r2.recipe_id, "dish_role": "main"}],
        },
        headers=headers_a,
    )
    assert res_put.status_code == 200
    day_data = res_put.json()["data"]
    assert day_data["plan_date"] == day_str
    assert day_data["servings"] == 2
    assert [x["recipe_id"] for x in day_data["breakfast"]] == [r1.recipe_id]
    assert [x["recipe_id"] for x in day_data["lunch"]] == [r2.recipe_id, r3.recipe_id]
    assert [x["sort_order"] for x in day_data["lunch"]] == [0, 1]
    assert day_data["breakfast"][0]["cook_time_minutes"] == 25
    assert "calories" in day_data["breakfast"][0]
    assert "protein_g" in day_data["breakfast"][0]
    assert "carbs_g" in day_data["breakfast"][0]
    assert "fat_g" in day_data["breakfast"][0]
    assert "fiber_g" in day_data["breakfast"][0]

    # 3. Partial update: chỉ sửa bữa trưa, không gửi servings/breakfast/dinner -> giữ nguyên các bữa kia & servings=2
    res_partial = await api_client.put(
        f"/api/v1/meal-plans/days/{day_str}",
        json={
            "lunch": [{"recipe_id": r3.recipe_id, "dish_role": "soup"}],
        },
        headers=headers_a,
    )
    assert res_partial.status_code == 200
    partial_data = res_partial.json()["data"]
    assert partial_data["servings"] == 2
    assert [x["recipe_id"] for x in partial_data["breakfast"]] == [r1.recipe_id]
    assert [x["recipe_id"] for x in partial_data["lunch"]] == [r3.recipe_id]
    assert [x["recipe_id"] for x in partial_data["dinner"]] == [r2.recipe_id]

    # 4. Chỉ cập nhật servings=6 -> đồng bộ cho toàn bộ ngày mà không làm mất món
    res_servings = await api_client.put(
        f"/api/v1/meal-plans/days/{day_str}",
        json={"servings": 6},
        headers=headers_a,
    )
    assert res_servings.status_code == 200
    assert res_servings.json()["data"]["servings"] == 6
    assert len(res_servings.json()["data"]["breakfast"]) == 1
    assert len(res_servings.json()["data"]["lunch"]) == 1
    assert len(res_servings.json()["data"]["dinner"]) == 1

    # 5. User B không thấy và không xóa được thực đơn của User A
    res_b_get = await api_client.get(
        "/api/v1/meal-plans",
        params={"from_date": day_str, "to_date": day_str},
        headers=headers_b,
    )
    assert res_b_get.status_code == 200
    assert res_b_get.json()["data"]["days"] == []

    res_b_del = await api_client.delete(
        f"/api/v1/meal-plans/days/{day_str}", headers=headers_b
    )
    assert res_b_del.status_code == 200
    assert res_b_del.json()["data"]["deleted_count"] == 0

    # 6. User A xóa riêng bữa trưa -> deleted_count=1, sáng & tối còn nguyên
    res_del_lunch = await api_client.delete(
        f"/api/v1/meal-plans/days/{day_str}",
        params={"meal_type": "lunch"},
        headers=headers_a,
    )
    assert res_del_lunch.status_code == 200
    assert res_del_lunch.json()["data"] == {
        "plan_date": day_str,
        "meal_type": "lunch",
        "deleted_count": 1,
    }

    res_check = await api_client.get(
        "/api/v1/meal-plans",
        params={"from_date": day_str, "to_date": day_str},
        headers=headers_a,
    )
    assert len(res_check.json()["data"]["days"]) == 1
    assert res_check.json()["data"]["days"][0]["lunch"] == []
    assert len(res_check.json()["data"]["days"][0]["breakfast"]) == 1
    assert len(res_check.json()["data"]["days"][0]["dinner"]) == 1

    # 7. Xóa toàn bộ ngày -> deleted_count=2
    res_del_all = await api_client.delete(
        f"/api/v1/meal-plans/days/{day_str}", headers=headers_a
    )
    assert res_del_all.status_code == 200
    assert res_del_all.json()["data"] == {
        "plan_date": day_str,
        "meal_type": None,
        "deleted_count": 2,
    }


@pytest.mark.asyncio
async def test_api_meal_plans_week_sync_replace_and_merge(
    api_client, temp_users, temp_recipes
):
    """Test PUT /api/v1/meal-plans/week với replace_range=True và replace_range=False."""
    _, headers = await temp_users()
    r1, r2, r3 = temp_recipes

    d1 = date(2026, 12, 28)
    d2 = date(2026, 12, 29)
    d3 = date(2026, 12, 30)
    d_end = date(2027, 1, 3)

    # 1. Đồng bộ 2 ngày d1 (2 người) và d2 (6 người) với replace_range=True
    res_w1 = await api_client.put(
        "/api/v1/meal-plans/week",
        json={
            "from_date": d1.isoformat(),
            "to_date": d_end.isoformat(),
            "replace_range": True,
            "days": [
                {
                    "plan_date": d1.isoformat(),
                    "servings": 2,
                    "breakfast": [{"recipe_id": r1.recipe_id, "dish_role": "breakfast"}],
                    "lunch": [{"recipe_id": r2.recipe_id, "dish_role": "main"}],
                    "dinner": [],
                },
                {
                    "plan_date": d2.isoformat(),
                    "servings": 6,
                    "breakfast": [],
                    "lunch": [{"recipe_id": r3.recipe_id, "dish_role": "soup"}],
                    "dinner": [],
                },
            ],
        },
        headers=headers,
    )
    assert res_w1.status_code == 200
    days_w1 = res_w1.json()["data"]["days"]
    assert [d["plan_date"] for d in days_w1] == [d1.isoformat(), d2.isoformat()]
    assert [d["servings"] for d in days_w1] == [2, 6]

    # 2. replace_range=False chỉ cập nhật d3 -> d1 và d2 vẫn giữ nguyên
    res_w2 = await api_client.put(
        "/api/v1/meal-plans/week",
        json={
            "from_date": d1.isoformat(),
            "to_date": d_end.isoformat(),
            "replace_range": False,
            "days": [
                {
                    "plan_date": d3.isoformat(),
                    "servings": 4,
                    "dinner": [{"recipe_id": r2.recipe_id, "dish_role": "main"}],
                }
            ],
        },
        headers=headers,
    )
    assert res_w2.status_code == 200
    days_w2 = res_w2.json()["data"]["days"]
    assert [d["plan_date"] for d in days_w2] == [
        d1.isoformat(),
        d2.isoformat(),
        d3.isoformat(),
    ]

    # 3. replace_range=True chỉ còn d2 -> d1 và d3 bị xóa khỏi khoảng tuần
    res_w3 = await api_client.put(
        "/api/v1/meal-plans/week",
        json={
            "from_date": d1.isoformat(),
            "to_date": d_end.isoformat(),
            "replace_range": True,
            "days": [
                {
                    "plan_date": d2.isoformat(),
                    "servings": 3,
                    "lunch": [{"recipe_id": r1.recipe_id, "dish_role": "main"}],
                }
            ],
        },
        headers=headers,
    )
    assert res_w3.status_code == 200
    days_w3 = res_w3.json()["data"]["days"]
    assert len(days_w3) == 1
    assert days_w3[0]["plan_date"] == d2.isoformat()
    assert days_w3[0]["servings"] == 3


@pytest.mark.asyncio
async def test_api_meal_plans_validation_and_not_found(
    api_client, temp_users, temp_recipes
):
    """Kiểm tra lỗi 422 (khoảng ngày, servings, enum, max_length) và 404 (recipe_id không tồn tại)."""
    _, headers = await temp_users()
    r1, _, _ = temp_recipes

    # from_date > to_date -> 422
    res_inv_range = await api_client.get(
        "/api/v1/meal-plans",
        params={"from_date": "2026-12-31", "to_date": "2026-12-28"},
        headers=headers,
    )
    assert res_inv_range.status_code == 422

    # Khoảng ngày > 31 ngày -> 422
    res_too_long = await api_client.get(
        "/api/v1/meal-plans",
        params={"from_date": "2026-11-01", "to_date": "2026-12-15"},
        headers=headers,
    )
    assert res_too_long.status_code == 422

    # servings ngoài [1, 20] -> 422
    res_bad_servings = await api_client.put(
        "/api/v1/meal-plans/days/2026-12-30",
        json={"servings": 21},
        headers=headers,
    )
    assert res_bad_servings.status_code == 422

    # dish_role sai enum -> 422
    res_bad_role = await api_client.put(
        "/api/v1/meal-plans/days/2026-12-30",
        json={"lunch": [{"recipe_id": r1.recipe_id, "dish_role": "dessert"}]},
        headers=headers,
    )
    assert res_bad_role.status_code == 422

    # Quá 12 món trong 1 bữa -> 422
    res_too_many = await api_client.put(
        "/api/v1/meal-plans/days/2026-12-30",
        json={"lunch": [{"recipe_id": i + 1, "dish_role": "main"} for i in range(13)]},
        headers=headers,
    )
    assert res_too_many.status_code == 422

    # plan_date nằm ngoài [from_date, to_date] trong PUT /week -> 422
    res_out_of_range = await api_client.put(
        "/api/v1/meal-plans/week",
        json={
            "from_date": "2026-12-28",
            "to_date": "2027-01-03",
            "days": [{"plan_date": "2027-01-10", "servings": 2}],
        },
        headers=headers,
    )
    assert res_out_of_range.status_code == 422

    # recipe_id không tồn tại -> 404
    res_missing_recipe = await api_client.put(
        "/api/v1/meal-plans/days/2026-12-30",
        json={"lunch": [{"recipe_id": 999_999_999, "dish_role": "main"}]},
        headers=headers,
    )
    assert res_missing_recipe.status_code == 404


@pytest.mark.asyncio
async def test_chat_context_builder_injects_today_meal_plan(
    api_client, db_session, temp_users, temp_recipes
):
    """Chatbot context_builder tự động nạp thực đơn hôm nay (VN_TZ) ngay cả khi user chưa có eating_profile."""
    uid, headers = await temp_users()
    r1, r2, _ = temp_recipes
    today = meal_plan_service.today_vn()

    # Trước khi xếp thực đơn: prompt không chứa block thực đơn hôm nay
    prompt_before = await context_builder.build_system_prompt(user_id=uid, db=db_session)
    assert "Thực đơn hôm nay" not in prompt_before

    # Lưu thực đơn hôm nay với 3 người ăn
    res_put = await api_client.put(
        f"/api/v1/meal-plans/days/{today.isoformat()}",
        json={
            "servings": 3,
            "breakfast": [{"recipe_id": r1.recipe_id, "dish_role": "breakfast"}],
            "dinner": [{"recipe_id": r2.recipe_id, "dish_role": "main"}],
        },
        headers=headers,
    )
    assert res_put.status_code == 200

    prompt_after = await context_builder.build_system_prompt(user_id=uid, db=db_session)
    assert f"Thực đơn hôm nay ({today.isoformat()}, khẩu phần 3 người ăn)" in prompt_after
    assert f"- Bữa sáng: {r1.recipe_name}" in prompt_after
    assert f"- Bữa tối: {r2.recipe_name}" in prompt_after
    assert "Bữa trưa" not in prompt_after


@pytest.mark.asyncio
async def test_api_meal_plans_concurrent_day_upserts_are_serialized(
    db_session, temp_users, temp_recipes
):
    """Hai thao tác ghi đồng thời cùng user/ngày phải được tuần tự hóa bằng advisory lock, không lỗi 500 hay lệch servings."""
    uid, _ = await temp_users()
    r1, r2, r3 = temp_recipes
    target_day = date(2026, 12, 31)

    engine = create_async_engine(_get_test_database_uri(), poolclass=NullPool)
    session_factory = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )

    async def _run_upsert(payload: MealPlanDayUpsert):
        async with session_factory() as session:
            return await meal_plan_service.upsert_day_meal_plan(
                db=session,
                user_id=uid,
                plan_date=target_day,
                payload=payload,
            )

    payload_1 = MealPlanDayUpsert(
        servings=4,
        breakfast=[MealPlanSlotItemIn(recipe_id=r1.recipe_id, dish_role="breakfast")],
        lunch=[
            MealPlanSlotItemIn(recipe_id=r2.recipe_id, dish_role="main"),
            MealPlanSlotItemIn(recipe_id=r3.recipe_id, dish_role="soup"),
        ],
    )
    payload_2 = MealPlanDayUpsert(
        lunch=[MealPlanSlotItemIn(recipe_id=r2.recipe_id, dish_role="main")],
        dinner=[MealPlanSlotItemIn(recipe_id=r3.recipe_id, dish_role="main")],
    )

    try:
        res1, res2 = await asyncio.gather(_run_upsert(payload_1), _run_upsert(payload_2))
        assert res1.plan_date == target_day
        assert res2.plan_date == target_day

        rows = (
            await db_session.execute(
                select(MealPlanItem).where(
                    MealPlanItem.user_id == uid,
                    MealPlanItem.plan_date == target_day,
                )
            )
        ).scalars().all()
        assert len(rows) >= 2
        # Toàn bộ các món trong ngày phải có cùng 1 giá trị servings nhất quán
        assert len({row.servings for row in rows}) == 1
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_api_meal_plans_31_day_inclusive_boundary(api_client, temp_users):
    """Kiểm tra biên off-by-one: 31 ngày inclusive được phép, 32 ngày inclusive trả 422 ở cả GET và PUT /week."""
    _, headers = await temp_users()

    # 31 ngày inclusive (2026-01-01..2026-01-31) -> 200 OK
    res_get_31 = await api_client.get(
        "/api/v1/meal-plans",
        params={"from_date": "2026-01-01", "to_date": "2026-01-31"},
        headers=headers,
    )
    assert res_get_31.status_code == 200

    res_week_31 = await api_client.put(
        "/api/v1/meal-plans/week",
        json={"from_date": "2026-01-01", "to_date": "2026-01-31", "days": []},
        headers=headers,
    )
    assert res_week_31.status_code == 200

    # 32 ngày inclusive (2026-01-01..2026-02-01) -> 422
    res_get_32 = await api_client.get(
        "/api/v1/meal-plans",
        params={"from_date": "2026-01-01", "to_date": "2026-02-01"},
        headers=headers,
    )
    assert res_get_32.status_code == 422

    res_week_32 = await api_client.put(
        "/api/v1/meal-plans/week",
        json={"from_date": "2026-01-01", "to_date": "2026-02-01", "days": []},
        headers=headers,
    )
    assert res_week_32.status_code == 422


@pytest.mark.asyncio
async def test_api_meal_plans_empty_day_servings_behavior(
    api_client, temp_users, temp_recipes
):
    """Chỉ gửi servings cho ngày trống phải trả 422; khi xóa hết món trong ngày trả servings=1."""
    _, headers = await temp_users()
    r1, _, _ = temp_recipes
    day_str = "2026-12-27"

    # Ngày trống + chỉ gửi servings -> 422
    res_empty_servings = await api_client.put(
        f"/api/v1/meal-plans/days/{day_str}",
        json={"servings": 6},
        headers=headers,
    )
    assert res_empty_servings.status_code == 422

    # Thêm 1 món với servings=6 -> 200
    res_add = await api_client.put(
        f"/api/v1/meal-plans/days/{day_str}",
        json={
            "servings": 6,
            "lunch": [{"recipe_id": r1.recipe_id, "dish_role": "main"}],
        },
        headers=headers,
    )
    assert res_add.status_code == 200
    assert res_add.json()["data"]["servings"] == 6

    # Xóa sạch món trong ngày -> 200 và servings quay về 1
    res_clear = await api_client.put(
        f"/api/v1/meal-plans/days/{day_str}",
        json={"servings": 6, "lunch": []},
        headers=headers,
    )
    assert res_clear.status_code == 200
    cleared = res_clear.json()["data"]
    assert cleared["breakfast"] == []
    assert cleared["lunch"] == []
    assert cleared["dinner"] == []
    assert cleared["servings"] == 1


@pytest.mark.asyncio
async def test_meal_plan_service_caches_recipe_nutrition_per_request(
    api_client, monkeypatch, temp_users, temp_recipes
):
    """Cùng 1 recipe xuất hiện nhiều ngày trong khoảng truy vấn chỉ tính dinh dưỡng đúng 1 lần."""
    _, headers = await temp_users()
    r1, r2, _ = temp_recipes

    res_week = await api_client.put(
        "/api/v1/meal-plans/week",
        json={
            "from_date": "2026-12-21",
            "to_date": "2026-12-23",
            "replace_range": True,
            "days": [
                {
                    "plan_date": "2026-12-21",
                    "servings": 2,
                    "breakfast": [{"recipe_id": r1.recipe_id, "dish_role": "breakfast"}],
                    "lunch": [{"recipe_id": r2.recipe_id, "dish_role": "main"}],
                },
                {
                    "plan_date": "2026-12-22",
                    "servings": 2,
                    "breakfast": [{"recipe_id": r1.recipe_id, "dish_role": "breakfast"}],
                },
                {
                    "plan_date": "2026-12-23",
                    "servings": 2,
                    "dinner": [{"recipe_id": r1.recipe_id, "dish_role": "main"}],
                },
            ],
        },
        headers=headers,
    )
    assert res_week.status_code == 200

    call_counts: dict[int, int] = {}
    orig_calc = meal_plan_service._calculate_recipe_nutrition

    def _counting_calc(recipe, person_count=1):
        call_counts[recipe.recipe_id] = call_counts.get(recipe.recipe_id, 0) + 1
        return orig_calc(recipe, person_count=person_count)

    monkeypatch.setattr(meal_plan_service, "_calculate_recipe_nutrition", _counting_calc)

    res_get = await api_client.get(
        "/api/v1/meal-plans",
        params={"from_date": "2026-12-21", "to_date": "2026-12-23"},
        headers=headers,
    )
    assert res_get.status_code == 200
    assert len(res_get.json()["data"]["days"]) == 3
    assert call_counts == {r1.recipe_id: 1, r2.recipe_id: 1}
