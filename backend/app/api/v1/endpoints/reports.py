from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ResponseEnvelope
from app.schemas.report import NutritionReportOut
from app.services import report_service

router = APIRouter()


@router.get(
    "/nutrition",
    response_model=ResponseEnvelope[NutritionReportOut],
    summary="Thống kê dinh dưỡng và chi phí từ lịch sử bữa ăn",
    description="Tổng hợp dinh dưỡng trung bình ngày, biểu đồ theo ngày và phân bổ nhóm đạm trong N ngày gần nhất",
)
async def get_nutrition_report(
    days: int = Query(7, ge=1, le=90, description="Số ngày gần nhất cần thống kê (1-90)"),
    person_count: int = Query(1, ge=1, le=20, description="Số khẩu phần quy đổi (1-20)"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[NutritionReportOut]:
    data = await report_service.get_nutrition_report(
        db=db,
        user_id=current_user.user_id,
        days=days,
        person_count=person_count,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy thống kê dinh dưỡng từ lịch sử thành công",
        data=data,
    )
