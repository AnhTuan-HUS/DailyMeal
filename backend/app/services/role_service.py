from fastapi import HTTPException, status
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.services import user_service
from app.repositories import role_repo, user_repo

from typing import List, Optional

from app.schemas.role_permission import RoleOut, RoleWithPermissionsOut, RoleCreate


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

# tạo 1 role mới 
async def create_role(db: AsyncSession, token: str, payload: RoleCreate) -> Optional[RoleOut]:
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

    # kiểm tra trùng tên role hay k
    if await role_repo.check_role_exits(db, payload.role_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Role đã tồn tại!"
        )
    
    # create new role 
    new_role = await role_repo.create_new_role(db, payload.role_name, payload.description)

    return new_role
