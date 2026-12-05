from fastapi import APIRouter, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List


from app.schemas.common import ResponseEnvelope
from app.schemas.role_permission import (
    RoleCreate,
    RoleUpdate,
    RoleOut,
    RoleWithPermissionsOut,
    RolePermissionsAssignRequest,
    PermissionOut,
)
from app.services import role_service

from app.core.database import get_db

router = APIRouter()
security = HTTPBearer()


@router.get(
    "",
    response_model=ResponseEnvelope[List[RoleOut]],
    summary="Xem danh sách vai trò",
    description="Lấy danh sách các vai trò trong hệ thống dành cho quản trị viên",
)
async def list_role(
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    list_role = await role_service.list_role(
        db, credentials.credentials, include_inactive=include_inactive
    )

    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách vai trò thành công",
        data=list_role,
    )


@router.post(
    "",
    response_model=ResponseEnvelope[RoleOut],
    status_code=status.HTTP_201_CREATED,
    summary="Tạo vai trò mới",
    description="Tạo một vai trò mới trong hệ thống (ADMIN)",
)
async def create_role(
    payload: RoleCreate,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    new_role = await role_service.create_role(db, credentials.credentials, payload)
    return ResponseEnvelope(
        success=True,
        message="Tạo vai trò mới thành công",
        data=new_role,
    )


@router.get(
    "/{role_id}",
    response_model=ResponseEnvelope[RoleOut],
    summary="Xem chi tiết vai trò",
    description="Lấy thông tin chi tiết của một vai trò theo ID",
)
async def get_role(role_id: int):
    # TODO: Truy vấn role theo ID từ DB
    return ResponseEnvelope(
        success=True,
        message="Lấy thông tin vai trò thành công",
        data=RoleOut(
            role_id=role_id, role_name="ROLE_SAMPLE", description="Mô tả vai trò mẫu"
        ),
    )


@router.put(
    "/{role_id}",
    response_model=ResponseEnvelope[RoleOut],
    summary="Cập nhật vai trò",
    description="Cập nhật tên và mô tả vai trò trong hệ thống dành cho quản trị viên",
)
async def update_role(
    role_id: int,
    payload: RoleUpdate,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    updated_role = await role_service.update_role(
        db, credentials.credentials, role_id, payload
    )
    return ResponseEnvelope(
        success=True,
        message="Cập nhật vai trò thành công",
        data=updated_role,
    )


@router.delete(
    "/{role_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa vai trò",
    description="Vô hiệu hóa một vai trò trong hệ thống dành cho quản trị viên",
)
async def delete_role(
    role_id: int,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    await role_service.delete_role(db, credentials.credentials, role_id)
    return ResponseEnvelope(
        success=True,
        message=f"Đã xóa vai trò ID {role_id}",
        data=None,
    )


@router.patch(
    "/{role_id}/rollback",
    response_model=ResponseEnvelope[RoleOut],
    summary="Khôi phục vai trò",
    description="Khôi phục lại vai trò đã bị xóa mềm trong hệ thống dành cho quản trị viên",
)
async def rollback_role(
    role_id: int,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    restored_role = await role_service.rollback_role(
        db, credentials.credentials, role_id
    )
    return ResponseEnvelope(
        success=True,
        message="Khôi phục vai trò thành công",
        data=restored_role,
    )


@router.get(
    "/{role_id}/permissions",
    response_model=ResponseEnvelope[RoleWithPermissionsOut],
    summary="Xem quyền hạn của vai trò",
    description="Lấy danh sách các quyền hạn được gán cho một vai trò",
)
async def get_role_permissions(role_id: int):
    # TODO: Truy vấn quan hệ ROLE_PERMISSION từ DB
    return ResponseEnvelope(
        success=True,
        message="Lấy danh sách quyền hạn của vai trò thành công",
        data=RoleWithPermissionsOut(
            role_id=role_id,
            role_name="ADMIN",
            description="Quản trị viên",
            permissions=[
                PermissionOut(
                    permission_id=1,
                    permission_name="MANAGE_ALL",
                    description="Toàn quyền hệ thống",
                )
            ],
        ),
    )


@router.put(
    "/{role_id}/permissions",
    response_model=ResponseEnvelope[RoleWithPermissionsOut],
    summary="Gán quyền hạn cho vai trò",
    description="Cập nhật danh sách quyền hạn cho một vai trò",
)
async def assign_role_permissions(role_id: int, payload: RolePermissionsAssignRequest):
    # TODO: Cập nhật các bản ghi trong ROLE_PERMISSION
    return ResponseEnvelope(
        success=True,
        message="Cập nhật danh sách quyền hạn cho vai trò thành công",
        data=RoleWithPermissionsOut(
            role_id=role_id,
            role_name="ROLE_UPDATED",
            description=None,
            permissions=[
                PermissionOut(
                    permission_id=pid, permission_name=f"PERM_{pid}", description=None
                )
                for pid in payload.permission_ids
            ],
        ),
    )
