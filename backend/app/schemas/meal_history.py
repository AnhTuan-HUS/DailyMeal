from datetime import date, datetime, timezone
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

INT32_MAX = 2_147_483_647


class MealHistoryRecipeItem(BaseModel):
    recipe_id: int
    recipe_name: str
    image_url: Optional[str] = None
    cooking_time: int
    dish_type_id: int

    model_config = ConfigDict(from_attributes=True)


class MealHistoryCreate(BaseModel):
    meal_name: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="Tên bữa ăn (VD: 'Bữa tối ngày 28/12')",
    )
    cooked_at: Optional[datetime] = Field(
        default=None,
        description="Thời điểm nấu/ăn (ISO 8601). Mặc định hiện tại, không được là ngày tương lai.",
    )
    recipe_ids: List[int] = Field(
        ...,
        min_length=1,
        max_length=15,
        description="Danh sách ID các món ăn trong bữa (1..15 món)",
    )

    @field_validator("meal_name")
    @classmethod
    def validate_meal_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("meal_name không được để trống")
        if len(cleaned) > 200:
            raise ValueError("meal_name không được vượt quá 200 ký tự")
        return cleaned

    @field_validator("cooked_at")
    @classmethod
    def validate_cooked_at(cls, v: Optional[datetime]) -> Optional[datetime]:
        if v is None:
            return None
        # Chuẩn hóa về naive datetime tương thích TIMESTAMP WITHOUT TIME ZONE
        normalized = (
            v.astimezone(timezone.utc).replace(tzinfo=None)
            if v.tzinfo is not None
            else v
        )
        max_allowed_date = max(date.today(), datetime.now(timezone.utc).date())
        if normalized.date() > max_allowed_date:
            raise ValueError("cooked_at không được lớn hơn ngày hôm nay")
        return normalized

    @field_validator("recipe_ids")
    @classmethod
    def validate_recipe_ids(cls, v: List[int]) -> List[int]:
        if not v:
            raise ValueError("recipe_ids phải có ít nhất 1 món ăn")
        if len(v) > 15:
            raise ValueError("recipe_ids tối đa 15 món ăn")
        for rid in v:
            if not isinstance(rid, int) or isinstance(rid, bool) or rid <= 0 or rid > INT32_MAX:
                raise ValueError("Mỗi recipe_id phải là số nguyên dương hợp lệ")
        # Khử trùng ID lặp nhưng giữ nguyên thứ tự
        return list(dict.fromkeys(v))


class MealHistoryOut(BaseModel):
    history_id: int
    meal_name: str
    cooked_at: datetime
    total_kcal: float
    estimated_cost: float
    recipes: List[MealHistoryRecipeItem] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
