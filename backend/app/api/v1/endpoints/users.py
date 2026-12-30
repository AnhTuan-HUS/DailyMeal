from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles, security
from app.models import User
from app.schemas.common import ResponseEnvelope
from app.schemas.auth import ChangePasswordRequest
from app.schemas.user import UserOut, UserProfileUpdate, UserRoleUpdate

from app.core.database import get_db

from app.services import user_service

router = APIRouter()
INT32_MAX = 2_147_483_647


@router.get(
    "",
    response_model=ResponseEnvelope[List[UserOut]],
    dependencies=[Depends(require_roles("ADMIN"))],
    summary="Lấy danh sách tài khoản người dùng (Admin)",
    description="Chỉ Admin có quyền xem danh sách tài khoản người dùng kèm lọc theo từ khóa và vai trò",
)
async def list_users(
    q: Optional[str] = Query(None, description="Tìm kiếm theo user_name hoặc email"),
    role_id: Optional[int] = Query(
        None, gt=0, le=INT32_MAX, description="Lọc theo mã vai trò"
    ),
    page: int = Query(1, ge=1, le=INT32_MAX, description="Trang hiện tại"),
    limit: int = Query(20, ge=1, le=100, description="Số tài khoản mỗi trang"),
    db: AsyncSession = Depends(get_db),
) -> ResponseEnvelope[List[UserOut]]:
    items, meta = await user_service.list_users(
        db=db,
        q=q,
        role_id=role_id,
        page=page,
        limit=limit,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách người dùng thành công",
        data=items,
        meta=meta,
    )


@router.get(
    "/me",
    response_model=ResponseEnvelope[UserOut],
    summary="Xem thông tin tài khoản hiện tại",
    description="Lấy thông tin chi tiết của người dùng đang đăng nhập",
)
async def get_current_user_profile(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy thông tin từ người dùng"""

    user_info = await user_service.get_current_user_info(
        db, current_user=current_user
    )

    return ResponseEnvelope(
        success=True,
        message="Lấy thành công dữ liệu thông tin của người dùng",
        data=user_info,
    )


@router.patch(
    "/me",
    response_model=ResponseEnvelope[UserOut],
    summary="Cập nhật thông tin cá nhân",
    description="Cập nhật user_name hoặc avatar_url",
)
async def update_current_user_profile(
    payload: UserProfileUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    updated_user = await user_service.update_current_user_profile(
        db, current_user=current_user, payload=payload
    )

    return ResponseEnvelope(
        success=True,
        message="Cập nhật thông tin tài khoản thành công",
        data=updated_user,
    )


@router.patch(
    "/me/password",
    response_model=ResponseEnvelope[None],
    summary="Đổi mật khẩu hiện tại",
    description="Xác thực mật khẩu cũ và cập nhật mật khẩu mới",
)
async def change_password(
    payload: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    await user_service.change_password(
        db,
        user_id=current_user.user_id,
        current_password=payload.current_password,
        new_password=payload.new_password,
        token=credentials.credentials,
    )

    return ResponseEnvelope(success=True, message="Đổi mật khẩu thành công", data=None)


@router.patch(
    "/{user_id}/role",
    response_model=ResponseEnvelope[UserOut],
    summary="Gán vai trò cho tài khoản (Admin)",
    description="Chỉ Admin có quyền gán hoặc thay đổi vai trò (role_id) của người dùng",
)
async def update_user_role(
    user_id: int,
    payload: UserRoleUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
) -> ResponseEnvelope[UserOut]:
    updated_user = await user_service.update_user_role(
        user_id, payload.role_id, db, current_user=current_user
    )

    return ResponseEnvelope(
        success=True,
        message=f"Đã cập nhật vai trò cho người dùng ID {user_id}",
        data=updated_user,
    )
