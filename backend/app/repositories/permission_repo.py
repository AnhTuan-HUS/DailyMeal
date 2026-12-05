from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional

from app.models import Permission


# lấy quyền hạn theo permission_id
async def get_permission_by_id(
    db: AsyncSession, permission_id: int
) -> Optional[Permission]:
    """
    Lấy thông tin quyền hạn theo mã định danh.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        permission_id: Mã định danh của quyền hạn cần tìm.

    Returns:
        Đối tượng quyền hạn hoặc None nếu không tồn tại.
    """
    stmt = select(Permission).where(Permission.permission_id == permission_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


# lấy danh sách quyền hạn
async def get_list_permissions(
    db: AsyncSession, include_inactive: bool = False
) -> List[Permission]:
    """
    Lấy danh sách quyền hạn trong cơ sở dữ liệu.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        include_inactive: Cờ cho phép lấy cả quyền hạn đã bị vô hiệu hóa.

    Returns:
        Danh sách các quyền hạn phù hợp với điều kiện lọc.
    """
    stmt = select(Permission)
    if not include_inactive:
        stmt = stmt.where(Permission.is_active.is_(True))
    stmt = stmt.order_by(Permission.permission_id)
    result = await db.execute(stmt)
    return result.scalars().all()
