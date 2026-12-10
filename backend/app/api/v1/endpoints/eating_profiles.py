from typing import List
from fastapi import APIRouter, Depends, Path, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ResponseEnvelope
from app.schemas.eating_profile import (
    EatingProfileCreate,
    EatingProfileOut,
    EatingProfileUpdate,
)
from app.services import eating_profile_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.post(
    "",
    response_model=ResponseEnvelope[EatingProfileOut],
    status_code=status.HTTP_201_CREATED,
    summary="Tạo hồ sơ ăn uống mới",
    description="Tạo hồ sơ ăn uống cá nhân/thành viên gia đình kèm danh sách nguyên liệu hạn chế",
)
async def create_eating_profile(
    payload: EatingProfileCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[EatingProfileOut]:
    """
    Endpoint tạo mới một hồ sơ ăn uống cho người dùng đang đăng nhập.
    """
    profile_out = await eating_profile_service.create_eating_profile(
        db=db,
        user_id=current_user.user_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Tạo hồ sơ ăn uống thành công",
        data=profile_out,
    )


@router.get(
    "",
    response_model=ResponseEnvelope[List[EatingProfileOut]],
    summary="Xem danh sách hồ sơ ăn uống",
    description="Lấy danh sách các hồ sơ ăn uống đang quản lý của người dùng hiện tại",
)
async def list_eating_profiles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[List[EatingProfileOut]]:
    """
    Endpoint lấy tất cả hồ sơ ăn uống của người dùng đang đăng nhập.
    """
    profiles = await eating_profile_service.list_eating_profiles(
        db=db,
        user_id=current_user.user_id,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách hồ sơ ăn uống thành công",
        data=profiles,
    )


@router.get(
    "/{profile_id}",
    response_model=ResponseEnvelope[EatingProfileOut],
    summary="Xem chi tiết hồ sơ ăn uống",
    description="Lấy thông tin chi tiết một hồ sơ ăn uống và danh sách nguyên liệu hạn chế",
)
async def get_eating_profile(
    profile_id: int = Path(..., gt=0, le=INT32_MAX, description="ID hồ sơ ăn uống"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[EatingProfileOut]:
    """
    Endpoint lấy chi tiết một hồ sơ ăn uống thuộc quyền sở hữu của người dùng.
    """
    profile_out = await eating_profile_service.get_eating_profile(
        db=db,
        user_id=current_user.user_id,
        profile_id=profile_id,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy thông tin hồ sơ ăn uống thành công",
        data=profile_out,
    )


@router.put(
    "/{profile_id}",
    response_model=ResponseEnvelope[EatingProfileOut],
    summary="Cập nhật hồ sơ ăn uống",
    description="Chỉnh sửa thông tin hồ sơ và đồng bộ danh sách nguyên liệu hạn chế",
)
async def update_eating_profile(
    payload: EatingProfileUpdate,
    profile_id: int = Path(..., gt=0, le=INT32_MAX, description="ID hồ sơ ăn uống"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[EatingProfileOut]:
    """
    Endpoint cập nhật thông tin hồ sơ ăn uống và đồng bộ nguyên liệu hạn chế (nếu có).
    """
    profile_out = await eating_profile_service.update_eating_profile(
        db=db,
        user_id=current_user.user_id,
        profile_id=profile_id,
        payload=payload,
    )
    return ResponseEnvelope(
        success=True,
        message="Cập nhật hồ sơ ăn uống thành công",
        data=profile_out,
    )


@router.delete(
    "/{profile_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa hồ sơ ăn uống",
    description="Xóa hồ sơ ăn uống của gia đình",
)
async def delete_eating_profile(
    profile_id: int = Path(..., gt=0, le=INT32_MAX, description="ID hồ sơ ăn uống"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[None]:
    """
    Endpoint xóa một hồ sơ ăn uống thuộc quyền sở hữu của người dùng.
    """
    await eating_profile_service.delete_eating_profile(
        db=db,
        user_id=current_user.user_id,
        profile_id=profile_id,
    )
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa hồ sơ ăn uống ID {profile_id}",
        data=None,
    )
