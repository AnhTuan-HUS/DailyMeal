from decimal import Decimal
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import uuid

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from app.core.database import get_db
from app.core.security import create_access_token
from app.main import app
from app.models import (
    AvailableIngredient,
    CookingMethod,
    DishType,
    EatingProfile,
    Ingredient,
    IngredientNutrient,
    IngredientUnitConversion,
    MealHistory,
    MealHistoryRecipe,
    Nutrient,
    ProfileIngredientRestriction,
    Recipe,
    RecipeIngredient,
    Role,
    ShoppingList,
    ShoppingListItem,
    User,
)
from app.services import recipe_cache_service, recommendation_service
from app.services.redis_service import redis_service

AUTH_HEADERS = {"Authorization": "Bearer fake-token"}


# ==============================================================
# SHARED HELPERS FOR LAYER 1 (HTTP API TESTS WITH MOCKS)
# ==============================================================
def _make_ing(
    ingredient_id: int,
    code: str,
    name: str,
    food_group: str,
    price_per_100g: float,
    kcal_per_100g: float,
    protein_per_100g: float = 0.0,
    waste_rate_percent: float = 0.0,
    unit_conversions=None,
):
    return SimpleNamespace(
        ingredient_id=ingredient_id,
        code=code,
        ingredient_name=name,
        food_group=food_group,
        price_per_100g=price_per_100g,
        waste_rate_percent=waste_rate_percent,
        unit_conversions=unit_conversions or [],
        nutrients=[
            SimpleNamespace(
                nutrient_id=1,
                nutrient_amount=kcal_per_100g,
                nutrient=SimpleNamespace(nutrient_name="energy_kcal"),
            ),
            SimpleNamespace(
                nutrient_id=2,
                nutrient_amount=protein_per_100g,
                nutrient=SimpleNamespace(nutrient_name="protein_g"),
            ),
        ],
    )


def _make_recipe(
    recipe_id: int,
    name: str,
    dish_type_id: int,
    dish_type_name: str,
    cooking_time: int,
    recipe_ingredients,
    cooking_method_id: int = 1,
    method_code: str = "KHO",
    method_name: str = "Kho",
    servings: int = 1,
):
    return SimpleNamespace(
        recipe_id=recipe_id,
        recipe_name=name,
        description=None,
        instructions="Nấu chín",
        cooking_time=cooking_time,
        servings=servings,
        image_url=None,
        source_url=None,
        dish_type_id=dish_type_id,
        cooking_method_id=cooking_method_id,
        dish_type=SimpleNamespace(
            dish_type_id=dish_type_id,
            dish_type_name=dish_type_name,
            description=None,
        ),
        cooking_method=SimpleNamespace(
            cooking_method_id=cooking_method_id,
            method_code=method_code,
            method_name=method_name,
            description=None,
        ),
        recipe_ingredients=recipe_ingredients,
        steps=[],
    )


