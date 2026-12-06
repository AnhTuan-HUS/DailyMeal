import re
from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional

from app.repositories import permission_repo
from app.schemas.role_permission import PermissionCreate, PermissionOut, PermissionUpdate
from app.services.role_service import _require_admin


# chuẩn hóa và kiểm tra hợp lệ tên quyền hạn
def validate_permission_name(permission_name: str) -> str:
    """
    Chuẩn hóa chữ thường và kiểm tra định dạng hợp lệ của mã quyền hạn.

    Args:
        permission_name: Chuỗi mã quyền hạn đầu vào do người dùng cung cấp.

    Returns:
        Chuỗi mã quyền hạn đã được chuẩn hóa theo quy chuẩn chữ thường nối gạch dưới.
    """
    cleaned = permission_name.strip().lower()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tên quyền hạn không được để trống!",
        )
    if len(cleaned) > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tên quyền hạn không được vượt quá 100 ký tự!",
        )
    if not re.fullmatch(r"[a-z][a-z0-9_]*", cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tên quyền hạn chỉ được chứa chữ cái, số, dấu gạch dưới và phải bắt đầu bằng chữ cái!",
        )
    return cleaned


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


# tạo quyền hạn mới
async def create_permission(
    db: AsyncSession, token: str, payload: PermissionCreate
) -> PermissionOut:
    """
    Tạo một quyền hạn mới trong hệ thống dành cho quản trị viên.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        token: Chuỗi JWT access token của người dùng hiện tại.
        payload: Dữ liệu đầu vào chứa mã quyền hạn và mô tả cần tạo mới.

    Returns:
        Đối tượng quyền hạn vừa được tạo thành công.
    """
    await _require_admin(db, token)

    cleaned_name = validate_permission_name(payload.permission_name)
    if await permission_repo.check_permission_exists(db, cleaned_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Quyền hạn đã tồn tại!",
        )

    return await permission_repo.create_new_permission(
        db, cleaned_name, payload.description
    )


# cập nhật thông tin quyền hạn
async def update_permission(
    db: AsyncSession, token: str, permission_id: int, payload: PermissionUpdate
) -> PermissionOut:
    """
    Cập nhật mã quyền hạn hoặc mô tả của một quyền hạn dành cho quản trị viên.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        token: Chuỗi JWT access token của người dùng hiện tại.
        permission_id: Mã định danh của quyền hạn cần cập nhật.
        payload: Dữ liệu cập nhật gồm mã quyền hạn mới và mô tả mới.

    Returns:
        Đối tượng quyền hạn sau khi cập nhật thành công.
    """
    await _require_admin(db, token)

    target_permission = await permission_repo.get_permission_by_id(db, permission_id)
    if not target_permission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy quyền hạn!",
        )

    if not target_permission.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quyền hạn đã bị vô hiệu hóa, hãy khôi phục trước khi cập nhật!",
        )

    if "permission_name" in payload.model_fields_set and payload.permission_name is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tên quyền hạn không được để trống!",
        )

    new_name = (
        validate_permission_name(payload.permission_name)
        if payload.permission_name is not None
        else target_permission.permission_name
    )
    new_description = (
        payload.description
        if "description" in payload.model_fields_set
        else target_permission.description
    )

    if (
        new_name == target_permission.permission_name
        and new_description == target_permission.description
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thông tin cập nhật không có thay đổi nào!",
        )

    if new_name != target_permission.permission_name:
        if await permission_repo.check_permission_exists(db, new_name):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Quyền hạn đã tồn tại!",
            )

    return await permission_repo.update_permission(
        db, permission_id, new_name, new_description
    )


# xóa mềm quyền hạn
async def delete_permission(db: AsyncSession, token: str, permission_id: int) -> None:
    """
    Vô hiệu hóa một quyền hạn trong hệ thống bằng cách chuyển trạng thái hoạt động sang False.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        token: Chuỗi JWT access token của người dùng hiện tại.
        permission_id: Mã định danh của quyền hạn cần vô hiệu hóa.
    """
    await _require_admin(db, token)

    target_permission = await permission_repo.get_permission_by_id(db, permission_id)
    if not target_permission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy quyền hạn!",
        )

    if not target_permission.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quyền hạn này đã bị xóa trước đó!",
        )

    if await permission_repo.has_roles_with_permission(db, permission_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa quyền hạn đang được gán cho vai trò!",
        )

    await permission_repo.set_permission_active(db, permission_id, False)


# khôi phục quyền hạn đã xóa mềm
async def rollback_permission(
    db: AsyncSession, token: str, permission_id: int
) -> Optional[PermissionOut]:
    """
    Khôi phục lại một quyền hạn đã bị xóa mềm bằng cách chuyển trạng thái hoạt động sang True.

    Args:
        db: Phiên làm việc cơ sở dữ liệu bất đồng bộ.
        token: Chuỗi JWT access token của người dùng hiện tại.
        permission_id: Mã định danh của quyền hạn cần khôi phục.

    Returns:
        Đối tượng quyền hạn sau khi đã được khôi phục thành công.
    """
    await _require_admin(db, token)

    target_permission = await permission_repo.get_permission_by_id(db, permission_id)
    if not target_permission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy quyền hạn!",
        )

    if target_permission.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quyền hạn này đang hoạt động, không cần khôi phục!",
        )

    return await permission_repo.set_permission_active(db, permission_id, True)
