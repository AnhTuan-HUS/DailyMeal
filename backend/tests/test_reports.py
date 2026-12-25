from datetime import datetime, timedelta
from types import SimpleNamespace
import uuid
import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.security import create_access_token
from app.models import (
    Ingredient,
    MealHistory,
    MealHistoryRecipe,
    Recipe,
    RecipeIngredient,
    User,
)
from app.services.report_service import _classify_protein_group


def _fake_recipe_for_protein(items: list[tuple[str, str, float]]) -> SimpleNamespace:
    """Tạo đối tượng Recipe giả lập với (ingredient_name, food_group, grams)."""
    return SimpleNamespace(
        recipe_ingredients=[
            SimpleNamespace(
                quantity=grams,
                unit="g",
                ingredient=SimpleNamespace(
                    ingredient_name=name,
                    food_group=group,
                    unit_conversions=[],
                ),
            )
            for name, group, grams in items
        ]
    )


def test_classify_protein_group_rules():
    """Phân loại đúng nhóm đạm chính theo nguyên liệu đạm có khối lượng lớn nhất."""
    assert _classify_protein_group(
        _fake_recipe_for_protein([("Thịt lợn ba chỉ", "Thịt và sản phẩm chế biến", 200)])
    ) == "Thịt lợn"
    assert _classify_protein_group(
        _fake_recipe_for_protein([("Thịt bò thăn", "Thịt", 150), ("Cá thu", "Thủy sản", 100)])
    ) == "Thịt bò"
    assert _classify_protein_group(
        _fake_recipe_for_protein([("Ức gà", "Thịt gia cầm", 180)])
    ) == "Gia cầm"
    assert _classify_protein_group(
        _fake_recipe_for_protein([("Tôm sú", "Thủy sản", 120)])
    ) == "Thủy hải sản"
    assert _classify_protein_group(
        _fake_recipe_for_protein([("Rau muống", "Rau củ", 300)])
    ) == "Rau củ / Khác"