def _build_sample_catalog():
    """Tạo bộ nguyên liệu + công thức mẫu phục vụ kiểm thử đủ filter, dị ứng và swap từng slot."""
    pork = _make_ing(
        1,
        "7017",
        "Thịt lợn",
        "Thịt và sản phẩm chế biến",
        price_per_100g=18000.0,
        kcal_per_100g=260.0,
        protein_per_100g=16.0,
        unit_conversions=[SimpleNamespace(unit="miếng", grams_per_unit=50.0)],
    )
    shrimp = _make_ing(
        2,
        "8010",
        "Tôm sú",
        "Thủy sản và sản phẩm chế biến",
        price_per_100g=32000.0,
        kcal_per_100g=95.0,
        protein_per_100g=20.0,
    )
    squash = _make_ing(
        3,
        "4010",
        "Bí xanh",
        "Rau, quả, củ dùng làm rau",
        price_per_100g=3000.0,
        kcal_per_100g=12.0,
        protein_per_100g=0.6,
        waste_rate_percent=10.0,
    )
    spinach = _make_ing(
        4,
        "4020",
        "Rau muống",
        "Rau, quả, củ dùng làm rau",
        price_per_100g=2500.0,
        kcal_per_100g=23.0,
        protein_per_100g=3.2,
    )
    sauce = _make_ing(
        5,
        "13015",
        "Nước mắm",
        "Gia vị, nước chấm",
        price_per_100g=7000.0,
        kcal_per_100g=50.0,
    )

    main_pork = _make_recipe(
        10,
        "Thịt kho",
        1,
        "Món mặn",
        cooking_time=25,
        cooking_method_id=1,
        method_code="KHO",
        method_name="Kho",
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=100.0, unit="g", ingredient=pork),
            SimpleNamespace(ingredient_id=5, quantity=10.0, unit="g", ingredient=sauce),
        ],
    )
    main_pork_2 = _make_recipe(
        11,
        "Thịt rang cháy cạnh",
        1,
        "Món mặn",
        cooking_time=15,
        cooking_method_id=2,
        method_code="RANG",
        method_name="Rang",
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=80.0, unit="g", ingredient=pork),
            SimpleNamespace(ingredient_id=5, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    main_shrimp = _make_recipe(
        12,
        "Tôm rim mặn",
        1,
        "Món mặn",
        cooking_time=15,
        cooking_method_id=1,
        method_code="RIM",
        method_name="Rim",
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=2, quantity=100.0, unit="g", ingredient=shrimp),
            SimpleNamespace(ingredient_id=5, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    soup_squash = _make_recipe(
        20,
        "Canh bí xanh",
        2,
        "Món canh",
        cooking_time=15,
        cooking_method_id=3,
        method_code="CANH",
        method_name="Nấu canh",
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=3, quantity=150.0, unit="g", ingredient=squash),
            SimpleNamespace(ingredient_id=5, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    soup_spinach = _make_recipe(
        21,
        "Canh rau muống",
        2,
        "Món canh",
        cooking_time=10,
        cooking_method_id=3,
        method_code="CANH",
        method_name="Nấu canh",
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=4, quantity=120.0, unit="g", ingredient=spinach),
            SimpleNamespace(ingredient_id=5, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    side_spinach = _make_recipe(
        30,
        "Rau muống xào",
        3,
        "Món xào",
        cooking_time=10,
        cooking_method_id=4,
        method_code="XAO",
        method_name="Xào",
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=4, quantity=120.0, unit="g", ingredient=spinach),
            SimpleNamespace(ingredient_id=5, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    side_squash = _make_recipe(
        31,
        "Bí xanh luộc",
        3,
        "Món luộc",
        cooking_time=8,
        cooking_method_id=5,
        method_code="LUOC",
        method_name="Luộc",
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=3, quantity=140.0, unit="g", ingredient=squash),
            SimpleNamespace(ingredient_id=5, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )

    recipes = [
        main_pork,
        main_pork_2,
        main_shrimp,
        soup_squash,
        soup_spinach,
        side_spinach,
        side_squash,
    ]
    return {
        "ingredients": {
            "pork": pork,
            "shrimp": shrimp,
            "squash": squash,
            "spinach": spinach,
            "sauce": sauce,
        },
        "recipes": recipes,
        "by_id": {r.recipe_id: r for r in recipes},
    }


def _make_profile(
    profile_id: int,
    *,
    birth_year=1995,
    sex="MALE",
    activity_level="MODERATE",
    is_child=False,
    is_elderly=False,
    spice_level=2,
    restrictions=None,
):
    return SimpleNamespace(
        profile_id=profile_id,
        birth_year=birth_year,
        sex=sex,
        activity_level=activity_level,
        is_child=is_child,
        is_elderly=is_elderly,
        spice_level=spice_level,
        restrictions=restrictions or [],
    )


@pytest.fixture
def fake_redis_cache(monkeypatch):
    """In-memory Redis store giả lập để test trọn luồng Cache-Aside của recipe_cache_service."""
    store: dict[str, str] = {}

    async def _get(key: str):
        return store.get(key)

    async def _set(key: str, value: str, expire_seconds=None):
        store[key] = value
        return True

    async def _delete(key: str):
        return store.pop(key, None) is not None

    monkeypatch.setattr(recipe_cache_service.redis_service, "get_value", _get)
    monkeypatch.setattr(recipe_cache_service.redis_service, "set_value", _set)
    monkeypatch.setattr(recipe_cache_service.redis_service, "delete_key", _delete)
    return store


@pytest_asyncio.fixture
async def mock_api_client():
    """AsyncClient gắn fake DB session để test HTTP API không phụ thuộc PostgreSQL thật."""
    fake_db = SimpleNamespace(
        commit=AsyncMock(),
        flush=AsyncMock(),
        rollback=AsyncMock(),
    )
    prev_override = app.dependency_overrides.get(get_db)

    async def _override_get_db():
        yield fake_db

    app.dependency_overrides[get_db] = _override_get_db
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        ) as client:
            yield client, fake_db
    finally:
        if prev_override is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev_override


def _fake_user(user_id: int = 1, role_id: int = 3):
    return SimpleNamespace(user_id=user_id, email="tester@dailymeal.vn", role_id=role_id)


# ==============================================================
# 1. HTTP API TESTS (MOCKED DB & IN-MEMORY REDIS)
# ==============================================================
@pytest.mark.asyncio
async def test_api_recommendations_require_auth(mock_api_client):
    client, _ = mock_api_client
    cases = [
        ("/api/v1/recommendations/dishes", {}),
        ("/api/v1/recommendations/dishes/select", {"recipe_id": 10}),
        ("/api/v1/recommendations/meal-sets", {}),
        (
            "/api/v1/recommendations/meal-sets/swap",
            {"slot": "MAIN", "main_dish_id": 10, "soup_dish_id": 20, "side_dish_id": 30},
        ),
        (
            "/api/v1/recommendations/meal-sets/details",
            {
                "combo_id": "combo_10_20_30",
                "main_dish_id": 10,
                "soup_dish_id": 20,
                "side_dish_id": 30,
            },
        ),
        ("/api/v1/recipes/cache/refresh", None),
    ]
    for url, body in cases:
        res = await client.post(url, json=body) if body is not None else await client.post(url)
        assert res.status_code in (401, 403), f"{url} returned {res.status_code}"


@pytest.mark.asyncio
async def test_api_validation_errors_return_422(mock_api_client):
    client, _ = mock_api_client
    with patch(
        "app.services.user_service.get_current_user",
        new=AsyncMock(return_value=_fake_user()),
    ):
        invalid_requests = [
            ("/api/v1/recommendations/dishes", {"limit": 0}),
            ("/api/v1/recommendations/dishes", {"limit": 21}),
            ("/api/v1/recommendations/dishes", {"max_cook_time": 2}),
            ("/api/v1/recommendations/dishes/select", {"recipe_id": 10, "servings": 0}),
            ("/api/v1/recommendations/meal-sets", {"budget": -1}),
            ("/api/v1/recommendations/meal-sets", {"meal_type": "INVALID"}),
            (
                "/api/v1/recommendations/meal-sets/swap",
                {
                    "slot": "DESSERT",
                    "main_dish_id": 10,
                    "soup_dish_id": 20,
                    "side_dish_id": 30,
                },
            ),
        ]
        for url, payload in invalid_requests:
            res = await client.post(url, json=payload, headers=AUTH_HEADERS)
            assert res.status_code == 422, f"{url} with {payload} returned {res.status_code}"


@pytest.mark.asyncio
async def test_api_recommend_dishes_filters_restrictions_and_fridge(
    mock_api_client, fake_redis_cache
):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    index_json = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(catalog["recipes"]),
        ensure_ascii=False,
    )
    fake_redis_cache[recipe_cache_service.RECIPE_REC_INDEX_KEY] = index_json

    profiles = [
        _make_profile(
            1,
            restrictions=[SimpleNamespace(ingredient_id=2, restriction_type="ALLERGY")],
        )
    ]
    # 2 miếng thịt lợn = 100g, 10g nước mắm -> đủ chính xác cho main_pork (10) và main_pork_2 (11)
    avail = {
        1: SimpleNamespace(ingredient_id=1, quantity=2.0, unit="miếng"),
        5: SimpleNamespace(ingredient_id=5, quantity=10.0, unit="g"),
    }

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_eating_profiles", new=AsyncMock(return_value=profiles)),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value=avail)),
        patch.object(recommendation_service.recommendation_repo, "get_recent_cooked_recipe_ids", new=AsyncMock(return_value=set())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_candidate_recipes",
            new=AsyncMock(side_effect=AssertionError("Must use Redis index on cache hit")),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: catalog["by_id"][i] for i in ids if i in catalog["by_id"]}),
        ),
    ):
        res = await client.post(
            "/api/v1/recommendations/dishes",
            json={
                "dish_type_id": 1,
                "max_cook_time": 20,
                "use_available_only": True,
                "exclude_recipe_ids": [10],
                "limit": 5,
            },
            headers=AUTH_HEADERS,
        )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    data = body["data"]
    assert [item["recipe"]["recipe_id"] for item in data] == [11]
    assert data[0]["available_ingredients_count"] == 2
    assert data[0]["missing_ingredients_count"] == 0


