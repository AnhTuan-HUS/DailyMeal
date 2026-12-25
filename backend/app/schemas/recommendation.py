from pydantic import BaseModel, Field
from typing import Literal, Optional, List
from app.schemas.recipe import RecipeOut, RecipeIngredientOut


# -----------------------------
# 1. Dish Recommendation Schemas
# -----------------------------
class DishRecommendationFilter(BaseModel):
    profile_ids: Optional[List[int]] = Field(default=None, description="Danh sách ID hồ sơ ăn uống áp dụng ràng buộc")
    max_cook_time: Optional[int] = Field(default=None, ge=5, description="Thời gian nấu tối đa (phút)")
    dish_type_id: Optional[int] = Field(default=None, description="Lọc theo loại món (mặn, canh, xào,...)")
    use_available_only: bool = Field(default=False, description="Chỉ gợi ý các món tận dụng thực phẩm sẵn có")
    exclude_recipe_ids: Optional[List[int]] = Field(default=None, description="Loại trừ các món đã hiển thị khi gợi ý lại")
    limit: int = Field(default=5, ge=1, le=20, description="Số lượng món đề xuất")


class DishRecommendationOut(BaseModel):
    recipe: RecipeOut
    missing_ingredients_count: int = Field(default=0, description="Số lượng nguyên liệu còn thiếu")
    available_ingredients_count: int = Field(default=0, description="Số lượng nguyên liệu đã có sẵn trong nhà")
    missing_ingredients: List[RecipeIngredientOut] = Field(default=[], description="Danh sách nguyên liệu còn thiếu")


class DishSelectRequest(BaseModel):
    recipe_id: int = Field(..., description="ID món ăn được chọn")
    servings: int = Field(default=4, ge=1, le=20, description="Số lượng khẩu phần ăn")
    auto_add_missing_to_shopping_list: bool = Field(
        default=True,
        description="Tự động thêm các nguyên liệu còn thiếu vào danh sách mua sắm"
    )
    shopping_list_id: Optional[int] = Field(None, description="ID danh sách mua sắm cần thêm vào (mặc định tạo mới nếu rỗng)")


class DishSelectResponse(BaseModel):
    recipe_id: int
    recipe_name: str
    added_to_shopping_list_items_count: int
    shopping_list_id: Optional[int] = None


# -----------------------------
# 2. Complete Meal Set Schemas
# -----------------------------
class MealSetRecommendationFilter(BaseModel):
    person_count: int = Field(default=4, ge=1, le=20, description="Số lượng thành viên ăn")
    profile_ids: Optional[List[int]] = Field(default=None, description="Danh sách hồ sơ ăn uống của các thành viên")
    budget: Optional[float] = Field(default=None, ge=0, description="Ngân sách dự kiến cho mâm cơm (VNĐ)")
    max_cook_time: Optional[int] = Field(default=None, ge=10, description="Thời gian chuẩn bị và nấu tối đa (phút)")
    exclude_combo_ids: Optional[List[str]] = Field(default=None, description="Loại trừ các combo đã hiển thị khi bấm Gợi ý mâm khác")
    meal_type: Literal["BREAKFAST", "LUNCH", "DINNER", "FULL_DAY"] = Field(
        default="DINNER",
        description="Bữa ăn để chia tỷ lệ nhu cầu dinh dưỡng (mặc định bữa tối 35%)",
    )
    limit: int = Field(default=3, ge=1, le=10, description="Số lượng mâm cơm trả về mỗi lần")


class MealSetItemDetail(BaseModel):
    recipe: RecipeOut
    role_in_meal: str = Field(..., description="Vai trò món trong mâm cơm: MAIN (Món chính), SOUP (Món canh), SIDE (Món rau/xào)")


class MealSetComboOut(BaseModel):
    combo_id: str = Field(..., description="Mã định danh mâm cơm")
    title: str = Field(..., description="Tên combo mâm cơm (e.g. Mâm cơm sum họp)")
    tag: Optional[str] = Field(None, description="Nhãn định danh (Cân bằng, Nhanh gọn, Tiết kiệm)")
    tag_color: Optional[str] = Field(default="#4CAF50")
    total_cook_time_minutes: int
    estimated_price: float
    nutrition_summary: Optional[dict] = Field(default=None, description="Tổng hợp dinh dưỡng thực tế của 3 món")
    nutrition_target: Optional[dict] = Field(default=None, description="Mục tiêu dinh dưỡng bữa ăn (đã trừ phần cơm trắng)")
    nutrition_score: Optional[float] = Field(default=None, description="Điểm cân bằng dinh dưỡng (0–100)")
    nutrition_coverage: Optional[dict] = Field(default=None, description="Phần trăm đáp ứng từng chỉ số dinh dưỡng")
    is_estimated: bool = Field(default=False, description="True nếu có hồ sơ thiếu birth_year/sex phải dùng fallback")
    main_dish: RecipeOut
    soup_dish: RecipeOut
    side_dish: RecipeOut
    missing_ingredients_count: int = 0


class MealSetDetailRequest(BaseModel):
    combo_id: str
    main_dish_id: int
    soup_dish_id: int
    side_dish_id: int


class MealSetSelectRequest(BaseModel):
    combo_id: str
    main_dish_id: int
    soup_dish_id: int
    side_dish_id: int
    person_count: int = Field(default=4, ge=1, le=20)
    auto_add_to_shopping_list: bool = Field(default=True, description="Tự động gom nguyên liệu thiếu vào danh sách mua sắm")
    shopping_list_id: Optional[int] = None


class MealSetSwapRequest(BaseModel):
    slot: Literal["MAIN", "SOUP", "SIDE"]
    main_dish_id: int = Field(..., gt=0)
    soup_dish_id: int = Field(..., gt=0)
    side_dish_id: int = Field(..., gt=0)
    person_count: int = Field(default=4, ge=1, le=20)
    profile_ids: Optional[List[int]] = None
    budget: Optional[float] = Field(default=None, ge=0)
    max_cook_time: Optional[int] = Field(default=None, ge=10)
    meal_type: Literal["BREAKFAST", "LUNCH", "DINNER", "FULL_DAY"] = "DINNER"
    exclude_recipe_ids: Optional[List[int]] = Field(
        default=None,
        description="Các món đã từ chối/đổi trước đó trong phiên",
    )
