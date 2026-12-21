import json
import logging
from typing import Any, Dict, List

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Recipe
from app.repositories import recommendation_repo
from app.services.redis_service import redis_service

RECIPE_REC_INDEX_KEY = "recipes:rec_index:v1"
logger = logging.getLogger(__name__)


def build_recipe_index_from_recipes(recipes: List[Recipe]) -> Dict[str, Any]:
    """
    Chuyển danh sách ORM `Recipe` (đã eager-load đầy đủ quan hệ) thành chỉ mục
    chuẩn hóa theo 1 khẩu phần ăn để lưu Redis và phục vụ lọc/tính điểm trong RAM.
    """
    from app.services.recommendation_service import (
        _calculate_recipe_nutrition,
        _classify_dish_role,
        _estimate_recipe_price_raw,
        _primary_ingredient_id,
        _recipe_scale,
    )

    unit_conversions: Dict[str, Dict[str, float]] = {}
    indexed_recipes: List[Dict[str, Any]] = []

    for recipe in recipes:
        scale_1p = _recipe_scale(recipe, 1)
        ingredient_ids: List[int] = []
        ingredients_1p: List[List[Any]] = []

        for ri in recipe.recipe_ingredients:
            ingredient_ids.append(int(ri.ingredient_id))
            ingredients_1p.append(
                [
                    int(ri.ingredient_id),
                    round(float(ri.quantity) * scale_1p, 4),
                    ri.unit or "g",
                ]
            )
            ing = ri.ingredient
            if ing is not None and getattr(ing, "unit_conversions", None):
                ing_key = str(ri.ingredient_id)
                conv_map = unit_conversions.setdefault(ing_key, {})
                for conv in ing.unit_conversions:
                    unit_norm = (conv.unit or "").strip().lower()
                    if unit_norm and conv.grams_per_unit > 0:
                        conv_map[unit_norm] = float(conv.grams_per_unit)

        nutrition_1p = {
            k: round(float(v), 4)
            for k, v in _calculate_recipe_nutrition(recipe, person_count=1).items()
        }
        price_1p = round(float(_estimate_recipe_price_raw(recipe, person_count=1)), 4)

        indexed_recipes.append(
            {
                "recipe_id": int(recipe.recipe_id),
                "recipe_name": recipe.recipe_name,
                "dish_type_id": recipe.dish_type_id,
                "role": _classify_dish_role(recipe),
                "cooking_method_id": recipe.cooking_method_id,
                "cooking_time": int(recipe.cooking_time or 0),
                "servings": int(recipe.servings or 1),
                "top_ing_id": _primary_ingredient_id(recipe, person_count=1),
                "ingredient_ids": ingredient_ids,
                "total_ing": max(1, len(recipe.recipe_ingredients)),
                "price_1p": price_1p,
                "nutrition_1p": nutrition_1p,
                "ingredients_1p": ingredients_1p,
            }
        )

    return {
        "version": 1,
        "recipes": indexed_recipes,
        "unit_conversions": unit_conversions,
    }


async def build_recipe_index_payload(db: AsyncSession) -> Dict[str, Any]:
    """Đọc toàn bộ công thức từ DB và xây dựng payload chỉ mục đề xuất."""
    recipes = await recommendation_repo.get_candidate_recipes(db)
    return build_recipe_index_from_recipes(recipes)


async def warm_recipe_index_cache(db: AsyncSession) -> int:
    """Nạp trước chỉ mục công thức vào Redis (không đặt TTL)."""
    payload = await build_recipe_index_payload(db)
    serialized = json.dumps(payload, ensure_ascii=False)
    await redis_service.set_value(
        RECIPE_REC_INDEX_KEY, serialized, expire_seconds=None
    )
    count = len(payload["recipes"])
    logger.info("Đã nạp %d công thức vào Redis key '%s'", count, RECIPE_REC_INDEX_KEY)
    return count


async def get_recipe_index(db: AsyncSession) -> Dict[str, Any]:
    """
    Lấy chỉ mục công thức từ Redis (Cache-Aside, không TTL).
    - Nếu Redis miss: dựng lại từ DB và ghi vào Redis.
    - Nếu Redis lỗi: log cảnh báo và fallback đọc trực tiếp từ DB.
    """
    try:
        raw = await redis_service.get_value(RECIPE_REC_INDEX_KEY)
        if raw:
            data = json.loads(raw)
            if isinstance(data, dict) and isinstance(data.get("recipes"), list):
                return data
    except Exception as exc:
        logger.warning(
            "Không thể đọc Redis key '%s' (%s); fallback đọc DB",
            RECIPE_REC_INDEX_KEY,
            exc,
        )
        return await build_recipe_index_payload(db)

    payload = await build_recipe_index_payload(db)
    try:
        serialized = json.dumps(payload, ensure_ascii=False)
        await redis_service.set_value(
            RECIPE_REC_INDEX_KEY, serialized, expire_seconds=None
        )
    except Exception as exc:
        logger.warning(
            "Không thể ghi Redis key '%s' (%s); tiếp tục dùng dữ liệu từ DB",
            RECIPE_REC_INDEX_KEY,
            exc,
        )
    return payload


async def invalidate_recipe_index() -> bool:
    """Xóa chỉ mục công thức khỏi Redis để lần đọc kế tiếp tự dựng lại từ DB."""
    try:
        return await redis_service.delete_key(RECIPE_REC_INDEX_KEY)
    except Exception as exc:
        logger.warning(
            "Không thể xóa Redis key '%s' (%s)", RECIPE_REC_INDEX_KEY, exc
        )
        return False