@pytest.mark.asyncio
async def test_api_recommend_dishes_stale_cache_invalidates_redis(
    mock_api_client, fake_redis_cache
):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    index_json = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(catalog["recipes"][:2]),
        ensure_ascii=False,
    )
    fake_redis_cache[recipe_cache_service.RECIPE_REC_INDEX_KEY] = index_json

    # DB chỉ còn món 11 (món 10 đã bị xóa ngoài luồng)
    only_11 = {11: catalog["by_id"][11]}

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_eating_profiles", new=AsyncMock(return_value=[])),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "get_recent_cooked_recipe_ids", new=AsyncMock(return_value=set())),
        patch.object(recommendation_service.recommendation_repo, "get_recipes_by_ids", new=AsyncMock(return_value=only_11)),
    ):
        res = await client.post(
            "/api/v1/recommendations/dishes",
            json={"limit": 2},
            headers=AUTH_HEADERS,
        )

    assert res.status_code == 200
    assert [item["recipe"]["recipe_id"] for item in res.json()["data"]] == [11]
    assert recipe_cache_service.RECIPE_REC_INDEX_KEY not in fake_redis_cache


@pytest.mark.asyncio
async def test_api_select_dish_success_and_not_found(mock_api_client):
    client, fake_db = mock_api_client
    catalog = _build_sample_catalog()
    mock_upsert = AsyncMock(return_value=(42, 2))
    mock_history = AsyncMock()

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user(user_id=7))),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: catalog["by_id"][i] for i in ids if i in catalog["by_id"]}),
        ),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "upsert_shopping_list_items", new=mock_upsert),
        patch.object(recommendation_service.recommendation_repo, "create_meal_history", new=mock_history),
    ):
        res_404 = await client.post(
            "/api/v1/recommendations/dishes/select",
            json={"recipe_id": 9999},
            headers=AUTH_HEADERS,
        )
        assert res_404.status_code == 404

        res_ok = await client.post(
            "/api/v1/recommendations/dishes/select",
            json={
                "recipe_id": 10,
                "servings": 2,
                "auto_add_missing_to_shopping_list": True,
            },
            headers=AUTH_HEADERS,
        )

    assert res_ok.status_code == 200
    data = res_ok.json()["data"]
    assert data["recipe_id"] == 10
    assert data["shopping_list_id"] == 42
    assert data["added_to_shopping_list_items_count"] == 2
    assert mock_upsert.await_args.kwargs["commit"] is False
    assert mock_history.await_args.kwargs["commit"] is False
    assert mock_history.await_args.kwargs["recipe_ids"] == [10]
    assert fake_db.commit.await_count == 1


@pytest.mark.asyncio
async def test_api_select_dish_skip_shopping_list_still_records_history(mock_api_client):
    client, fake_db = mock_api_client
    catalog = _build_sample_catalog()
    mock_upsert = AsyncMock()
    mock_history = AsyncMock()

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(return_value={10: catalog["by_id"][10]}),
        ),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "upsert_shopping_list_items", new=mock_upsert),
        patch.object(recommendation_service.recommendation_repo, "create_meal_history", new=mock_history),
    ):
        res = await client.post(
            "/api/v1/recommendations/dishes/select",
            json={
                "recipe_id": 10,
                "servings": 2,
                "auto_add_missing_to_shopping_list": False,
            },
            headers=AUTH_HEADERS,
        )

    assert res.status_code == 200
    assert res.json()["data"]["added_to_shopping_list_items_count"] == 0
    mock_upsert.assert_not_awaited()
    mock_history.assert_awaited_once()
    assert fake_db.commit.await_count == 1


@pytest.mark.asyncio
async def test_api_recommend_meal_sets_success_and_nutrition_fields(
    mock_api_client, fake_redis_cache
):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    fake_redis_cache[recipe_cache_service.RECIPE_REC_INDEX_KEY] = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(catalog["recipes"]),
        ensure_ascii=False,
    )

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_eating_profiles", new=AsyncMock(return_value=[_make_profile(1)])),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "get_recent_cooked_recipe_ids", new=AsyncMock(return_value=set())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: catalog["by_id"][i] for i in ids if i in catalog["by_id"]}),
        ),
    ):
        res = await client.post(
            "/api/v1/recommendations/meal-sets",
            json={"person_count": 4, "meal_type": "DINNER", "limit": 2},
            headers=AUTH_HEADERS,
        )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert len(body["data"]) == 2
    for combo in body["data"]:
        ids = {
            combo["main_dish"]["recipe_id"],
            combo["soup_dish"]["recipe_id"],
            combo["side_dish"]["recipe_id"],
        }
        assert len(ids) == 3
        for field in (
            "nutrition_summary",
            "nutrition_target",
            "nutrition_score",
            "nutrition_coverage",
            "is_estimated",
            "estimated_price",
            "total_cook_time_minutes",
        ):
            assert field in combo
        assert combo["nutrition_summary"] is not None
        assert combo["nutrition_target"] is not None
        assert combo["estimated_price"] > 0