@pytest_asyncio.fixture
async def report_env(db_session):
    """Tạo user, nguyên liệu, công thức và lịch sử bữa ăn tạm, dọn sạch sau test."""
    user = User(
        email=f"test_rep_{uuid.uuid4().hex[:8]}@dailymeal.vn",
        password_hash="hashed_pw",
        user_name="Report Tester",
        role_id=3,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    uid = user.user_id
    token = create_access_token({"sub": str(uid), "email": user.email})
    headers = {"Authorization": f"Bearer {token}"}

    created_history_ids: list[int] = []
    created_recipe_ids: list[int] = []
    created_ing_ids: list[int] = []

    try:
        yield {
            "user_id": uid,
            "headers": headers,
            "histories": created_history_ids,
            "recipes": created_recipe_ids,
            "ingredients": created_ing_ids,
        }
    finally:
        await db_session.rollback()
        if created_history_ids:
            await db_session.execute(
                delete(MealHistoryRecipe).where(
                    MealHistoryRecipe.history_id.in_(created_history_ids)
                )
            )
            await db_session.execute(
                delete(MealHistory).where(
                    MealHistory.history_id.in_(created_history_ids)
                )
            )
        if created_recipe_ids:
            await db_session.execute(
                delete(Recipe).where(Recipe.recipe_id.in_(created_recipe_ids))
            )
        if created_ing_ids:
            await db_session.execute(
                delete(Ingredient).where(Ingredient.ingredient_id.in_(created_ing_ids))
            )
        await db_session.execute(delete(User).where(User.user_id == uid))
        await db_session.commit()


@pytest.mark.asyncio
async def test_api_nutrition_report_auth_and_query_validation(api_client, report_env):
    """Yêu cầu đăng nhập và kiểm tra biên của days (1..90) & person_count (1..20)."""
    assert (await api_client.get("/api/v1/reports/nutrition")).status_code in (401, 403)

    headers = report_env["headers"]
    assert (
        await api_client.get(
            "/api/v1/reports/nutrition", params={"days": 0}, headers=headers
        )
    ).status_code == 422
    assert (
        await api_client.get(
            "/api/v1/reports/nutrition", params={"days": 91}, headers=headers
        )
    ).status_code == 422
    assert (
        await api_client.get(
            "/api/v1/reports/nutrition", params={"person_count": 0}, headers=headers
        )
    ).status_code == 422
    assert (
        await api_client.get(
            "/api/v1/reports/nutrition", params={"person_count": 21}, headers=headers
        )
    ).status_code == 422


@pytest.mark.asyncio
async def test_api_nutrition_report_empty_history(api_client, report_env):
    """User chưa có lịch sử bữa ăn -> các chỉ số bằng 0 và danh sách rỗng."""
    res = await api_client.get("/api/v1/reports/nutrition", headers=report_env["headers"])
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["days"] == 7
    assert data["person_count"] == 1
    assert data["total_meals"] == 0
    assert data["total_recipes"] == 0
    assert data["total_estimated_cost"] == 0
    assert data["average_daily_cost"] == 0
    assert data["daily_breakdown"] == []
    assert data["protein_distribution"] == []


@pytest.mark.asyncio
async def test_api_nutrition_report_aggregation_days_and_person_count(
    api_client, db_session, report_env
):
    """Tổng hợp chi phí, phân bổ nhóm đạm, lọc khoảng ngày và nhân tỷ lệ theo person_count."""
    pork = Ingredient(
        code=f"RP_PORK_{uuid.uuid4().hex[:6].upper()}",
        ingredient_name="Thịt lợn nạc test",
        food_group="Thịt",
        market_stall="Quầy thịt",
        waste_rate_percent=0.0,
        price_per_100g=20000.0,
    )
    fish = Ingredient(
        code=f"RP_FISH_{uuid.uuid4().hex[:6].upper()}",
        ingredient_name="Cá hồi test",
        food_group="Thủy sản",
        market_stall="Quầy hải sản",
        waste_rate_percent=0.0,
        price_per_100g=40000.0,
    )
    db_session.add_all([pork, fish])
    await db_session.flush()
    report_env["ingredients"].extend([pork.ingredient_id, fish.ingredient_id])

    r_pork = Recipe(
        recipe_name=f"Thịt luộc {uuid.uuid4().hex[:6]}",
        instructions="Luộc chín",
        cooking_time=20,
        servings=1,
        dish_type_id=1,
        cooking_method_id=3,
    )
    r_fish = Recipe(
        recipe_name=f"Cá áp chảo {uuid.uuid4().hex[:6]}",
        instructions="Áp chảo",
        cooking_time=15,
        servings=1,
        dish_type_id=1,
        cooking_method_id=5,
    )
    db_session.add_all([r_pork, r_fish])
    await db_session.flush()
    report_env["recipes"].extend([r_pork.recipe_id, r_fish.recipe_id])

    db_session.add_all(
        [
            RecipeIngredient(
                recipe_id=r_pork.recipe_id,
                ingredient_id=pork.ingredient_id,
                quantity=100,
                unit="g",
            ),
            RecipeIngredient(
                recipe_id=r_fish.recipe_id,
                ingredient_id=fish.ingredient_id,
                quantity=100,
                unit="g",
            ),
        ]
    )

    now = datetime.utcnow()
    h_today = MealHistory(
        meal_name="Bữa trưa hôm nay",
        cooked_at=now - timedelta(hours=2),
        user_id=report_env["user_id"],
    )
    h_yesterday = MealHistory(
        meal_name="Bữa tối hôm qua",
        cooked_at=now - timedelta(days=1, hours=2),
        user_id=report_env["user_id"],
    )
    h_old = MealHistory(
        meal_name="Bữa cũ 15 ngày trước",
        cooked_at=now - timedelta(days=15),
        user_id=report_env["user_id"],
    )
    db_session.add_all([h_today, h_yesterday, h_old])
    await db_session.flush()
    report_env["histories"].extend(
        [h_today.history_id, h_yesterday.history_id, h_old.history_id]
    )

    db_session.add_all(
        [
            MealHistoryRecipe(history_id=h_today.history_id, recipe_id=r_pork.recipe_id),
            MealHistoryRecipe(
                history_id=h_yesterday.history_id, recipe_id=r_fish.recipe_id
            ),
            MealHistoryRecipe(history_id=h_old.history_id, recipe_id=r_pork.recipe_id),
        ]
    )
    await db_session.commit()

    # 1. Khoảng 7 ngày, 1 người: chỉ tính 2 bữa gần nhất (20k + 40k = 60k, TB 30k/ngày)
    res_7d = await api_client.get(
        "/api/v1/reports/nutrition",
        params={"days": 7, "person_count": 1},
        headers=report_env["headers"],
    )
    assert res_7d.status_code == 200
    d7 = res_7d.json()["data"]
    assert d7["total_meals"] == 2
    assert d7["total_recipes"] == 2
    assert len(d7["daily_breakdown"]) == 2
    assert d7["total_estimated_cost"] == pytest.approx(60000.0)
    assert d7["average_daily_cost"] == pytest.approx(30000.0)

    groups = {item["protein_group"]: item for item in d7["protein_distribution"]}
    assert set(groups.keys()) == {"Thịt lợn", "Thủy hải sản"}
    assert groups["Thịt lợn"]["percentage"] == pytest.approx(50.0)
    assert groups["Thủy hải sản"]["percentage"] == pytest.approx(50.0)

    # 2. person_count=2 -> chi phí nhân đôi (120k)
    res_2p = await api_client.get(
        "/api/v1/reports/nutrition",
        params={"days": 7, "person_count": 2},
        headers=report_env["headers"],
    )
    assert res_2p.status_code == 200
    assert res_2p.json()["data"]["total_estimated_cost"] == pytest.approx(120000.0)

    # 3. Khoảng 30 ngày -> bao gồm cả bữa 15 ngày trước (3 bữa, tổng 80k)
    res_30d = await api_client.get(
        "/api/v1/reports/nutrition",
        params={"days": 30, "person_count": 1},
        headers=report_env["headers"],
    )
    assert res_30d.status_code == 200
    assert res_30d.json()["data"]["total_meals"] == 3
    assert res_30d.json()["data"]["total_estimated_cost"] == pytest.approx(80000.0)
