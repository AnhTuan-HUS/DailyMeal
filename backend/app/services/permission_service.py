from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List

from app.repositories import permission_repo
from app.schemas.role_permission import PermissionOut
from app.services.role_service import _require_admin


# lấy danh sách quyền hạn
async def list_permissions(
    db: AsyncSession, token: str, include_inactive: bool = False
) -> List[PermissionOut]:
    """
    Lấy danh sách quyền hạn trong hệ thống dành cho quản trị viên.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        token: Chuỗi JWT access token của người dùng hiện tại.
        include_inactive: Cờ cho phép hiển thị cả quyền hạn đã bị vô hiệu hóa.

    Returns:
        Danh sách các quyền hạn hiện có trong cơ sở dữ liệu.
    """
    await _require_admin(db, token)
    return await permission_repo.get_list_permissions(
        db, include_inactive=include_inactive
    )


# xem chi tiết một quyền hạn
async def get_permission(
    db: AsyncSession, token: str, permission_id: int
) -> PermissionOut:
    """
    Lấy thông tin chi tiết của một quyền hạn theo mã định danh dành cho quản trị viên.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        token: Chuỗi JWT access token của người dùng hiện tại.
        permission_id: Mã định danh của quyền hạn cần xem.

    Returns:
        Đối tượng quyền hạn tương ứng với mã định danh.
    """
    await _require_admin(db, token)

    permission = await permission_repo.get_permission_by_id(db, permission_id)
    if not permission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy quyền hạn!",
        )

    return permission