@pytest.mark.asyncio
async def test_api_recommend_meal_sets_respects_budget_time_and_exclude_combos(
    mock_api_client, fake_redis_cache
):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    fake_redis_cache[recipe_cache_service.RECIPE_REC_INDEX_KEY] = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(catalog["recipes"]),
        ensure_ascii=False,
    )

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_eating_profiles", new=AsyncMock(return_value=[])),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "get_recent_cooked_recipe_ids", new=AsyncMock(return_value=set())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: catalog["by_id"][i] for i in ids if i in catalog["by_id"]}),
        ),
    ):
        # Ngân sách quá nhỏ -> data rỗng nhưng vẫn 200
        res_empty = await client.post(
            "/api/v1/recommendations/meal-sets",
            json={"person_count": 4, "budget": 1000, "limit": 2},
            headers=AUTH_HEADERS,
        )
        assert res_empty.status_code == 200
        assert res_empty.json()["data"] == []

        # Lọc đúng budget, max_cook_time và loại combo đầu tiên
        res_filtered = await client.post(
            "/api/v1/recommendations/meal-sets",
            json={
                "person_count": 4,
                "budget": 150000,
                "max_cook_time": 40,
                "exclude_combo_ids": ["combo_11_21_31"],
                "limit": 3,
            },
            headers=AUTH_HEADERS,
        )

    assert res_filtered.status_code == 200
    combos = res_filtered.json()["data"]
    assert len(combos) >= 1
    for c in combos:
        assert c["combo_id"] != "combo_11_21_31"
        assert c["estimated_price"] <= 150000
        assert c["total_cook_time_minutes"] <= 40


@pytest.mark.asyncio
async def test_api_recommend_meal_sets_meal_type_and_incomplete_profile(
    mock_api_client, fake_redis_cache
):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    fake_redis_cache[recipe_cache_service.RECIPE_REC_INDEX_KEY] = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(catalog["recipes"]),
        ensure_ascii=False,
    )
    incomplete_profile = _make_profile(1, birth_year=None, sex=None)

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_eating_profiles", new=AsyncMock(return_value=[incomplete_profile])),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "get_recent_cooked_recipe_ids", new=AsyncMock(return_value=set())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: catalog["by_id"][i] for i in ids if i in catalog["by_id"]}),
        ),
    ):
        res_bf = await client.post(
            "/api/v1/recommendations/meal-sets",
            json={"person_count": 2, "meal_type": "BREAKFAST", "limit": 1},
            headers=AUTH_HEADERS,
        )
        res_fd = await client.post(
            "/api/v1/recommendations/meal-sets",
            json={"person_count": 2, "meal_type": "FULL_DAY", "limit": 1},
            headers=AUTH_HEADERS,
        )

    assert res_bf.status_code == 200 and res_fd.status_code == 200
    bf_combo = res_bf.json()["data"][0]
    fd_combo = res_fd.json()["data"][0]
    assert bf_combo["is_estimated"] is True
    assert fd_combo["is_estimated"] is True
    assert bf_combo["nutrition_target"]["kcal"] < fd_combo["nutrition_target"]["kcal"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "slot,expected_replaced_key,kept_keys,exclude_ids",
    [
        ("MAIN", "main_dish", ("soup_dish", "side_dish"), [12]),
        ("SOUP", "soup_dish", ("main_dish", "side_dish"), []),
        ("SIDE", "side_dish", ("main_dish", "soup_dish"), []),
    ],
)
async def test_api_swap_meal_set_dish_for_each_slot(
    mock_api_client, fake_redis_cache, slot, expected_replaced_key, kept_keys, exclude_ids
):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    fake_redis_cache[recipe_cache_service.RECIPE_REC_INDEX_KEY] = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(catalog["recipes"]),
        ensure_ascii=False,
    )
    original_ids = {"main_dish": 10, "soup_dish": 20, "side_dish": 30}

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_eating_profiles", new=AsyncMock(return_value=[])),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "get_recent_cooked_recipe_ids", new=AsyncMock(return_value=set())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: catalog["by_id"][i] for i in ids if i in catalog["by_id"]}),
        ),
    ):
        res = await client.post(
            "/api/v1/recommendations/meal-sets/swap",
            json={
                "slot": slot,
                "main_dish_id": 10,
                "soup_dish_id": 20,
                "side_dish_id": 30,
                "person_count": 4,
                "exclude_recipe_ids": exclude_ids,
            },
            headers=AUTH_HEADERS,
        )

    assert res.status_code == 200
    combo = res.json()["data"]
    assert combo[expected_replaced_key]["recipe_id"] != original_ids[expected_replaced_key]
    assert combo[expected_replaced_key]["recipe_id"] not in exclude_ids
    for key in kept_keys:
        assert combo[key]["recipe_id"] == original_ids[key]


@pytest.mark.asyncio
async def test_api_swap_meal_set_dish_not_found_cases(mock_api_client, fake_redis_cache):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    fake_redis_cache[recipe_cache_service.RECIPE_REC_INDEX_KEY] = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(catalog["recipes"]),
        ensure_ascii=False,
    )

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_eating_profiles", new=AsyncMock(return_value=[])),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "get_recent_cooked_recipe_ids", new=AsyncMock(return_value=set())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: catalog["by_id"][i] for i in ids if i in catalog["by_id"]}),
        ),
    ):
        # Loại trừ toàn bộ ứng viên MAIN còn lại
        res_exhausted = await client.post(
            "/api/v1/recommendations/meal-sets/swap",
            json={
                "slot": "MAIN",
                "main_dish_id": 10,
                "soup_dish_id": 20,
                "side_dish_id": 30,
                "exclude_recipe_ids": [11, 12],
            },
            headers=AUTH_HEADERS,
        )
        assert res_exhausted.status_code == 404

        # Món giữ nguyên (soup_dish_id) không tồn tại
        res_missing_kept = await client.post(
            "/api/v1/recommendations/meal-sets/swap",
            json={
                "slot": "MAIN",
                "main_dish_id": 10,
                "soup_dish_id": 9999,
                "side_dish_id": 30,
            },
            headers=AUTH_HEADERS,
        )
        assert res_missing_kept.status_code == 404


