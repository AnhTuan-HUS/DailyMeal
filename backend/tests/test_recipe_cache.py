import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from fastapi import HTTPException

from app.repositories import recommendation_repo
from app.schemas.recommendation import (
    DishRecommendationFilter,
    DishSelectRequest,
    MealSetRecommendationFilter,
    MealSetSelectRequest,
    MealSetSwapRequest,
)
from app.services import recipe_cache_service, recommendation_service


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
            method_code="XAO",
            method_name="Xào",
            description=None,
        ),
        recipe_ingredients=recipe_ingredients,
        steps=[],
    )


def _sample_recipes():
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
    squash = _make_ing(
        2,
        "4010",
        "Bí xanh",
        "Rau, quả, củ dùng làm rau",
        price_per_100g=3000.0,
        kcal_per_100g=12.0,
        protein_per_100g=0.6,
        waste_rate_percent=10.0,
    )
    spinach = _make_ing(
        3,
        "4020",
        "Rau muống",
        "Rau, quả, củ dùng làm rau",
        price_per_100g=2500.0,
        kcal_per_100g=23.0,
        protein_per_100g=3.2,
    )
    sauce = _make_ing(
        4,
        "13015",
        "Nước mắm",
        "Gia vị, nước chấm",
        price_per_100g=7000.0,
        kcal_per_100g=50.0,
    )

    main = _make_recipe(
        10,
        "Thịt kho",
        1,
        "Món mặn",
        cooking_time=25,
        cooking_method_id=1,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=100.0, unit="g", ingredient=pork),
            SimpleNamespace(ingredient_id=4, quantity=10.0, unit="g", ingredient=sauce),
        ],
    )
    soup = _make_recipe(
        20,
        "Canh bí",
        2,
        "Món canh",
        cooking_time=15,
        cooking_method_id=2,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=2, quantity=150.0, unit="g", ingredient=squash),
            SimpleNamespace(ingredient_id=4, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    side = _make_recipe(
        30,
        "Rau muống xào",
        3,
        "Món xào",
        cooking_time=10,
        cooking_method_id=3,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=3, quantity=120.0, unit="g", ingredient=spinach),
            SimpleNamespace(ingredient_id=4, quantity=5.0, unit="g", ingredient=sauce),
        ],
    )
    return [main, soup, side]


def test_build_recipe_index_parity_with_direct_calculations():
    recipes = _sample_recipes()
    index = recipe_cache_service.build_recipe_index_from_recipes(recipes)

    assert index["version"] == 1
    assert len(index["recipes"]) == 3
    assert index["unit_conversions"]["1"]["miếng"] == 50.0

    for recipe, entry in zip(recipes, index["recipes"]):
        expected_price_4p = recommendation_service._estimate_recipe_price(recipe, 4)
        cached_price_4p = round(entry["price_1p"] * 4, 0)
        assert cached_price_4p == expected_price_4p

        expected_nut_4p = recommendation_service._calculate_recipe_nutrition(recipe, 4)
        for k in recommendation_service._NUTRIENT_KEYS:
            assert round(entry["nutrition_1p"][k] * 4, 2) == round(expected_nut_4p[k], 2)


@pytest.mark.asyncio
async def test_get_recipe_index_miss_populates_without_ttl_then_hits():
    recipes = _sample_recipes()
    store = {}

    async def fake_get(key):
        return store.get(key)

    async def fake_set(key, value, expire_seconds=None):
        assert expire_seconds is None
        store[key] = value
        return True

    with (
        patch.object(recipe_cache_service.redis_service, "get_value", side_effect=fake_get),
        patch.object(recipe_cache_service.redis_service, "set_value", side_effect=fake_set) as mock_set,
        patch.object(
            recipe_cache_service.recommendation_repo,
            "get_candidate_recipes",
            new=AsyncMock(return_value=recipes),
        ) as mock_repo,
    ):
        first = await recipe_cache_service.get_recipe_index(db=object())
        second = await recipe_cache_service.get_recipe_index(db=object())

    assert len(first["recipes"]) == 3
    assert second == first
    assert mock_repo.await_count == 1
    assert mock_set.await_count == 1
    assert recipe_cache_service.RECIPE_REC_INDEX_KEY in store


