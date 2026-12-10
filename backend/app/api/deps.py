from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models import User
from app.repositories import user_repo
from app.services import user_service

# Tự tách header "Authorization: Bearer <token>", thiếu/sai định dạng sẽ bị chặn ngay
security = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    Dependency lấy người dùng đang đăng nhập từ Bearer token.
    Kiểm tra chữ ký, hạn dùng, blacklist (đã logout) rồi trả về đối tượng User.
    """
    return await user_service.get_current_user(db, credentials.credentials)


def require_roles(*allowed_roles: str):
    """
    Tạo dependency chỉ cho phép các vai trò được chỉ định.

    Ví dụ:
        @router.post("", dependencies=[Depends(require_roles("ADMIN", "CONTENT_EDITOR"))])
    """
    allowed = {r.upper() for r in allowed_roles}

    async def checker(
        current_user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        role = await user_repo.get_role_by_id(db, current_user.role_id)
        if not role or not role.is_active or role.role_name.upper() not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn không có quyền thực hiện thao tác này",
            )
        return current_user

    return checker