@pytest.mark.asyncio
async def test_api_meal_set_details_select_merges_cross_unit_missing_and_records_history(
    mock_api_client,
):
    client, fake_db = mock_api_client
    catalog = _build_sample_catalog()
    pork = catalog["ingredients"]["pork"]
    sauce = catalog["ingredients"]["sauce"]
    # main dùng "miếng" (1 miếng = 50g), side dùng "g" (40g) cho cùng thịt lợn
    main_pieces = _make_recipe(
        50,
        "Thịt kho miếng",
        1,
        "Món mặn",
        cooking_time=20,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=2.0, unit="miếng", ingredient=pork),
            SimpleNamespace(ingredient_id=5, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    side_grams = _make_recipe(
        51,
        "Rau trộn thịt",
        3,
        "Món xào",
        cooking_time=10,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=40.0, unit="g", ingredient=pork),
        ],
    )
    custom_map = {50: main_pieces, 20: catalog["by_id"][20], 51: side_grams}
    mock_upsert = AsyncMock(return_value=(77, 3))
    mock_history = AsyncMock()

    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(recommendation_service.recommendation_repo, "get_recipes_by_ids", new=AsyncMock(return_value=custom_map)),
        patch.object(recommendation_service.recommendation_repo, "get_available_ingredient_map", new=AsyncMock(return_value={})),
        patch.object(recommendation_service.recommendation_repo, "upsert_shopping_list_items", new=mock_upsert),
        patch.object(recommendation_service.recommendation_repo, "create_meal_history", new=mock_history),
    ):
        res = await client.post(
            "/api/v1/recommendations/meal-sets/details",
            json={
                "combo_id": "combo_50_20_51",
                "main_dish_id": 50,
                "soup_dish_id": 20,
                "side_dish_id": 51,
                "person_count": 1,
                "auto_add_to_shopping_list": True,
            },
            headers=AUTH_HEADERS,
        )

    assert res.status_code == 200
    assert res.json()["data"]["combo_id"] == "combo_50_20_51"
    # Kiểm tra thịt lợn được quy đổi: 2 miếng * 50g + 40g = 140g
    items_added = {
        ing_id: (qty, unit)
        for ing_id, qty, unit in mock_upsert.await_args.kwargs["items"]
    }
    assert items_added[1] == (140.0, "g")
    assert mock_upsert.await_args.kwargs["commit"] is False
    assert mock_history.await_args.kwargs["commit"] is False
    assert mock_history.await_args.kwargs["recipe_ids"] == [50, 20, 51]
    assert fake_db.commit.await_count == 1


@pytest.mark.asyncio
async def test_api_meal_set_details_missing_recipe_returns_404(mock_api_client):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    with (
        patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user())),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(return_value={10: catalog["by_id"][10], 20: catalog["by_id"][20]}),
        ),
    ):
        res = await client.post(
            "/api/v1/recommendations/meal-sets/details",
            json={
                "combo_id": "combo_10_20_9999",
                "main_dish_id": 10,
                "soup_dish_id": 20,
                "side_dish_id": 9999,
            },
            headers=AUTH_HEADERS,
        )
    assert res.status_code == 404
    assert "9999" in res.json()["detail"]


@pytest.mark.asyncio
async def test_api_refresh_recipe_cache_rbac(mock_api_client, fake_redis_cache):
    client, _ = mock_api_client
    catalog = _build_sample_catalog()
    roles_by_id = {
        1: SimpleNamespace(role_id=1, role_name="ADMIN", is_active=True),
        2: SimpleNamespace(role_id=2, role_name="CONTENT_EDITOR", is_active=True),
        3: SimpleNamespace(role_id=3, role_name="GENERAL_USER", is_active=True),
    }

    with (
        patch(
            "app.repositories.user_repo.get_role_by_id",
            new=AsyncMock(side_effect=lambda _db, rid: roles_by_id.get(rid)),
        ),
        patch.object(
            recipe_cache_service.recommendation_repo,
            "get_candidate_recipes",
            new=AsyncMock(return_value=catalog["recipes"]),
        ),
    ):
        with patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user(role_id=3))):
            res_forbidden = await client.post("/api/v1/recipes/cache/refresh", headers=AUTH_HEADERS)
        assert res_forbidden.status_code == 403

        for role_id in (1, 2):
            with patch("app.services.user_service.get_current_user", new=AsyncMock(return_value=_fake_user(role_id=role_id))):
                res_ok = await client.post("/api/v1/recipes/cache/refresh", headers=AUTH_HEADERS)
            assert res_ok.status_code == 200
            data = res_ok.json()["data"]
            assert data["cache_key"] == recipe_cache_service.RECIPE_REC_INDEX_KEY
            assert data["cached_recipes_count"] == len(catalog["recipes"])

    assert recipe_cache_service.RECIPE_REC_INDEX_KEY in fake_redis_cache


