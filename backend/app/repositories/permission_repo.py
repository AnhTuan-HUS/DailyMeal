from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional

from app.models import Permission, Role, RolePermission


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


# kiểm tra quyền hạn đã tồn tại theo tên hay chưa
async def check_permission_exists(db: AsyncSession, permission_name: str) -> bool:
    """
    Kiểm tra xem mã quyền hạn đã tồn tại trong cơ sở dữ liệu hay chưa.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        permission_name: Tên mã quyền hạn cần kiểm tra trùng lặp.

    Returns:
        True nếu mã quyền hạn đã tồn tại, ngược lại là False.
    """
    stmt = select(Permission).where(
        func.lower(Permission.permission_name) == permission_name.strip().lower()
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


# tạo quyền hạn mới
async def create_new_permission(
    db: AsyncSession, permission_name: str, description: Optional[str]
) -> Permission:
    """
    Tạo mới một quyền hạn trong cơ sở dữ liệu.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        permission_name: Tên mã quyền hạn cần tạo mới.
        description: Mô tả chi tiết về quyền hạn.

    Returns:
        Đối tượng quyền hạn vừa được lưu trong cơ sở dữ liệu.
    """
    permission = Permission(
        permission_name=permission_name,
        description=description,
    )
    db.add(permission)
    await db.commit()
    await db.refresh(permission)
    return permission


# cập nhật thông tin quyền hạn
async def update_permission(
    db: AsyncSession,
    permission_id: int,
    permission_name: str,
    description: Optional[str],
) -> Optional[Permission]:
    """
    Cập nhật tên và mô tả quyền hạn theo mã định danh.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        permission_id: Mã định danh của quyền hạn cần cập nhật.
        permission_name: Tên mã quyền hạn mới sau chuẩn hóa.
        description: Mô tả mới của quyền hạn.

    Returns:
        Đối tượng quyền hạn sau khi cập nhật hoặc None nếu không tìm thấy.
    """
    stmt = (
        update(Permission)
        .where(Permission.permission_id == permission_id)
        .values(permission_name=permission_name, description=description)
    )
    await db.execute(stmt)
    await db.commit()
    return await get_permission_by_id(db, permission_id)


# kiểm tra có vai trò đang hoạt động nào sử dụng quyền hạn này hay không
async def has_roles_with_permission(db: AsyncSession, permission_id: int) -> bool:
    """
    Kiểm tra xem có vai trò đang hoạt động nào được gán quyền hạn này hay không.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        permission_id: Mã định danh của quyền hạn cần kiểm tra.

    Returns:
        True nếu có ít nhất một vai trò đang hoạt động sử dụng quyền hạn, ngược lại là False.
    """
    stmt = (
        select(RolePermission.role_id)
        .join(Role, Role.role_id == RolePermission.role_id)
        .where(
            RolePermission.permission_id == permission_id,
            Role.is_active.is_(True),
        )
        .limit(1)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


# cập nhật trạng thái hoạt động của quyền hạn
async def set_permission_active(
    db: AsyncSession, permission_id: int, is_active: bool
) -> Optional[Permission]:
    """
    Cập nhật trạng thái hoạt động của quyền hạn phục vụ xóa mềm hoặc khôi phục.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        permission_id: Mã định danh của quyền hạn cần cập nhật trạng thái.
        is_active: Trạng thái hoạt động mới của quyền hạn.

    Returns:
        Đối tượng quyền hạn sau khi cập nhật hoặc None nếu không tìm thấy.
    """
    stmt = (
        update(Permission)
        .where(Permission.permission_id == permission_id)
        .values(is_active=is_active)
    )
    await db.execute(stmt)
    await db.commit()
    return await get_permission_by_id(db, permission_id)
