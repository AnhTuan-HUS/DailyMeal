from fastapi import APIRouter, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.common import ResponseEnvelope
from app.schemas.auth import ChangePasswordRequest
from app.schemas.user import UserOut, UserProfileUpdate, UserRoleUpdate
from app.schemas.role_permission import RoleOut
from app.models import User

from app.core.database import get_db

from app.repositories import user_repo
from app.services import user_service


router = APIRouter()
security = HTTPBearer()


@router.get(
    "/me",
    response_model=ResponseEnvelope[UserOut],
    summary="Xem thông tin tài khoản hiện tại",
    description="Lấy thông tin chi tiết của người dùng đang đăng nhập",
)
async def get_current_user_profile(
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Lấy thông tin từ người dùng"""

    current_user = await user_service.get_current_user_info(
        db, token=credentials.credentials
    )

    return ResponseEnvelope(
        success=True,
        message="Lấy thành công dữ liệu thông tin của người dùng",
        data=current_user,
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
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    token = credentials.credentials
    # lay nguoi dung hienj tại
    current_user = await user_service.get_current_user(db, token=token)

    await user_repo.update_profile_user(
        db, user_id=current_user.user_id, payload=payload
    )

    await db.refresh(current_user)

    return ResponseEnvelope(
        success=True,
        message="Cập nhật thông tin tài khoản thành công",
        data={
            "user_id": current_user.user_id,
            "email": current_user.email,
            "user_name": current_user.user_name,
            "avatar_url": current_user.avatar_url,
            "created_at": current_user.created_at,
            "role_id": current_user.role_id,
        },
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
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    token = credentials.credentials
    # lấy người dùng hiện tại
    current_user = await user_service.get_current_user(db, token=token)

    user_id = current_user.user_id

    # thay doi mat khau
    await user_service.change_password(
        db,
        user_id=user_id,
        current_password=payload.current_password,
        new_password=payload.new_password,
        token=token,
    )

    await db.refresh(current_user)
    return ResponseEnvelope(success=True, message="Đổi mật khẩu thành công", data=None)


@router.patch(
    "/{user_id}/role",
    response_model=ResponseEnvelope[UserOut],
    summary="Gán vai trò cho tài khoản (Admin)",
    description="Chỉ Admin có quyền gán hoặc thay đổi vai trò (role_id) của người dùng",
)
async def update_user_role(user_id: int, payload: UserRoleUpdate):
    # TODO: Cập nhật role_id của user_id trong DB
    return ResponseEnvelope(
        success=True,
        message=f"Đã cập nhật vai trò cho người dùng ID {user_id}",
        data=UserOut(
            user_id=user_id,
            email="target_user@dailymeal.com",
            user_name="Tài khoản được cập nhật",
            avatar_url=None,
            created_at="2026-11-01T00:00:00Z",
            role_id=payload.role_id,
        ),
    )