# ==============================================================
# 2. END-TO-END INTEGRATION TESTS (POSTGRESQL + REDIS THẬT)
# ==============================================================
@pytest_asyncio.fixture
async def rec_e2e_env(db_session):
    """Tạo bộ dữ liệu recommendation cô lập trong PostgreSQL và dọn sạch DB + Redis sau test."""
    tag = uuid.uuid4().hex[:6].upper()
    created_roles: list[int] = []
    created_dish_types: list[int] = []
    created_methods: list[int] = []
    created_nutrients: list[int] = []
    created_users: list[int] = []
    created_ingredients: list[int] = []
    created_recipes: list[int] = []

    async def _get_or_create_role(name: str) -> Role:
        res = await db_session.execute(select(Role).where(Role.role_name == name))
        obj = res.scalar_one_or_none()
        if obj is None:
            obj = Role(role_name=name, description=f"Test role {name}", is_active=True)
            db_session.add(obj)
            await db_session.flush()
            created_roles.append(obj.role_id)
        return obj

    async def _get_or_create_dish_type(name: str) -> DishType:
        res = await db_session.execute(select(DishType).where(DishType.dish_type_name == name))
        obj = res.scalar_one_or_none()
        if obj is None:
            obj = DishType(dish_type_name=name)
            db_session.add(obj)
            await db_session.flush()
            created_dish_types.append(obj.dish_type_id)
        return obj

    async def _get_or_create_method(code: str, name: str) -> CookingMethod:
        res = await db_session.execute(select(CookingMethod).where(CookingMethod.method_code == code))
        obj = res.scalar_one_or_none()
        if obj is None:
            obj = CookingMethod(method_code=code, method_name=name)
            db_session.add(obj)
            await db_session.flush()
            created_methods.append(obj.cooking_method_id)
        return obj

    async def _get_or_create_nutrient(name: str, unit: str) -> Nutrient:
        res = await db_session.execute(select(Nutrient).where(Nutrient.nutrient_name == name))
        obj = res.scalar_one_or_none()
        if obj is None:
            obj = Nutrient(nutrient_name=name, unit=unit)
            db_session.add(obj)
            await db_session.flush()
            created_nutrients.append(obj.nutrient_id)
        return obj

    try:
        admin_role = await _get_or_create_role("ADMIN")
        user_role = await _get_or_create_role("GENERAL_USER")
        main_dt = await _get_or_create_dish_type(f"Món mặn test {tag}")
        soup_dt = await _get_or_create_dish_type(f"Món canh test {tag}")
        side_dt = await _get_or_create_dish_type(f"Món xào test {tag}")
        method_a = await _get_or_create_method(f"KHO_{tag}", f"Kho test {tag}")
        method_b = await _get_or_create_method(f"XAO_{tag}", f"Xào test {tag}")
        nut_kcal = await _get_or_create_nutrient("energy_kcal", "kcal")
        nut_protein = await _get_or_create_nutrient("protein_g", "g")

        admin_user = User(
            email=f"rec_admin_{tag}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name="Rec Admin",
            role_id=admin_role.role_id,
        )
        normal_user = User(
            email=f"rec_user_{tag}@dailymeal.vn",
            password_hash="hashed_pw",
            user_name="Rec User",
            role_id=user_role.role_id,
        )
        db_session.add_all([admin_user, normal_user])
        await db_session.flush()
        created_users.extend([admin_user.user_id, normal_user.user_id])

        def _make_db_ing(suffix, name, group, price, waste=0.0):
            return Ingredient(
                code=f"RT{tag}{suffix}",
                ingredient_name=name,
                food_group=group,
                market_stall="Quầy test",
                waste_rate_percent=Decimal(str(waste)),
                price_per_100g=Decimal(str(price)),
            )

        ing_pork = _make_db_ing("P", f"Thịt lợn test {tag}", "Thịt và sản phẩm chế biến", 18000)
        ing_shrimp = _make_db_ing("T", f"Tôm test {tag}", "Thủy sản và sản phẩm chế biến", 30000)
        ing_squash = _make_db_ing("B", f"Bí xanh test {tag}", "Rau, quả, củ dùng làm rau", 3000, waste=10.0)
        ing_spinach = _make_db_ing("R", f"Rau muống test {tag}", "Rau, quả, củ dùng làm rau", 2500)
        ing_sauce = _make_db_ing("M", f"Nước mắm test {tag}", "Gia vị, nước chấm", 7000)
        db_session.add_all([ing_pork, ing_shrimp, ing_squash, ing_spinach, ing_sauce])
        await db_session.flush()
        created_ingredients.extend(
            [ing.ingredient_id for ing in (ing_pork, ing_shrimp, ing_squash, ing_spinach, ing_sauce)]
        )

        db_session.add(
            IngredientUnitConversion(
                ingredient_id=ing_pork.ingredient_id,
                unit="miếng",
                grams_per_unit=Decimal("50.00"),
            )
        )
        for ing, kcal, prot in (
            (ing_pork, 260, 16),
            (ing_shrimp, 95, 20),
            (ing_squash, 12, 0.6),
            (ing_spinach, 23, 3.2),
            (ing_sauce, 50, 2),
        ):
            db_session.add(
                IngredientNutrient(
                    ingredient_id=ing.ingredient_id,
                    nutrient_id=nut_kcal.nutrient_id,
                    nutrient_amount=Decimal(str(kcal)),
                )
            )
            db_session.add(
                IngredientNutrient(
                    ingredient_id=ing.ingredient_id,
                    nutrient_id=nut_protein.nutrient_id,
                    nutrient_amount=Decimal(str(prot)),
                )
            )

        def _make_db_recipe(name, dt, method, cook_time, items):
            rec = Recipe(
                recipe_name=name,
                instructions="Nấu chín",
                cooking_time=cook_time,
                servings=1,
                dish_type_id=dt.dish_type_id,
                cooking_method_id=method.cooking_method_id,
            )
            db_session.add(rec)
            return rec, items

        spec = [
            _make_db_recipe(f"Thịt kho {tag}", main_dt, method_a, 20, [(ing_pork, 100, "g"), (ing_sauce, 10, "g")]),
            _make_db_recipe(f"Thịt rang {tag}", main_dt, method_b, 15, [(ing_pork, 90, "g"), (ing_sauce, 5, "g")]),
            _make_db_recipe(f"Tôm rim {tag}", main_dt, method_a, 15, [(ing_shrimp, 100, "g"), (ing_sauce, 5, "g")]),
            _make_db_recipe(f"Canh bí {tag}", soup_dt, method_a, 10, [(ing_squash, 150, "g"), (ing_sauce, 5, "g")]),
            _make_db_recipe(f"Rau muống xào {tag}", side_dt, method_b, 8, [(ing_spinach, 120, "g"), (ing_sauce, 5, "g")]),
        ]
        await db_session.flush()
        for rec, items in spec:
            created_recipes.append(rec.recipe_id)
            for ing, qty, unit in items:
                db_session.add(
                    RecipeIngredient(
                        recipe_id=rec.recipe_id,
                        ingredient_id=ing.ingredient_id,
                        quantity=Decimal(str(qty)),
                        unit=unit,
                    )
                )

        await db_session.commit()

        admin_token = create_access_token({"sub": str(admin_user.user_id), "email": admin_user.email})
        user_token = create_access_token({"sub": str(normal_user.user_id), "email": normal_user.email})

        yield {
            "admin_user": admin_user,
            "user": normal_user,
            "admin_headers": {"Authorization": f"Bearer {admin_token}"},
            "user_headers": {"Authorization": f"Bearer {user_token}"},
            "main_dt": main_dt,
            "soup_dt": soup_dt,
            "side_dt": side_dt,
            "ing_pork": ing_pork,
            "ing_shrimp": ing_shrimp,
            "ing_squash": ing_squash,
            "ing_spinach": ing_spinach,
            "ing_sauce": ing_sauce,
            "main_pork": spec[0][0],
            "main_pork_2": spec[1][0],
            "main_shrimp": spec[2][0],
            "soup_squash": spec[3][0],
            "side_spinach": spec[4][0],
        }
    finally:
        await db_session.rollback()
        if created_users:
            await db_session.execute(delete(User).where(User.user_id.in_(created_users)))
        if created_recipes:
            await db_session.execute(delete(Recipe).where(Recipe.recipe_id.in_(created_recipes)))
        if created_ingredients:
            await db_session.execute(delete(Ingredient).where(Ingredient.ingredient_id.in_(created_ingredients)))
        if created_dish_types:
            await db_session.execute(delete(DishType).where(DishType.dish_type_id.in_(created_dish_types)))
        if created_methods:
            await db_session.execute(delete(CookingMethod).where(CookingMethod.cooking_method_id.in_(created_methods)))
        if created_nutrients:
            await db_session.execute(delete(Nutrient).where(Nutrient.nutrient_id.in_(created_nutrients)))
        if created_roles:
            await db_session.execute(delete(Role).where(Role.role_id.in_(created_roles)))
        await db_session.commit()
        await recipe_cache_service.invalidate_recipe_index()


