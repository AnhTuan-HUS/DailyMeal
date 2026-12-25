from typing import List
from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.common import ResponseEnvelope
from app.schemas.recommendation import (
    DishRecommendationFilter,
    DishRecommendationOut,
    DishSelectRequest,
    DishSelectResponse,
    MealSetComboOut,
    MealSetRecommendationFilter,
    MealSetSelectRequest,
    MealSetSwapRequest,
)
from app.services import recommendation_service, user_service

router = APIRouter()
security = HTTPBearer()


# -----------------------------
# 1. Gợi ý món ăn lẻ
# -----------------------------
@router.post(
    "/dishes",
    response_model=ResponseEnvelope[List[DishRecommendationOut]],
    summary="Yêu cầu gợi ý món ăn / Gợi ý lại",
    description="Gợi ý món ăn theo tiêu chí hồ sơ ăn uống, thực phẩm sẵn có trong tủ lạnh và thời gian nấu",
)
async def recommend_dishes(
    payload: DishRecommendationFilter,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    current_user = await user_service.get_current_user(db, token=credentials.credentials)
    data = await recommendation_service.recommend_dishes(
        db, user_id=current_user.user_id, payload=payload
    )
    return ResponseEnvelope(
        success=True,
        message="Đề xuất danh sách món ăn thành công",
        data=data,
    )


@router.post(
    "/dishes/select",
    response_model=ResponseEnvelope[DishSelectResponse],
    summary="Lựa chọn (Chốt) món ăn từ kết quả gợi ý",
    description="Xác nhận chọn món nấu cho bữa ăn; tự động bù trừ nguyên liệu và thêm đồ thiếu vào danh sách mua sắm",
)
async def select_dish(
    payload: DishSelectRequest,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    current_user = await user_service.get_current_user(db, token=credentials.credentials)
    data = await recommendation_service.select_dish(
        db, user_id=current_user.user_id, payload=payload
    )
    return ResponseEnvelope(
        success=True,
        message="Đã chốt món ăn và thêm các nguyên liệu còn thiếu vào danh sách mua sắm",
        data=data,
    )


# -----------------------------
# 2. Gợi ý mâm cơm hoàn chỉnh
# -----------------------------
@router.post(
    "/meal-sets",
    response_model=ResponseEnvelope[List[MealSetComboOut]],
    summary="Yêu cầu gợi ý mâm cơm hoàn chỉnh / Gợi ý mâm khác",
    description="Đề xuất bộ 3 món (Mặn, Canh, Xào/Rau) cân bằng dinh dưỡng theo số người và ràng buộc gia đình",
)
async def recommend_meal_sets(
    payload: MealSetRecommendationFilter,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    current_user = await user_service.get_current_user(db, token=credentials.credentials)
    data = await recommendation_service.recommend_meal_sets(
        db, user_id=current_user.user_id, payload=payload
    )
    return ResponseEnvelope(
        success=True,
        message="Gợi ý mâm cơm hoàn chỉnh thành công",
        data=data,
    )


@router.post(
    "/meal-sets/details",
    response_model=ResponseEnvelope[MealSetComboOut],
    summary="Xem chi tiết & Chốt mâm cơm",
    description="Xem tổng thể dinh dưỡng, chi tiết từng món và chốt mâm cơm (tự động đưa đồ thiếu vào danh sách mua sắm)",
)
async def get_or_select_meal_set_details(
    payload: MealSetSelectRequest,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    current_user = await user_service.get_current_user(db, token=credentials.credentials)
    data = await recommendation_service.get_or_select_meal_set_details(
        db, user_id=current_user.user_id, payload=payload
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy chi tiết và chốt mâm cơm thành công",
        data=data,
    )


@router.post(
    "/meal-sets/swap",
    response_model=ResponseEnvelope[MealSetComboOut],
    summary="Đổi 1 món trong mâm cơm",
    description="Thay thế riêng 1 món (MAIN/SOUP/SIDE) và giữ nguyên 2 món còn lại trong mâm",
)
async def swap_meal_set_dish(
    payload: MealSetSwapRequest,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    current_user = await user_service.get_current_user(db, token=credentials.credentials)
    data = await recommendation_service.swap_meal_set_dish(
        db, user_id=current_user.user_id, payload=payload
    )
    return ResponseEnvelope(
        success=True,
        message="Đổi món trong mâm cơm thành công",
        data=data,
    )
