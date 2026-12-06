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
    summary="Xem danh sÃ¡ch vai trÃ²",
    description="Láº¥y danh sÃ¡ch cÃ¡c vai trÃ² trong há»‡ thá»‘ng dÃ nh cho quáº£n trá»‹ viÃªn",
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
        message="Láº¥y danh sÃ¡ch vai trÃ² thÃ nh cÃ´ng",
        data=list_role,
    )


@router.post(
    "",
    response_model=ResponseEnvelope[RoleOut],
    status_code=status.HTTP_201_CREATED,
    summary="Táº¡o vai trÃ² má»›i",
    description="Táº¡o má»™t vai trÃ² má»›i trong há»‡ thá»‘ng (ADMIN)",
)
async def create_role(
    payload: RoleCreate,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    new_role = await role_service.create_role(db, credentials.credentials, payload)
    return ResponseEnvelope(
        success=True,
        message="Táº¡o vai trÃ² má»›i thÃ nh cÃ´ng",
        data=new_role,
    )


@router.get(
    "/{role_id}",
    response_model=ResponseEnvelope[RoleOut],
    summary="Xem chi tiáº¿t vai trÃ²",
    description="Láº¥y thÃ´ng tin chi tiáº¿t cá»§a má»™t vai trÃ² theo ID",
)
async def get_role(role_id: int):
    # TODO: Truy váº¥n role theo ID tá»« DB
    return ResponseEnvelope(
        success=True,
        message="Láº¥y thÃ´ng tin vai trÃ² thÃ nh cÃ´ng",
        data=RoleOut(
            role_id=role_id, role_name="ROLE_SAMPLE", description="MÃ´ táº£ vai trÃ² máº«u"
        ),
    )


@router.put(
    "/{role_id}",
    response_model=ResponseEnvelope[RoleOut],
    summary="Cáº­p nháº­t vai trÃ²",
    description="Cáº­p nháº­t tÃªn vÃ  mÃ´ táº£ vai trÃ² trong há»‡ thá»‘ng dÃ nh cho quáº£n trá»‹ viÃªn",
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
        message="Cáº­p nháº­t vai trÃ² thÃ nh cÃ´ng",
        data=updated_role,
    )


@router.delete(
    "/{role_id}",
    response_model=ResponseEnvelope[None],
    summary="XÃ³a vai trÃ²",
    description="VÃ´ hiá»‡u hÃ³a má»™t vai trÃ² trong há»‡ thá»‘ng dÃ nh cho quáº£n trá»‹ viÃªn",
)
async def delete_role(
    role_id: int,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    await role_service.delete_role(db, credentials.credentials, role_id)
    return ResponseEnvelope(
        success=True,
        message=f"ÄÃ£ xÃ³a vai trÃ² ID {role_id}",
        data=None,
    )


@router.patch(
    "/{role_id}/rollback",
    response_model=ResponseEnvelope[RoleOut],
    summary="KhÃ´i phá»¥c vai trÃ²",
    description="KhÃ´i phá»¥c láº¡i vai trÃ² Ä‘Ã£ bá»‹ xÃ³a má»m trong há»‡ thá»‘ng dÃ nh cho quáº£n trá»‹ viÃªn",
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
        message="KhÃ´i phá»¥c vai trÃ² thÃ nh cÃ´ng",
        data=restored_role,
    )


@router.get(
    "/{role_id}/permissions",
    response_model=ResponseEnvelope[RoleWithPermissionsOut],
    summary="Xem quyá»n háº¡n cá»§a vai trÃ²",
    description="Láº¥y danh sÃ¡ch cÃ¡c quyá»n háº¡n Ä‘Æ°á»£c gÃ¡n cho má»™t vai trÃ²",
)
async def get_role_permissions(
    role_id: int,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    role_with_permissions = await role_service.get_role_permission(
        db, token=credentials.credentials, role_id=role_id
    )
    return ResponseEnvelope(
        success=True,
        message="Láº¥y danh sÃ¡ch quyá»n háº¡n cá»§a vai trÃ² thÃ nh cÃ´ng",
        data=role_with_permissions,
    )


@router.put(
    "/{role_id}/permissions",
    response_model=ResponseEnvelope[RoleWithPermissionsOut],
    summary="GÃ¡n quyá»n háº¡n cho vai trÃ²",
    description="Cáº­p nháº­t danh sÃ¡ch quyá»n háº¡n cho má»™t vai trÃ²",
)
async def assign_role_permissions(
    role_id: int,
    payload: RolePermissionsAssignRequest,
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    role_with_permissions = await role_service.assign_role_permissions(
        db, token=credentials.credentials, role_id=role_id, payload=payload
    )
    return ResponseEnvelope(
        success=True,
        message="Cáº­p nháº­t danh sÃ¡ch quyá»n háº¡n cho vai trÃ² thÃ nh cÃ´ng",
        data=role_with_permissions,
    )