@pytest.mark.asyncio
async def test_e2e_cache_refresh_and_recommend_dishes_with_restrictions(
    api_client, db_session, rec_e2e_env
):
    env = rec_e2e_env

    # GENERAL_USER không được refresh cache
    res_403 = await api_client.post("/api/v1/recipes/cache/refresh", headers=env["user_headers"])
    assert res_403.status_code == 403

    # ADMIN refresh cache -> key phải tồn tại trong Redis thật
    res_refresh = await api_client.post("/api/v1/recipes/cache/refresh", headers=env["admin_headers"])
    assert res_refresh.status_code == 200
    assert res_refresh.json()["data"]["cached_recipes_count"] >= 5
    raw_cached = await redis_service.get_value(recipe_cache_service.RECIPE_REC_INDEX_KEY)
    assert raw_cached is not None

    # Tạo hồ sơ dị ứng tôm và thêm thịt lợn + nước mắm vào tủ lạnh
    profile = EatingProfile(
        profile_name="Hồ sơ test dị ứng",
        birth_year=1995,
        sex="MALE",
        activity_level="MODERATE",
        user_id=env["user"].user_id,
    )
    db_session.add(profile)
    await db_session.flush()
    db_session.add(
        ProfileIngredientRestriction(
            profile_id=profile.profile_id,
            ingredient_id=env["ing_shrimp"].ingredient_id,
            restriction_type="ALLERGY",
        )
    )
    db_session.add_all(
        [
            AvailableIngredient(
                user_id=env["user"].user_id,
                ingredient_id=env["ing_pork"].ingredient_id,
                quantity=Decimal("200"),
                unit="g",
            ),
            AvailableIngredient(
                user_id=env["user"].user_id,
                ingredient_id=env["ing_sauce"].ingredient_id,
                quantity=Decimal("20"),
                unit="g",
            ),
        ]
    )
    await db_session.commit()

    res = await api_client.post(
        "/api/v1/recommendations/dishes",
        json={
            "profile_ids": [profile.profile_id],
            "dish_type_id": env["main_dt"].dish_type_id,
            "use_available_only": True,
            "limit": 5,
        },
        headers=env["user_headers"],
    )
    assert res.status_code == 200
    returned_ids = {item["recipe"]["recipe_id"] for item in res.json()["data"]}
    assert env["main_pork"].recipe_id in returned_ids
    assert env["main_shrimp"].recipe_id not in returned_ids


@pytest.mark.asyncio
async def test_e2e_select_dish_creates_shopping_list_and_meal_history_then_avoids_repeat(
    api_client, db_session, rec_e2e_env
):
    env = rec_e2e_env
    await api_client.post("/api/v1/recipes/cache/refresh", headers=env["admin_headers"])

    # Có sẵn 1 miếng thịt lợn (= 50g), món main_pork cần 100g -> thiếu 50g
    db_session.add(
        AvailableIngredient(
            user_id=env["user"].user_id,
            ingredient_id=env["ing_pork"].ingredient_id,
            quantity=Decimal("1"),
            unit="miếng",
        )
    )
    await db_session.commit()

    res_sel = await api_client.post(
        "/api/v1/recommendations/dishes/select",
        json={"recipe_id": env["main_pork"].recipe_id, "servings": 1},
        headers=env["user_headers"],
    )
    assert res_sel.status_code == 200
    sl_id = res_sel.json()["data"]["shopping_list_id"]
    assert sl_id is not None

    sl_item_res = await db_session.execute(
        select(ShoppingListItem).where(
            ShoppingListItem.shopping_list_id == sl_id,
            ShoppingListItem.ingredient_id == env["ing_pork"].ingredient_id,
        )
    )
    sl_item = sl_item_res.scalar_one()
    assert float(sl_item.quantity) == 50.0
    assert sl_item.unit == "g"

    hist_res = await db_session.execute(
        select(MealHistoryRecipe.recipe_id)
        .join(MealHistory, MealHistory.history_id == MealHistoryRecipe.history_id)
        .where(MealHistory.user_id == env["user"].user_id)
    )
    assert env["main_pork"].recipe_id in set(hist_res.scalars().all())

    # Gợi ý lại đúng dish_type -> phải tránh món vừa chốt vì còn >= 2 ứng viên mới
    res_again = await api_client.post(
        "/api/v1/recommendations/dishes",
        json={"dish_type_id": env["main_dt"].dish_type_id, "limit": 2},
        headers=env["user_headers"],
    )
    assert res_again.status_code == 200
    again_ids = {item["recipe"]["recipe_id"] for item in res_again.json()["data"]}
    assert env["main_pork"].recipe_id not in again_ids


