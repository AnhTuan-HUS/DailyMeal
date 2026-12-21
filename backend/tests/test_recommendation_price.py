from types import SimpleNamespace

from app.services.recommendation_service import (
    _estimate_recipe_price,
    _select_bucket_candidates,
)


def _make_ing(code: str, food_group: str, price_per_100g: float, unit_conversions=None):
    return SimpleNamespace(
        code=code,
        food_group=food_group,
        price_per_100g=price_per_100g,
        unit_conversions=unit_conversions or [],
    )


def _make_ri(quantity: float, unit: str, ingredient):
    return SimpleNamespace(quantity=quantity, unit=unit, ingredient=ingredient)


def _make_recipe(recipe_ingredients, servings: int = 1):
    return SimpleNamespace(servings=servings, recipe_ingredients=recipe_ingredients)


def test_estimate_recipe_price_counts_only_main_ingredients():
    pork = _make_ing("7017", "Thịt và sản phẩm chế biến", 18000.0)
    cabbage = _make_ing("4015", "Rau, quả, củ dùng làm rau", 3000.0)
    fish_sauce = _make_ing("13015", "Gia vị, nước chấm", 7133.0)
    oil = _make_ing("6002", "Dầu, mỡ, bơ", 6175.0)
    sugar = _make_ing("12014", "Đồ ngọt (đường, bánh, mứt, kẹo)", 3180.0)
    water = _make_ing(
        "14008",
        "Nước giải khát, bia, rượu",
        1017.0,
        unit_conversions=[SimpleNamespace(unit="ml", grams_per_unit=1.0)],
    )

    recipe = _make_recipe(
        [
            _make_ri(150.0, "g", pork),        # 27,000đ
            _make_ri(200.0, "g", cabbage),     #  6,000đ
            _make_ri(10.0, "g", fish_sauce),   # ignored
            _make_ri(15.0, "g", oil),          # ignored
            _make_ri(10.0, "g", sugar),        # ignored
            _make_ri(55000.0, "ml", water),    # ignored (14008)
        ],
        servings=1,
    )

    assert _estimate_recipe_price(recipe, person_count=1) == 33000.0


def test_estimate_recipe_price_scales_linearly_with_person_count():
    pork = _make_ing("7017", "Thịt và sản phẩm chế biến", 18000.0)
    cabbage = _make_ing("4015", "Rau, quả, củ dùng làm rau", 3000.0)
    recipe = _make_recipe(
        [_make_ri(100.0, "g", pork), _make_ri(100.0, "g", cabbage)],
        servings=1,
    )

    cost_1p = _estimate_recipe_price(recipe, person_count=1)
    cost_4p = _estimate_recipe_price(recipe, person_count=4)

    assert cost_1p == 21000.0
    assert cost_4p == 84000.0


def test_estimate_recipe_price_sauce_only_falls_back_to_all_cost():
    fish_sauce = _make_ing("13015", "Gia vị, nước chấm", 7000.0)
    sugar = _make_ing("12014", "Đồ ngọt (đường, bánh, mứt, kẹo)", 3000.0)
    recipe = _make_recipe(
        [_make_ri(50.0, "g", fish_sauce), _make_ri(20.0, "g", sugar)],
        servings=1,
    )

    # 3500 + 600 = 4100
    assert _estimate_recipe_price(recipe, person_count=1) == 4100.0


def test_estimate_recipe_price_unpriced_falls_back_to_legacy_heuristic():
    pork = _make_ing("7017", "Thịt và sản phẩm chế biến", 0.0)
    cabbage = _make_ing("4015", "Rau, quả, củ dùng làm rau", 0.0)
    recipe = _make_recipe(
        [_make_ri(100.0, "g", pork), _make_ri(100.0, "g", cabbage)],
        servings=1,
    )

    # max(25000, 2 * 15000) * (4 / 4) = 30000
    assert _estimate_recipe_price(recipe, person_count=4) == 30000.0


def _make_bucket_item(idx: int, price: float, kcal: float = 400.0, total_ing: int = 4):
    return {
        "recipe": SimpleNamespace(recipe_id=idx),
        "nutrition": {"kcal": kcal},
        "missing": total_ing,
        "available": 0,
        "total_ing": total_ing,
        "price": price,
        "time": 20,
    }


def test_select_bucket_candidates_filters_budget_before_sampling():
    expensive = [_make_bucket_item(i, 120000.0) for i in range(1, 51)]
    affordable = [_make_bucket_item(100 + i, 30000.0 + i * 2000.0) for i in range(8)]
    chosen = _select_bucket_candidates(
        expensive + affordable,
        limit=5,
        has_available=False,
        budget=100000.0,
        role="MAIN",
        effective_persons=4,
    )
    assert len(chosen) == 5
    assert all(item["price"] <= 65000.0 for item in chosen)


def test_select_bucket_candidates_returns_empty_when_all_exceed_budget():
    expensive = [_make_bucket_item(i, 150000.0) for i in range(10)]
    chosen = _select_bucket_candidates(
        expensive,
        limit=5,
        has_available=False,
        budget=100000.0,
        role="MAIN",
        effective_persons=4,
    )
    assert chosen == []


def test_select_bucket_candidates_outlier_guard_prefers_sane_prices():
    normal = [_make_bucket_item(i, 40000.0 + i * 1000.0) for i in range(10)]
    glitches = [
        _make_bucket_item(901, 10.0),
        _make_bucket_item(902, 5000000.0),
    ]
    chosen = _select_bucket_candidates(
        normal + glitches,
        limit=6,
        has_available=False,
        budget=None,
        role="MAIN",
        effective_persons=1,
    )
    assert len(chosen) == 6
    chosen_ids = {item["recipe"].recipe_id for item in chosen}
    assert 901 not in chosen_ids
    assert 902 not in chosen_ids