@pytest.mark.asyncio
async def test_get_recipe_index_falls_back_to_db_on_redis_error():
    recipes = _sample_recipes()
    with (
        patch.object(
            recipe_cache_service.redis_service,
            "get_value",
            new=AsyncMock(side_effect=RuntimeError("Redis down")),
        ),
        patch.object(
            recipe_cache_service.recommendation_repo,
            "get_candidate_recipes",
            new=AsyncMock(return_value=recipes),
        ) as mock_repo,
    ):
        data = await recipe_cache_service.get_recipe_index(db=object())

    assert len(data["recipes"]) == 3
    assert mock_repo.await_count == 1


@pytest.mark.asyncio
async def test_invalidate_recipe_index_deletes_key_and_swallows_errors():
    with patch.object(
        recipe_cache_service.redis_service,
        "delete_key",
        new=AsyncMock(return_value=True),
    ) as mock_del:
        assert await recipe_cache_service.invalidate_recipe_index() is True
        mock_del.assert_awaited_once_with(recipe_cache_service.RECIPE_REC_INDEX_KEY)

    with patch.object(
        recipe_cache_service.redis_service,
        "delete_key",
        new=AsyncMock(side_effect=RuntimeError("Redis down")),
    ):
        assert await recipe_cache_service.invalidate_recipe_index() is False


def test_compute_cached_ingredient_diff_matches_direct_diff():
    recipes = _sample_recipes()
    main = recipes[0]
    index = recipe_cache_service.build_recipe_index_from_recipes(recipes)
    main_entry = index["recipes"][0]
    unit_convs = index["unit_conversions"]

    # Empty fridge
    direct_a, direct_m, _ = recommendation_service._compute_ingredient_diff(main, {}, scale=2.0)
    cached_a, cached_m = recommendation_service._compute_cached_ingredient_diff(
        main_entry["ingredients_1p"], {}, 2, unit_convs
    )
    assert (cached_a, cached_m) == (direct_a, direct_m)

    # Same unit (missing sauce)
    avail_same = {1: SimpleNamespace(ingredient_id=1, quantity=250.0, unit="g")}
    direct_a, direct_m, _ = recommendation_service._compute_ingredient_diff(main, avail_same, scale=2.0)
    cached_a, cached_m = recommendation_service._compute_cached_ingredient_diff(
        main_entry["ingredients_1p"], avail_same, 2, unit_convs
    )
    assert (cached_a, cached_m) == (direct_a, direct_m) == (1, 1)

    # Cross unit conversion (4 miếng * 50g = 200g == 200g required for 2p)
    avail_cross = {
        1: SimpleNamespace(ingredient_id=1, quantity=4.0, unit="miếng"),
        4: SimpleNamespace(ingredient_id=4, quantity=10.0, unit="g"),  # < 20g required
    }
    direct_a, direct_m, _ = recommendation_service._compute_ingredient_diff(main, avail_cross, scale=2.0)
    cached_a, cached_m = recommendation_service._compute_cached_ingredient_diff(
        main_entry["ingredients_1p"], avail_cross, 2, unit_convs
    )
    assert (cached_a, cached_m) == (direct_a, direct_m) == (1, 1)


