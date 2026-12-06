from fastapi import HTTPException
from sqlalchemy import delete, func, insert, text, update, select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, List

from app.models import Permission, Role, RolePermission, User, Permission


# lay role tuwf role_id
async def get_role_by_id(db: AsyncSession, role_id: int) -> Optional[Role]:
    """
    Lay Role tu role id

    Args:
        db (AsyncSession): Phien lam viec db
        role_id (int): id cua role

    Returns:
        Optional[Role]: _description_
    """

    stmt = select(Role).where(Role.role_id == role_id)

    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_list_role(db: AsyncSession, include_inactive: bool = False) -> List[Role]:
    """
    Lấy danh sách vai trò trong cơ sở dữ liệu.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        include_inactive: Cờ cho phép lấy cả vai trò đã vô hiệu hóa.

    Returns:
        Danh sách các vai trò phù hợp với điều kiện lọc.
    """
    stmt = select(Role)
    if not include_inactive:
        stmt = stmt.where(Role.is_active.is_(True))
    stmt = stmt.order_by(Role.role_id)
    result = await db.execute(stmt)

    return result.scalars().all()

# check role đã tồn tại hay chưa
async def check_role_exits(db: AsyncSession, role_name: str) -> bool:
    stmt = select(Role).where(func.upper(Role.role_name) == role_name.strip().upper())
    result = await db.execute(stmt)

    return result.scalar_one_or_none() is not None

# create new role
async def create_new_role(db: AsyncSession, role_name: str, description: Optional[str]) -> Role:
    """
    Tạo mới một vai trò trong cơ sở dữ liệu.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_name: Tên vai trò cần tạo mới.
        description: Mô tả chi tiết về vai trò.

    Returns:
        Đối tượng vai trò vừa được tạo trong cơ sở dữ liệu.
    """
    role = Role(
        role_name=role_name,
        description=description,
    )

    db.add(role)

    await db.commit()
    await db.refresh(role)
    return role


# cập nhật thông tin role
async def update_role(
    db: AsyncSession,
    role_id: int,
    role_name: str,
    description: Optional[str],
) -> Optional[Role]:
    """
    Cập nhật tên và mô tả vai trò theo role_id.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần cập nhật.
        role_name: Tên vai trò mới.
        description: Mô tả mới của vai trò.

    Returns:
        Đối tượng vai trò sau khi cập nhật hoặc None nếu không tìm thấy.
    """
    stmt = (
        update(Role)
        .where(Role.role_id == role_id)
        .values(role_name=role_name, description=description)
    )
    await db.execute(stmt)
    await db.commit()
    return await get_role_by_id(db, role_id)


# kiểm tra có user nào đang sử dụng role này hay không
async def has_users_with_role(db: AsyncSession, role_id: int) -> bool:
    """
    Kiểm tra xem có người dùng nào đang được gán vai trò này hay không.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần kiểm tra.

    Returns:
        True nếu có ít nhất một người dùng đang sử dụng vai trò, ngược lại là False.
    """
    stmt = select(User.user_id).where(User.role_id == role_id).limit(1)
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


# cập nhật trạng thái hoạt động của role
async def set_role_active(
    db: AsyncSession, role_id: int, is_active: bool
) -> Optional[Role]:
    """
    Cập nhật trạng thái hoạt động của vai trò phục vụ xóa mềm hoặc khôi phục.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần cập nhật trạng thái.
        is_active: Trạng thái hoạt động mới của vai trò.

    Returns:
        Đối tượng vai trò sau khi cập nhật hoặc None nếu không tìm thấy.
    """
    stmt = update(Role).where(Role.role_id == role_id).values(is_active=is_active)
    await db.execute(stmt)
    await db.commit()
    return await get_role_by_id(db, role_id)

# lay permission qua role id
async def get_permission_by_role_id(db: AsyncSession, role_id: int) -> List[Permission]:
    """
    Lấy danh sách các quyền hạn đang hoạt động được gán cho một vai trò.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần lấy quyền hạn.

    Returns:
        Danh sách các đối tượng Permission đang hoạt động của vai trò.
    """
    stmt = (
        select(Permission)
        .join(RolePermission, RolePermission.permission_id == Permission.permission_id)
        .where(
            RolePermission.role_id == role_id,
            Permission.is_active.is_(True),
        )
        .order_by(Permission.permission_id.asc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_active_permission_ids(
    db: AsyncSession, permission_ids: List[int]
) -> set[int]:
    """
    Lấy tập hợp các permission_id tồn tại và đang hoạt động (is_active=True).
    """
    if not permission_ids:
        return set()
    stmt = select(Permission.permission_id).where(
        Permission.permission_id.in_(permission_ids),
        Permission.is_active.is_(True),
    )
    result = await db.execute(stmt)
    return set(result.scalars().all())


async def replace_role_permissions(
    db: AsyncSession, role_id: int, permission_ids: List[int]
) -> None:
    """
    Xóa toàn bộ quyền cũ của role_id và gán danh sách permission_ids mới trong 1 transaction.
    """
    await db.execute(
        delete(RolePermission).where(RolePermission.role_id == role_id)
    )
    await db.flush()
    for pid in permission_ids:
        db.add(RolePermission(role_id=role_id, permission_id=pid))
    await db.commit()


async def remove_role_permission(
    db: AsyncSession, role_id: int, permission_id: int
) -> bool:
    """
    Gỡ một quyền hạn cụ thể khỏi vai trò trong bảng role_permission.
    Trả về True nếu có bản ghi bị xóa, False nếu không tìm thấy.
    """
    result = await db.execute(
        delete(RolePermission).where(
            RolePermission.role_id == role_id,
            RolePermission.permission_id == permission_id,
        )
    )
    await db.commit()
    return (result.rowcount or 0) > 0