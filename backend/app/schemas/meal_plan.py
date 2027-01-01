from datetime import date
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

INT32_MAX = 2_147_483_647

MealType = Literal["breakfast", "lunch", "dinner"]
DishRole = Literal["breakfast", "main", "soup", "side"]


class MealPlanSlotItemIn(BaseModel):
    recipe_id: int = Field(..., gt=0, le=INT32_MAX, description="ID công thức món ăn")
    dish_role: DishRole = Field(default="main", description="Vai trò món trong mâm cơm")


def _dedupe_slot_items(items: List[MealPlanSlotItemIn]) -> List[MealPlanSlotItemIn]:
    """Khử trùng recipe_id trong cùng 1 bữa nhưng giữ nguyên thứ tự xuất hiện đầu tiên."""
    seen: set[int] = set()
    deduped: List[MealPlanSlotItemIn] = []
    for item in items:
        if item.recipe_id in seen:
            continue
        seen.add(item.recipe_id)
        deduped.append(item)
    return deduped


class MealPlanDayUpsert(BaseModel):
    servings: Optional[int] = Field(
        default=None,
        ge=1,
        le=20,
        description="Số người ăn áp dụng cho ngày này (1..20); bỏ trống để giữ nguyên giá trị hiện tại",
    )
    breakfast: Optional[List[MealPlanSlotItemIn]] = Field(default=None, max_length=12)
    lunch: Optional[List[MealPlanSlotItemIn]] = Field(default=None, max_length=12)
    dinner: Optional[List[MealPlanSlotItemIn]] = Field(default=None, max_length=12)

    @field_validator("breakfast", "lunch", "dinner")
    @classmethod
    def dedupe_meal_slot(
        cls, v: Optional[List[MealPlanSlotItemIn]]
    ) -> Optional[List[MealPlanSlotItemIn]]:
        if v is None:
            return None
        return _dedupe_slot_items(v)


class MealPlanWeekDayIn(BaseModel):
    plan_date: date
    servings: int = Field(
        default=1,
        ge=1,
        le=20,
        description="Số người ăn áp dụng riêng cho ngày này (1..20)",
    )
    breakfast: List[MealPlanSlotItemIn] = Field(default_factory=list, max_length=12)
    lunch: List[MealPlanSlotItemIn] = Field(default_factory=list, max_length=12)
    dinner: List[MealPlanSlotItemIn] = Field(default_factory=list, max_length=12)

    @field_validator("breakfast", "lunch", "dinner")
    @classmethod
    def dedupe_meal_slot(cls, v: List[MealPlanSlotItemIn]) -> List[MealPlanSlotItemIn]:
        return _dedupe_slot_items(v)


class MealPlanWeekUpsert(BaseModel):
    from_date: date
    to_date: date
    replace_range: bool = Field(
        default=True,
        description="True: thay thế toàn bộ trong khoảng from_date..to_date",
    )
    days: List[MealPlanWeekDayIn] = Field(default_factory=list, max_length=31)

    @model_validator(mode="after")
    def validate_range(self):
        if self.from_date > self.to_date:
            raise ValueError("from_date phải nhỏ hơn hoặc bằng to_date")
        if (self.to_date - self.from_date).days + 1 > 31:
            raise ValueError("Khoảng ngày không được vượt quá 31 ngày")
        seen_dates: set[date] = set()
        for day in self.days:
            if not (self.from_date <= day.plan_date <= self.to_date):
                raise ValueError(
                    f"plan_date {day.plan_date} nằm ngoài khoảng [{self.from_date}, {self.to_date}]"
                )
            if day.plan_date in seen_dates:
                raise ValueError(f"plan_date {day.plan_date} bị trùng lặp trong danh sách days")
            seen_dates.add(day.plan_date)
        return self


class MealPlanSlotItemOut(BaseModel):
    recipe_id: int
    dish_role: DishRole
    sort_order: int
    recipe_name: str
    image_url: Optional[str] = None
    cook_time_minutes: Optional[int] = None
    dish_type_id: Optional[int] = None
    calories: float = 0.0
    protein_g: float = 0.0
    carbs_g: float = 0.0
    fat_g: float = 0.0
    fiber_g: float = 0.0


class MealPlanDayOut(BaseModel):
    plan_date: date
    servings: int = Field(default=1, ge=1, le=20, description="Số người ăn của ngày này")
    breakfast: List[MealPlanSlotItemOut] = Field(default_factory=list)
    lunch: List[MealPlanSlotItemOut] = Field(default_factory=list)
    dinner: List[MealPlanSlotItemOut] = Field(default_factory=list)


class MealPlanRangeOut(BaseModel):
    from_date: date
    to_date: date
    days: List[MealPlanDayOut] = Field(default_factory=list)


class MealPlanDeleteOut(BaseModel):
    plan_date: date
    meal_type: Optional[MealType] = None
    deleted_count: int = 0