@pytest.mark.asyncio
async def test_recommend_meal_sets_uses_cache_and_fetches_only_winning_ids():
    recipes = _sample_recipes()
    recipes_by_id = {r.recipe_id: r for r in recipes}
    index = recipe_cache_service.build_recipe_index_from_recipes(recipes)
    cached_json = json.dumps(index, ensure_ascii=False)

    payload = MealSetRecommendationFilter(
        person_count=4,
        meal_type="DINNER",
        budget=150000.0,
        limit=1,
    )

    with (
        patch.object(
            recommendation_service.recommendation_repo,
            "get_eating_profiles",
            new=AsyncMock(return_value=[]),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_available_ingredient_map",
            new=AsyncMock(return_value={}),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recent_cooked_recipe_ids",
            new=AsyncMock(return_value=set()),
        ),
        patch.object(
            recipe_cache_service.redis_service,
            "get_value",
            new=AsyncMock(return_value=cached_json),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_candidate_recipes",
            new=AsyncMock(side_effect=AssertionError("Must not scan all recipes on cache hit")),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(return_value=recipes_by_id),
        ) as mock_by_ids,
    ):
        combos = await recommendation_service.recommend_meal_sets(
            db=object(), user_id=1, payload=payload
        )

    assert len(combos) == 1
    assert combos[0].combo_id == "combo_10_20_30"
    assert combos[0].estimated_price == (
        recommendation_service._estimate_recipe_price(recipes[0], 4)
        + recommendation_service._estimate_recipe_price(recipes[1], 4)
        + recommendation_service._estimate_recipe_price(recipes[2], 4)
    )
    mock_by_ids.assert_awaited_once()
    called_ids = set(mock_by_ids.await_args.args[1])
    assert called_ids == {10, 20, 30}


@pytest.mark.asyncio
async def test_recommend_dishes_uses_cache_and_matches_servings_scale():
    recipes = _sample_recipes()
    # Đặt servings=2 và qty=200g -> với scale=1.0 gốc, cần đúng 200g thịt lợn
    pork = recipes[0].recipe_ingredients[0].ingredient
    sauce = recipes[0].recipe_ingredients[1].ingredient
    main_2s = _make_recipe(
        10,
        "Thịt kho 2 suất",
        1,
        "Món mặn",
        cooking_time=25,
        servings=2,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=200.0, unit="g", ingredient=pork),
            SimpleNamespace(ingredient_id=4, quantity=10.0, unit="g", ingredient=sauce),
        ],
    )
    all_recipes = [main_2s, recipes[1], recipes[2]]
    index = recipe_cache_service.build_recipe_index_from_recipes(all_recipes)
    cached_json = json.dumps(index, ensure_ascii=False)

    # Tủ lạnh có đủ 200g thịt lợn + 10g nước mắm -> phải khớp use_available_only=True
    avail = {
        1: SimpleNamespace(ingredient_id=1, quantity=200.0, unit="g"),
        4: SimpleNamespace(ingredient_id=4, quantity=10.0, unit="g"),
    }
    payload = DishRecommendationFilter(use_available_only=True, limit=1)

    with (
        patch.object(
            recommendation_service.recommendation_repo,
            "get_eating_profiles",
            new=AsyncMock(return_value=[]),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_available_ingredient_map",
            new=AsyncMock(return_value=avail),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recent_cooked_recipe_ids",
            new=AsyncMock(return_value=set()),
        ),
        patch.object(
            recipe_cache_service.redis_service,
            "get_value",
            new=AsyncMock(return_value=cached_json),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_candidate_recipes",
            new=AsyncMock(side_effect=AssertionError("Must not scan all recipes on cache hit")),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(return_value={10: main_2s}),
        ) as mock_by_ids,
    ):
        results = await recommendation_service.recommend_dishes(
            db=object(), user_id=1, payload=payload
        )

    assert len(results) == 1
    assert results[0].recipe.recipe_id == 10
    assert results[0].available_ingredients_count == 2
    assert results[0].missing_ingredients_count == 0
    mock_by_ids.assert_awaited_once()
    assert set(mock_by_ids.await_args.args[1]) == {10}


