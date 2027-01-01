from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth,
    users,
    roles,
    permissions,
    eating_profiles,
    ingredients,
    dish_types,
    recipes,
    recommendations,
    chat,
    available_ingredients,
    shopping_lists,
    favorites,
    meal_history,
    meal_plans,
    reports,
)

api_router = APIRouter()
# -------------------------------------------------------------
# Phân hệ 1: Xác thực & Người dùng (Auth & Users)
# -------------------------------------------------------------
api_router.include_router(auth.router, prefix="/auth", tags=["1.1 Xác thực (Auth)"])

api_router.include_router(
    users.router, prefix="/users", tags=["1.2 Người dùng (Users)"]
)

api_router.include_router(
    roles.router, prefix="/roles", tags=["1.3 Phân quyền (Roles)"]
)

api_router.include_router(
    permissions.router, prefix="/permissions", tags=["1.4 Quyền hạn (Permissions)"]
)

api_router.include_router(
    eating_profiles.router,
    prefix="/eating-profiles",
    tags=["1.5 Hồ sơ ăn uống (Eating Profiles)"],
)

# -------------------------------------------------------------
# Phân hệ 2: Danh mục Nguyên liệu, Loại món ăn & Công thức
# -------------------------------------------------------------
api_router.include_router(
    ingredients.router,
    prefix="/ingredients",
    tags=["2.1 Danh mục nguyên liệu (Ingredients)"],
)

api_router.include_router(
    dish_types.router, prefix="/dish-types", tags=["2.2 Loại món ăn (Dish Types)"]
)

api_router.include_router(
    recipes.router, prefix="/recipes", tags=["2.3 Công thức món ăn (Recipes)"]
)

# -------------------------------------------------------------
# Phân hệ 3: Gợi ý món ăn & Mâm cơm thông minh
# -------------------------------------------------------------
api_router.include_router(
    recommendations.router,
    prefix="/recommendations",
    tags=["3. Gợi ý món ăn & Mâm cơm (Recommendations)"],
)

# -------------------------------------------------------------
# Phân hệ 4: Tủ lạnh & Mua sắm
# -------------------------------------------------------------
api_router.include_router(
    available_ingredients.router,
    prefix="/available-ingredients",
    tags=["4.1 Thực phẩm sẵn có (Available Ingredients)"],
)

api_router.include_router(
    shopping_lists.router,
    prefix="/shopping-lists",
    tags=["4.2 Danh sách mua sắm (Shopping Lists)"],
)

# -------------------------------------------------------------
# Phân hệ 5: Trợ lý Chatbot AI (DailyMeal Assistant)
# -------------------------------------------------------------
api_router.include_router(
    chat.router,
    prefix="/chat",
    tags=["5. Trợ lý Chatbot AI (Chat)"],
)

# -------------------------------------------------------------
# Phân hệ 6: Món ăn yêu thích & Lịch sử bữa ăn
# -------------------------------------------------------------
api_router.include_router(
    favorites.router,
    prefix="/favorites",
    tags=["6. Món ăn yêu thích (Favorites)"],
)

api_router.include_router(
    meal_history.router,
    prefix="/meal-history",
    tags=["6.2 Lịch sử bữa ăn (Meal History)"],
)

api_router.include_router(
    meal_plans.router,
    prefix="/meal-plans",
    tags=["6.3 Kế hoạch thực đơn (Meal Plans)"],
)

# -------------------------------------------------------------
# Phân hệ 7: Báo cáo thống kê (Reports)
# -------------------------------------------------------------
api_router.include_router(
    reports.router,
    prefix="/reports",
    tags=["7. Báo cáo thống kê (Reports)"],
)
