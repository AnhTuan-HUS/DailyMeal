from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List

from app.api.deps import require_roles
from app.core.database import get_db
from app.schemas.common import ResponseEnvelope
from app.schemas.role_permission import (
    PermissionCreate,
    PermissionUpdate,
    PermissionOut,
)
from app.services import permission_service

router = APIRouter()


@router.get(
    "",
    response_model=ResponseEnvelope[List[PermissionOut]],
    dependencies=[Depends(require_roles("ADMIN"))],
    summary="Xem danh sách quyền hạn",
    description="Lấy danh mục các quyền hạn có trong hệ thống dành cho quản trị viên",
)
async def list_permissions(
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db),
):
    permissions = await permission_service.list_permissions(
        db, include_inactive=include_inactive
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách quyền hạn thành công",
        data=permissions,
    )


@router.post(
    "",
    response_model=ResponseEnvelope[PermissionOut],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("ADMIN"))],
    summary="Tạo quyền hạn mới",
    description="Thêm một mã quyền hạn mới vào hệ thống dành cho quản trị viên",
)
async def create_permission(
    payload: PermissionCreate,
    db: AsyncSession = Depends(get_db),
):
    new_permission = await permission_service.create_permission(
        db, payload
    )
    return ResponseEnvelope(
        success=True,
        message="Tạo quyền hạn mới thành công",
        data=new_permission,
    )


@router.get(
    "/{permission_id}",
    response_model=ResponseEnvelope[PermissionOut],
    dependencies=[Depends(require_roles("ADMIN"))],
    summary="Xem chi tiết quyền hạn",
    description="Lấy thông tin chi tiết của một mã quyền hạn dành cho quản trị viên",
)
async def get_permission(
    permission_id: int,
    db: AsyncSession = Depends(get_db),
):
    permission = await permission_service.get_permission(
        db, permission_id
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy chi tiết quyền hạn thành công",
        data=permission,
    )


@router.put(
    "/{permission_id}",
    response_model=ResponseEnvelope[PermissionOut],
    dependencies=[Depends(require_roles("ADMIN"))],
    summary="Cập nhật quyền hạn",
    description="Cập nhật tên hoặc mô tả của quyền hạn dành cho quản trị viên",
)
async def update_permission(
    permission_id: int,
    payload: PermissionUpdate,
    db: AsyncSession = Depends(get_db),
):
    updated_permission = await permission_service.update_permission(
        db, permission_id, payload
    )
    return ResponseEnvelope(
        success=True,
        message="Cập nhật quyền hạn thành công",
        data=updated_permission,
    )


@router.delete(
    "/{permission_id}",
    response_model=ResponseEnvelope[None],
    dependencies=[Depends(require_roles("ADMIN"))],
    summary="Xóa quyền hạn",
    description="Vô hiệu hóa một quyền hạn trong hệ thống dành cho quản trị viên",
)
async def delete_permission(
    permission_id: int,
    db: AsyncSession = Depends(get_db),
):
    await permission_service.delete_permission(
        db, permission_id
    )
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa quyền hạn ID {permission_id}",
        data=None,
    )


@router.patch(
    "/{permission_id}/rollback",
    response_model=ResponseEnvelope[PermissionOut],
    dependencies=[Depends(require_roles("ADMIN"))],
    summary="Khôi phục quyền hạn",
    description="Khôi phục lại quyền hạn đã bị xóa mềm trong hệ thống dành cho quản trị viên",
)
async def rollback_permission(
    permission_id: int,
    db: AsyncSession = Depends(get_db),
):
    restored_permission = await permission_service.rollback_permission(
        db, permission_id
    )
    return ResponseEnvelope(
        success=True,
        message="Khôi phục quyền hạn thành công",
        data=restored_permission,
    )