@pytest.mark.asyncio
async def test_recommend_dishes_and_meal_sets_avoid_recent_history():
    recipes = _sample_recipes()
    pork = recipes[0].recipe_ingredients[0].ingredient
    sauce = recipes[0].recipe_ingredients[1].ingredient
    alt_main = _make_recipe(
        11,
        "Thịt rang cháy cạnh",
        1,
        "Món mặn",
        cooking_time=20,
        cooking_method_id=4,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=120.0, unit="g", ingredient=pork),
            SimpleNamespace(ingredient_id=4, quantity=8.0, unit="g", ingredient=sauce),
        ],
    )
    alt_soup = _make_recipe(
        21,
        "Canh bí 2",
        2,
        "Món canh",
        cooking_time=15,
        cooking_method_id=2,
        recipe_ingredients=recipes[1].recipe_ingredients,
    )
    alt_soup2 = _make_recipe(
        22,
        "Canh bí 3",
        2,
        "Món canh",
        cooking_time=15,
        cooking_method_id=2,
        recipe_ingredients=recipes[1].recipe_ingredients,
    )
    alt_main2 = _make_recipe(
        12,
        "Thịt rim",
        1,
        "Món mặn",
        cooking_time=20,
        cooking_method_id=5,
        recipe_ingredients=recipes[0].recipe_ingredients,
    )
    alt_main3 = _make_recipe(
        13,
        "Thịt luộc",
        1,
        "Món mặn",
        cooking_time=15,
        cooking_method_id=6,
        recipe_ingredients=recipes[0].recipe_ingredients,
    )
    all_recipes = [recipes[0], alt_main, alt_main2, alt_main3, recipes[1], alt_soup, alt_soup2, recipes[2]]
    by_id = {r.recipe_id: r for r in all_recipes}
    cached_json = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(all_recipes),
        ensure_ascii=False,
    )

    with (
        patch.object(
            recommendation_service.recommendation_repo,
            "get_eating_profiles",
            new=AsyncMock(return_value=[]),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_available_ingredient_map",
            new=AsyncMock(return_value={}),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recent_cooked_recipe_ids",
            new=AsyncMock(return_value={10}),
        ),
        patch.object(
            recipe_cache_service.redis_service,
            "get_value",
            new=AsyncMock(return_value=cached_json),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: by_id[i] for i in ids if i in by_id}),
        ),
    ):
        dishes = await recommendation_service.recommend_dishes(
            db=object(), user_id=1, payload=DishRecommendationFilter(dish_type_id=1, limit=2)
        )
        combos = await recommendation_service.recommend_meal_sets(
            db=object(),
            user_id=1,
            payload=MealSetRecommendationFilter(person_count=4, limit=2),
        )

    assert all(d.recipe.recipe_id != 10 for d in dishes)
    assert len(combos) >= 1
    assert all(c.main_dish.recipe_id != 10 for c in combos)


@pytest.mark.asyncio
async def test_swap_meal_set_dish_replaces_only_target_slot():
    recipes = _sample_recipes()
    pork = recipes[0].recipe_ingredients[0].ingredient
    sauce = recipes[0].recipe_ingredients[1].ingredient
    alt_main = _make_recipe(
        11,
        "Thịt rang",
        1,
        "Món mặn",
        cooking_time=20,
        cooking_method_id=4,
        recipe_ingredients=[
            SimpleNamespace(ingredient_id=1, quantity=120.0, unit="g", ingredient=pork),
            SimpleNamespace(ingredient_id=4, quantity=8.0, unit="g", ingredient=sauce),
        ],
    )
    all_recipes = [recipes[0], alt_main, recipes[1], recipes[2]]
    by_id = {r.recipe_id: r for r in all_recipes}
    cached_json = json.dumps(
        recipe_cache_service.build_recipe_index_from_recipes(all_recipes),
        ensure_ascii=False,
    )

    swap_req = MealSetSwapRequest(
        slot="MAIN",
        main_dish_id=10,
        soup_dish_id=20,
        side_dish_id=30,
        person_count=4,
    )
    with (
        patch.object(
            recommendation_service.recommendation_repo,
            "get_eating_profiles",
            new=AsyncMock(return_value=[]),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_available_ingredient_map",
            new=AsyncMock(return_value={}),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recent_cooked_recipe_ids",
            new=AsyncMock(return_value=set()),
        ),
        patch.object(
            recipe_cache_service.redis_service,
            "get_value",
            new=AsyncMock(return_value=cached_json),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: by_id[i] for i in ids if i in by_id}),
        ),
    ):
        swapped = await recommendation_service.swap_meal_set_dish(
            db=object(), user_id=1, payload=swap_req
        )
        assert swapped.main_dish.recipe_id == 11
        assert swapped.soup_dish.recipe_id == 20
        assert swapped.side_dish.recipe_id == 30

        # Loại trừ hết ứng viên MAIN còn lại -> phải ném 404
        swap_exhausted = MealSetSwapRequest(
            slot="MAIN",
            main_dish_id=10,
            soup_dish_id=20,
            side_dish_id=30,
            exclude_recipe_ids=[11],
        )
        with pytest.raises(HTTPException) as exc_info:
            await recommendation_service.swap_meal_set_dish(
                db=object(), user_id=1, payload=swap_exhausted
            )
        assert exc_info.value.status_code == 404


