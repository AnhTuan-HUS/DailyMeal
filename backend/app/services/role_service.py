from fastapi import HTTPException, status
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.services import user_service
from app.repositories import role_repo, user_repo

from typing import List

from app.schemas.role_permission import RoleOut, RoleWithPermissionsOut


# lay list cac role
async def list_role(db: AsyncSession, token: str) -> List[RoleOut]:
    # kiem tra nguowfi dung hienj taij
    current_user = await user_service.get_current_user(db, token)
    # kierm tra quyen admin
    role = await role_repo.get_role_by_id(db, current_user.role_id)
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy quyền của người dùng!",
        )

    if role.role_name.upper() != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Người dùng không có quyền admin!",
        )

    # lấy list các role
    role_list = await role_repo.get_list_role(db)

    return role_list