@pytest.mark.asyncio
async def test_e2e_meal_set_recommend_swap_and_confirm_flow(
    api_client, db_session, rec_e2e_env
):
    env = rec_e2e_env
    await api_client.post("/api/v1/recipes/cache/refresh", headers=env["admin_headers"])

    res_sets = await api_client.post(
        "/api/v1/recommendations/meal-sets",
        json={"person_count": 4, "budget": 500000, "limit": 1},
        headers=env["user_headers"],
    )
    assert res_sets.status_code == 200
    combos = res_sets.json()["data"]
    assert len(combos) == 1
    orig = combos[0]
    m_id = orig["main_dish"]["recipe_id"]
    s_id = orig["soup_dish"]["recipe_id"]
    sd_id = orig["side_dish"]["recipe_id"]

    # Đổi riêng món MAIN
    res_swap = await api_client.post(
        "/api/v1/recommendations/meal-sets/swap",
        json={
            "slot": "MAIN",
            "main_dish_id": m_id,
            "soup_dish_id": s_id,
            "side_dish_id": sd_id,
            "person_count": 4,
            "budget": 500000,
        },
        headers=env["user_headers"],
    )
    assert res_swap.status_code == 200
    swapped = res_swap.json()["data"]
    new_m_id = swapped["main_dish"]["recipe_id"]
    assert new_m_id != m_id
    assert swapped["soup_dish"]["recipe_id"] == s_id
    assert swapped["side_dish"]["recipe_id"] == sd_id

    # Chốt mâm sau khi swap
    res_confirm = await api_client.post(
        "/api/v1/recommendations/meal-sets/details",
        json={
            "combo_id": swapped["combo_id"],
            "main_dish_id": new_m_id,
            "soup_dish_id": s_id,
            "side_dish_id": sd_id,
            "person_count": 4,
            "auto_add_to_shopping_list": True,
        },
        headers=env["user_headers"],
    )
    assert res_confirm.status_code == 200

    hist_res = await db_session.execute(
        select(MealHistoryRecipe.recipe_id)
        .join(MealHistory, MealHistory.history_id == MealHistoryRecipe.history_id)
        .where(MealHistory.user_id == env["user"].user_id)
    )
    assert set(hist_res.scalars().all()) == {new_m_id, s_id, sd_id}

    res_sl = await api_client.get("/api/v1/shopping-lists", headers=env["user_headers"])
    assert res_sl.status_code == 200
    assert len(res_sl.json()["data"]) >= 1


@pytest.mark.asyncio
async def test_e2e_shopping_purchase_and_reselect_no_double_fridge_add(
    api_client, db_session, rec_e2e_env
):
    env = rec_e2e_env
    user_id = env["user"].user_id
    pork_id = env["ing_pork"].ingredient_id
    main_pork_id = env["main_pork"].recipe_id

    # Chốt lần 1 (tủ lạnh trống, cần 100g thịt lợn)
    res1 = await api_client.post(
        "/api/v1/recommendations/dishes/select",
        json={"recipe_id": main_pork_id, "servings": 1},
        headers=env["user_headers"],
    )
    assert res1.status_code == 200
    sl_id = res1.json()["data"]["shopping_list_id"]

    # Đánh dấu đã mua và tự động cộng vào tủ lạnh
    res_buy = await api_client.patch(
        f"/api/v1/shopping-lists/{sl_id}/items/{pork_id}/purchase",
        json={"is_purchased": True, "auto_add_to_fridge": True},
        headers=env["user_headers"],
    )
    assert res_buy.status_code == 200

    db_session.expire_all()
    fridge_item = (
        await db_session.execute(
            select(AvailableIngredient).where(
                AvailableIngredient.user_id == user_id,
                AvailableIngredient.ingredient_id == pork_id,
            )
        )
    ).scalar_one()
    assert float(fridge_item.quantity) == 100.0

    item_after_buy = (
        await db_session.execute(
            select(ShoppingListItem).where(
                ShoppingListItem.shopping_list_id == sl_id,
                ShoppingListItem.ingredient_id == pork_id,
            )
        )
    ).scalar_one()
    assert item_after_buy.is_added_to_fridge is True

    # Chốt lại với servings=2 (cần 200g, tủ lạnh có 100g -> thiếu 100g) vào cùng shopping_list_id
    res2 = await api_client.post(
        "/api/v1/recommendations/dishes/select",
        json={
            "recipe_id": main_pork_id,
            "servings": 2,
            "shopping_list_id": sl_id,
        },
        headers=env["user_headers"],
    )
    assert res2.status_code == 200

    db_session.expire_all()
    item_after_reselect = (
        await db_session.execute(
            select(ShoppingListItem).where(
                ShoppingListItem.shopping_list_id == sl_id,
                ShoppingListItem.ingredient_id == pork_id,
            )
        )
    ).scalar_one()
    assert float(item_after_reselect.quantity) == 100.0
    assert item_after_reselect.is_purchased is False
    assert item_after_reselect.is_added_to_fridge is False