@pytest.mark.asyncio
async def test_select_dish_and_meal_set_record_meal_history():
    recipes = _sample_recipes()
    by_id = {r.recipe_id: r for r in recipes}

    fake_db = SimpleNamespace(commit=AsyncMock())
    mock_upsert = AsyncMock(return_value=(99, 2))
    mock_history = AsyncMock()

    with (
        patch.object(
            recommendation_service.recommendation_repo,
            "get_recipes_by_ids",
            new=AsyncMock(side_effect=lambda _db, ids: {i: by_id[i] for i in ids if i in by_id}),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "get_available_ingredient_map",
            new=AsyncMock(return_value={}),
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "upsert_shopping_list_items",
            new=mock_upsert,
        ),
        patch.object(
            recommendation_service.recommendation_repo,
            "create_meal_history",
            new=mock_history,
        ),
    ):
        resp = await recommendation_service.select_dish(
            db=fake_db,
            user_id=7,
            payload=DishSelectRequest(recipe_id=10, servings=2),
        )
        assert resp.shopping_list_id == 99
        assert mock_upsert.await_args.kwargs["commit"] is False
        assert mock_history.await_args.kwargs["commit"] is False
        assert mock_history.await_args.kwargs["recipe_ids"] == [10]
        assert fake_db.commit.await_count == 1

        fake_db.commit.reset_mock()
        mock_upsert.reset_mock()
        mock_history.reset_mock()

        await recommendation_service.get_or_select_meal_set_details(
            db=fake_db,
            user_id=7,
            payload=MealSetSelectRequest(
                combo_id="combo_10_20_30",
                main_dish_id=10,
                soup_dish_id=20,
                side_dish_id=30,
                person_count=4,
            ),
        )
        assert mock_upsert.await_args.kwargs["commit"] is False
        assert mock_history.await_args.kwargs["commit"] is False
        assert mock_history.await_args.kwargs["recipe_ids"] == [10, 20, 30]
        assert fake_db.commit.await_count == 1


@pytest.mark.asyncio
async def test_upsert_shopping_list_resets_is_added_to_fridge_without_double_count():
    existing_item = SimpleNamespace(
        ingredient_id=1,
        quantity=200.0,
        unit="g",
        is_purchased=True,
        is_added_to_fridge=True,
    )
    target_list = SimpleNamespace(shopping_list_id=5, user_id=1)

    res_list = SimpleNamespace(scalar_one_or_none=lambda: target_list)
    res_items = SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: [existing_item]))

    fake_db = SimpleNamespace(
        execute=AsyncMock(side_effect=[res_list, res_items]),
        add=lambda _obj: None,
        flush=AsyncMock(),
        commit=AsyncMock(),
    )

    list_id, count = await recommendation_repo.upsert_shopping_list_items(
        fake_db,
        user_id=1,
        shopping_list_id=5,
        items=[(1, 50.0, "kg")],
        commit=False,
    )

    assert list_id == 5
    assert count == 1
    assert existing_item.quantity == 50.0
    assert existing_item.unit == "kg"
    assert existing_item.is_purchased is False
    assert existing_item.is_added_to_fridge is False
    assert fake_db.flush.await_count == 1
    assert fake_db.commit.await_count == 0
