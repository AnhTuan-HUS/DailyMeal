from datetime import date
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.models import Ingredient
from app.schemas.ingredient import IngredientCreate, IngredientUpdate
from app.services import ingredient_service


@pytest.mark.asyncio
async def test_create_ingredient_persists_price_fields(monkeypatch):
    """create_ingredient phải truyền price_per_100g, price_source và price_updated_at xuống ORM."""
    captured = {}

    async def fake_create(db, ingredient_obj, nutrient_models):
        ingredient_obj.ingredient_id = 999
        ingredient_obj.nutrients = []
        captured["ingredient"] = ingredient_obj
        return ingredient_obj

    async def fake_get_by_id(db, ingredient_id):
        return captured["ingredient"]

    monkeypatch.setattr(ingredient_service.ingredient_repo, "exists_by_code", AsyncMock(return_value=False))
    monkeypatch.setattr(ingredient_service.ingredient_repo, "create_ingredient", fake_create)
    monkeypatch.setattr(ingredient_service.ingredient_repo, "get_by_id_with_nutrients", fake_get_by_id)
    monkeypatch.setattr(ingredient_service, "invalidate_recipe_index", AsyncMock())

    db = AsyncMock()
    payload = IngredientCreate(
        code="test_price_01",
        ingredient_name="Thịt bò test",
        food_group="Thịt và sản phẩm chế biến",
        market_stall="Quầy thịt cá",
        waste_rate_percent=5.0,
        price_per_100g=28500.0,
        price_source="cooponline.vn",
        price_updated_at=date(2026, 12, 25),
    )

    result = await ingredient_service.create_ingredient(db, payload)

    saved = captured["ingredient"]
    assert float(saved.price_per_100g) == 28500.0
    assert saved.price_source == "cooponline.vn"
    assert saved.price_updated_at == date(2026, 12, 25)
    assert result.price_per_100g == 28500.0
    assert result.price_source == "cooponline.vn"
    assert result.price_updated_at == date(2026, 12, 25)


@pytest.mark.asyncio
async def test_update_ingredient_rejects_null_price_per_100g(monkeypatch):
    """update_ingredient phải trả 400 (không phải 409) khi client gửi price_per_100g=None."""
    existing = Ingredient(
        ingredient_id=1,
        code="TEST_01",
        ingredient_name="Cà rốt",
        food_group="Rau củ",
        market_stall="Quầy rau củ",
        waste_rate_percent=10.0,
        price_per_100g=3000.0,
    )
    existing.nutrients = []

    monkeypatch.setattr(
        ingredient_service.ingredient_repo,
        "get_by_id_with_nutrients",
        AsyncMock(return_value=existing),
    )

    db = MagicMock()
    payload = IngredientUpdate(price_per_100g=None)

    with pytest.raises(HTTPException) as exc_info:
        await ingredient_service.update_ingredient(db, 1, payload)

    assert exc_info.value.status_code == 400
    assert "price_per_100g" in exc_info.value.detail
