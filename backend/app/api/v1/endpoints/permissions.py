from fastapi import APIRouter, Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List

from app.core.database import get_db
from app.schemas.common import ResponseEnvelope
from app.schemas.role_permission import (
    PermissionCreate,
    PermissionUpdate,
    PermissionOut,
)
from app.services import permission_service

router = APIRouter()
security = HTTPBearer()


@router.get(
    "",
    response_model=ResponseEnvelope[List[PermissionOut]],
    summary="Xem danh sách quyền hạn",
    description="Lấy danh mục các quyền hạn có trong hệ thống dành cho quản trị viên",
)
async def list_permissions(
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    permissions = await permission_service.list_permissions(
        db, credentials.credentials, include_inactive=include_inactive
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
    summary="Tạo quyền hạn mới",
    description="Thêm một mã quyền hạn mới vào hệ thống dành cho quản trị viên",
)
async def create_permission(
    payload: PermissionCreate,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    new_permission = await permission_service.create_permission(
        db, credentials.credentials, payload
    )
    return ResponseEnvelope(
        success=True,
        message="Tạo quyền hạn mới thành công",
        data=new_permission,
    )


@router.get(
    "/{permission_id}",
    response_model=ResponseEnvelope[PermissionOut],
    summary="Xem chi tiết quyền hạn",
    description="Lấy thông tin chi tiết của một mã quyền hạn dành cho quản trị viên",
)
async def get_permission(
    permission_id: int,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    permission = await permission_service.get_permission(
        db, credentials.credentials, permission_id
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy chi tiết quyền hạn thành công",
        data=permission,
    )


@router.put(
    "/{permission_id}",
    response_model=ResponseEnvelope[PermissionOut],
    summary="Cập nhật quyền hạn",
    description="Cập nhật tên hoặc mô tả của quyền hạn dành cho quản trị viên",
)
async def update_permission(
    permission_id: int,
    payload: PermissionUpdate,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    updated_permission = await permission_service.update_permission(
        db, credentials.credentials, permission_id, payload
    )
    return ResponseEnvelope(
        success=True,
        message="Cập nhật quyền hạn thành công",
        data=updated_permission,
    )


@router.delete(
    "/{permission_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa quyền hạn",
    description="Vô hiệu hóa một quyền hạn trong hệ thống dành cho quản trị viên",
)
async def delete_permission(
    permission_id: int,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    await permission_service.delete_permission(
        db, credentials.credentials, permission_id
    )
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa quyền hạn ID {permission_id}",
        data=None,
    )


@router.patch(
    "/{permission_id}/rollback",
    response_model=ResponseEnvelope[PermissionOut],
    summary="Khôi phục quyền hạn",
    description="Khôi phục lại quyền hạn đã bị xóa mềm trong hệ thống dành cho quản trị viên",
)
async def rollback_permission(
    permission_id: int,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    restored_permission = await permission_service.rollback_permission(
        db, credentials.credentials, permission_id
    )
    return ResponseEnvelope(
        success=True,
        message="Khôi phục quyền hạn thành công",
        data=restored_permission,
    )
