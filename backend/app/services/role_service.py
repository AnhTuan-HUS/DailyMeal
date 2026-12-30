from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import permission_repo, role_repo

from typing import List, Optional

from app.schemas.role_permission import (
    PermissionOut,
    RoleCreate,
    RoleOut,
    RolePermissionsAssignRequest,
    RoleUpdate,
    RoleWithPermissionsOut,
)


# lay list cac role
async def list_role(
    db: AsyncSession, include_inactive: bool = False
) -> List[RoleOut]:
    """
    Lấy danh sách vai trò trong hệ thống dành cho quản trị viên.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        include_inactive: Cờ cho phép hiển thị cả vai trò đã vô hiệu hóa.

    Returns:
        Danh sách các vai trò hiện có trong cơ sở dữ liệu.
    """
    # lấy list các role
    role_list = await role_repo.get_list_role(db, include_inactive=include_inactive)

    return role_list


# lấy chi tiết role theo ID
async def get_role_by_id(db: AsyncSession, role_id: int) -> RoleOut:
    """Lấy thông tin chi tiết một vai trò theo ID từ CSDL."""
    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy vai trò",
        )
    return RoleOut.model_validate(target_role)


# tạo 1 role mới
async def create_role(
    db: AsyncSession, payload: RoleCreate
) -> Optional[RoleOut]:
    """
    Tạo một vai trò mới trong hệ thống dành cho quản trị viên.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        payload: Dữ liệu đầu vào chứa tên và mô tả vai trò cần tạo.

    Returns:
        Đối tượng vai trò vừa được tạo mới.
    """
    # kiểm tra trùng tên role hay k
    if await role_repo.check_role_exits(db, payload.role_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Role đã tồn tại!",
        )

    # create new role
    new_role = await role_repo.create_new_role(db, payload.role_name, payload.description)

    return new_role


# cập nhật thông tin role
async def update_role(
    db: AsyncSession, role_id: int, payload: RoleUpdate
) -> Optional[RoleOut]:
    """
    Cập nhật tên và mô tả vai trò dành cho quản trị viên.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần cập nhật.
        payload: Dữ liệu cập nhật gồm tên vai trò và mô tả mới.

    Returns:
        Đối tượng vai trò sau khi cập nhật thành công.
    """
    # kiểm tra role_id có tồn tại hay không
    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy vai trò!",
        )

    if not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vai trò đã bị vô hiệu hóa, hãy khôi phục trước khi cập nhật!",
        )

    if "role_name" in payload.model_fields_set and payload.role_name is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tên vai trò không được để trống!",
        )

    new_name = payload.role_name if payload.role_name is not None else target_role.role_name
    new_description = (
        payload.description
        if "description" in payload.model_fields_set
        else target_role.description
    )

    # kiểm tra dữ liệu mới có khác dữ liệu cũ hay không
    if new_name == target_role.role_name and new_description == target_role.description:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thông tin cập nhật không có thay đổi nào!",
        )

    # nếu đổi tên role thì không cho đổi ADMIN / GENERAL_USER và phải check trùng tên
    if new_name != target_role.role_name:
        if target_role.role_name.upper() in ("ADMIN", "GENERAL_USER"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Không thể đổi tên vai trò {target_role.role_name.upper()}!",
            )
        if await role_repo.check_role_exits(db, new_name):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Role đã tồn tại!",
            )

    return await role_repo.update_role(db, role_id, new_name, new_description)


# xóa mềm role
async def delete_role(db: AsyncSession, role_id: int) -> None:
    """
    Vô hiệu hóa một vai trò trong hệ thống bằng cách chuyển trạng thái hoạt động sang False.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần vô hiệu hóa.
    """
    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy vai trò!",
        )

    if target_role.role_name.upper() in ("ADMIN", "GENERAL_USER"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể xóa vai trò mặc định của hệ thống!",
        )

    if not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vai trò này đã bị xóa trước đó!",
        )

    if await role_repo.has_users_with_role(db, role_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa vai trò đang được sử dụng bởi người dùng!",
        )

    await role_repo.set_role_active(db, role_id, False)


# khôi phục role đã xóa mềm
async def rollback_role(
    db: AsyncSession, role_id: int
) -> Optional[RoleOut]:
    """
    Khôi phục lại một vai trò đã bị xóa mềm bằng cách chuyển trạng thái hoạt động sang True.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần khôi phục.

    Returns:
        Đối tượng vai trò sau khi đã được khôi phục thành công.
    """
    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy vai trò!",
        )

    if target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vai trò này đang hoạt động, không cần khôi phục!",
        )

    return await role_repo.set_role_active(db, role_id, True)


# lấy danh sách quyền hạn của một vai trò
async def get_role_permission(
    db: AsyncSession, role_id: int
) -> RoleWithPermissionsOut:
    """
    Lấy thông tin vai trò và danh sách quyền hạn đang hoạt động của vai trò đó (ADMIN).

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        role_id: Mã định danh của vai trò cần xem quyền hạn.

    Returns:
        Đối tượng RoleWithPermissionsOut gồm thông tin vai trò và danh sách quyền.
    """
    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role or not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy vai trò!",
        )

    permissions = await role_repo.get_permission_by_role_id(db, role_id)
    return RoleWithPermissionsOut(
        role_id=target_role.role_id,
        role_name=target_role.role_name,
        description=target_role.description,
        is_active=target_role.is_active,
        permissions=[PermissionOut.model_validate(p) for p in permissions],
    )


# gán đồng loạt quyền hạn cho một vai trò (ghi đè trong 1 transaction)
async def assign_role_permissions(
    db: AsyncSession,
    role_id: int,
    payload: RolePermissionsAssignRequest,
) -> RoleWithPermissionsOut:
    """
    Gán đồng loạt danh sách permission_id cho một vai trò (ADMIN).
    """
    if role_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="role_id phải lớn hơn 0!",
        )

    if not payload.permission_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Danh sách permission_ids không được để trống!",
        )

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role or not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy vai trò!",
        )

    unique_ids = list(dict.fromkeys(payload.permission_ids))
    if any(pid <= 0 for pid in unique_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mỗi permission_id phải lớn hơn 0!",
        )

    active_ids = await role_repo.get_active_permission_ids(db, unique_ids)
    invalid_ids = [pid for pid in unique_ids if pid not in active_ids]
    if invalid_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Các permission_id không tồn tại hoặc đã bị vô hiệu hóa: {invalid_ids}",
        )

    await role_repo.replace_role_permissions(db, role_id, unique_ids)
    permissions = await role_repo.get_permission_by_role_id(db, role_id)

    return RoleWithPermissionsOut(
        role_id=target_role.role_id,
        role_name=target_role.role_name,
        description=target_role.description,
        is_active=target_role.is_active,
        permissions=[PermissionOut.model_validate(p) for p in permissions],
    )


# gỡ một quyền hạn cụ thể khỏi vai trò
async def remove_role_permission(
    db: AsyncSession,
    role_id: int,
    permission_id: int,
) -> None:
    """
    Gỡ một quyền hạn cụ thể khỏi một vai trò (ADMIN).
    """
    if role_id <= 0 or permission_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="role_id và permission_id phải lớn hơn 0!",
        )

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role or not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy vai trò!",
        )

    target_permission = await permission_repo.get_permission_by_id(db, permission_id)
    if not target_permission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy quyền hạn!",
        )

    removed = await role_repo.remove_role_permission(db, role_id, permission_id)
    if not removed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quyền hạn này chưa được gán cho vai trò!",
        )