from datetime import date
from typing import Dict, List
from pydantic import BaseModel


class DailyNutritionItem(BaseModel):
    """Tổng hợp dinh dưỡng và chi phí ước tính của các bữa ăn trong 1 ngày."""

    date: date
    meals_count: int
    estimated_cost: float
    nutrition: Dict[str, float]


class ProteinGroupShare(BaseModel):
    """Tỷ trọng tiêu thụ theo nhóm đạm chính từ lịch sử nấu ăn."""

    protein_group: str
    dish_count: int
    percentage: float


class NutritionReportOut(BaseModel):
    """Báo cáo thống kê dinh dưỡng, chi phí và phân bổ nhóm đạm theo khoảng ngày."""

    days: int
    person_count: int
    total_meals: int
    total_recipes: int
    total_estimated_cost: float
    average_daily_cost: float
    average_daily_nutrition: Dict[str, float]
    daily_breakdown: List[DailyNutritionItem]
    protein_distribution: List[ProteinGroupShare]
