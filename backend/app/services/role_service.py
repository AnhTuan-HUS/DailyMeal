from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.services import user_service
from app.repositories import role_repo

from typing import List, Optional

from app.models import Role
from app.schemas.role_permission import (
    PermissionOut,
    RoleCreate,
    RoleOut,
    RolePermissionsAssignRequest,
    RoleUpdate,
    RoleWithPermissionsOut,
)


async def _require_admin(db: AsyncSession, token: str) -> Role:
    """
    XÃ¡c thá»±c ngÆ°á»i dÃ¹ng tá»« token vÃ  kiá»ƒm tra quyá»n quáº£n trá»‹ viÃªn.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        token: Chuá»—i JWT access token cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.

    Returns:
        Äá»‘i tÆ°á»£ng vai trÃ² quáº£n trá»‹ viÃªn cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.
    """
    current_user = await user_service.get_current_user(db, token)
    role = await role_repo.get_role_by_id(db, current_user.role_id)
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y quyá»n cá»§a ngÆ°á»i dÃ¹ng!",
        )

    if not role.is_active or role.role_name.upper() != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="NgÆ°á»i dÃ¹ng khÃ´ng cÃ³ quyá»n admin!",
        )

    return role


# lay list cac role
async def list_role(
    db: AsyncSession, token: str, include_inactive: bool = False
) -> List[RoleOut]:
    """
    Láº¥y danh sÃ¡ch vai trÃ² trong há»‡ thá»‘ng dÃ nh cho quáº£n trá»‹ viÃªn.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        token: Chuá»—i JWT access token cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.
        include_inactive: Cá» cho phÃ©p hiá»ƒn thá»‹ cáº£ vai trÃ² Ä‘Ã£ vÃ´ hiá»‡u hÃ³a.

    Returns:
        Danh sÃ¡ch cÃ¡c vai trÃ² hiá»‡n cÃ³ trong cÆ¡ sá»Ÿ dá»¯ liá»‡u.
    """
    await _require_admin(db, token)

    # láº¥y list cÃ¡c role
    role_list = await role_repo.get_list_role(db, include_inactive=include_inactive)

    return role_list


# táº¡o 1 role má»›i
async def create_role(db: AsyncSession, token: str, payload: RoleCreate) -> Optional[RoleOut]:
    """
    Táº¡o má»™t vai trÃ² má»›i trong há»‡ thá»‘ng dÃ nh cho quáº£n trá»‹ viÃªn.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        token: Chuá»—i JWT access token cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.
        payload: Dá»¯ liá»‡u Ä‘áº§u vÃ o chá»©a tÃªn vÃ  mÃ´ táº£ vai trÃ² cáº§n táº¡o.

    Returns:
        Äá»‘i tÆ°á»£ng vai trÃ² vá»«a Ä‘Æ°á»£c táº¡o má»›i.
    """
    await _require_admin(db, token)

    # kiá»ƒm tra trÃ¹ng tÃªn role hay k
    if await role_repo.check_role_exits(db, payload.role_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Role Ä‘Ã£ tá»“n táº¡i!",
        )

    # create new role
    new_role = await role_repo.create_new_role(db, payload.role_name, payload.description)

    return new_role


# cáº­p nháº­t thÃ´ng tin role
async def update_role(
    db: AsyncSession, token: str, role_id: int, payload: RoleUpdate
) -> Optional[RoleOut]:
    """
    Cáº­p nháº­t tÃªn vÃ  mÃ´ táº£ vai trÃ² dÃ nh cho quáº£n trá»‹ viÃªn.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        token: Chuá»—i JWT access token cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n cáº­p nháº­t.
        payload: Dá»¯ liá»‡u cáº­p nháº­t gá»“m tÃªn vai trÃ² vÃ  mÃ´ táº£ má»›i.

    Returns:
        Äá»‘i tÆ°á»£ng vai trÃ² sau khi cáº­p nháº­t thÃ nh cÃ´ng.
    """
    await _require_admin(db, token)

    # kiá»ƒm tra role_id cÃ³ tá»“n táº¡i hay khÃ´ng
    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y vai trÃ²!",
        )

    if not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vai trÃ² Ä‘Ã£ bá»‹ vÃ´ hiá»‡u hÃ³a, hÃ£y khÃ´i phá»¥c trÆ°á»›c khi cáº­p nháº­t!",
        )

    if "role_name" in payload.model_fields_set and payload.role_name is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="TÃªn vai trÃ² khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng!",
        )

    new_name = payload.role_name if payload.role_name is not None else target_role.role_name
    new_description = (
        payload.description
        if "description" in payload.model_fields_set
        else target_role.description
    )

    # kiá»ƒm tra dá»¯ liá»‡u má»›i cÃ³ khÃ¡c dá»¯ liá»‡u cÅ© hay khÃ´ng
    if new_name == target_role.role_name and new_description == target_role.description:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="ThÃ´ng tin cáº­p nháº­t khÃ´ng cÃ³ thay Ä‘á»•i nÃ o!",
        )

    # náº¿u Ä‘á»•i tÃªn role thÃ¬ khÃ´ng cho Ä‘á»•i ADMIN / GENERAL_USER vÃ  pháº£i check trÃ¹ng tÃªn
    if new_name != target_role.role_name:
        if target_role.role_name.upper() in ("ADMIN", "GENERAL_USER"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"KhÃ´ng thá»ƒ Ä‘á»•i tÃªn vai trÃ² {target_role.role_name.upper()}!",
            )
        if await role_repo.check_role_exits(db, new_name):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Role Ä‘Ã£ tá»“n táº¡i!",
            )

    return await role_repo.update_role(db, role_id, new_name, new_description)


# xÃ³a má»m role
async def delete_role(db: AsyncSession, token: str, role_id: int) -> None:
    """
    VÃ´ hiá»‡u hÃ³a má»™t vai trÃ² trong há»‡ thá»‘ng báº±ng cÃ¡ch chuyá»ƒn tráº¡ng thÃ¡i hoáº¡t Ä‘á»™ng sang False.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        token: Chuá»—i JWT access token cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n vÃ´ hiá»‡u hÃ³a.
    """
    await _require_admin(db, token)

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y vai trÃ²!",
        )

    if target_role.role_name.upper() in ("ADMIN", "GENERAL_USER"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="KhÃ´ng thá»ƒ xÃ³a vai trÃ² máº·c Ä‘á»‹nh cá»§a há»‡ thá»‘ng!",
        )

    if not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vai trÃ² nÃ y Ä‘Ã£ bá»‹ xÃ³a trÆ°á»›c Ä‘Ã³!",
        )

    if await role_repo.has_users_with_role(db, role_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="KhÃ´ng thá»ƒ xÃ³a vai trÃ² Ä‘ang Ä‘Æ°á»£c sá»­ dá»¥ng bá»Ÿi ngÆ°á»i dÃ¹ng!",
        )

    await role_repo.set_role_active(db, role_id, False)


# khÃ´i phá»¥c role Ä‘Ã£ xÃ³a má»m
async def rollback_role(db: AsyncSession, token: str, role_id: int) -> Optional[RoleOut]:
    """
    KhÃ´i phá»¥c láº¡i má»™t vai trÃ² Ä‘Ã£ bá»‹ xÃ³a má»m báº±ng cÃ¡ch chuyá»ƒn tráº¡ng thÃ¡i hoáº¡t Ä‘á»™ng sang True.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        token: Chuá»—i JWT access token cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n khÃ´i phá»¥c.

    Returns:
        Äá»‘i tÆ°á»£ng vai trÃ² sau khi Ä‘Ã£ Ä‘Æ°á»£c khÃ´i phá»¥c thÃ nh cÃ´ng.
    """
    await _require_admin(db, token)

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y vai trÃ²!",
        )

    if target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vai trÃ² nÃ y Ä‘ang hoáº¡t Ä‘á»™ng, khÃ´ng cáº§n khÃ´i phá»¥c!",
        )

    return await role_repo.set_role_active(db, role_id, True)


# láº¥y danh sÃ¡ch quyá»n háº¡n cá»§a má»™t vai trÃ²
async def get_role_permission(
    db: AsyncSession, token: str, role_id: int
) -> RoleWithPermissionsOut:
    """
    Láº¥y thÃ´ng tin vai trÃ² vÃ  danh sÃ¡ch quyá»n háº¡n Ä‘ang hoáº¡t Ä‘á»™ng cá»§a vai trÃ² Ä‘Ã³ (ADMIN).

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        token: Chuá»—i JWT access token cá»§a ngÆ°á»i dÃ¹ng hiá»‡n táº¡i.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n xem quyá»n háº¡n.

    Returns:
        Äá»‘i tÆ°á»£ng RoleWithPermissionsOut gá»“m thÃ´ng tin vai trÃ² vÃ  danh sÃ¡ch quyá»n.
    """
    await _require_admin(db, token)

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role or not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y vai trÃ²!",
        )

    permissions = await role_repo.get_permission_by_role_id(db, role_id)
    return RoleWithPermissionsOut(
        role_id=target_role.role_id,
        role_name=target_role.role_name,
        description=target_role.description,
        is_active=target_role.is_active,
        permissions=[PermissionOut.model_validate(p) for p in permissions],
    )


# gá»¡ má»™t quyá»n háº¡n cá»¥ thá»ƒ khá»i vai trÃ²
async def remove_role_permission(
    db: AsyncSession,
    token: str,
    role_id: int,
    permission_id: int,
) -> None:
    """
    Gá»¡ má»™t quyá»n háº¡n cá»¥ thá»ƒ khá»i má»™t vai trÃ² (ADMIN).
    """
    await _require_admin(db, token)

    if role_id <= 0 or permission_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="role_id vÃ  permission_id pháº£i lá»›n hÆ¡n 0!",
        )

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role or not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y vai trÃ²!",
        )

    target_permission = await permission_repo.get_permission_by_id(db, permission_id)
    if not target_permission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y quyá»n háº¡n!",
        )

    removed = await role_repo.remove_role_permission(db, role_id, permission_id)
    if not removed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quyá»n háº¡n nÃ y chÆ°a Ä‘Æ°á»£c gÃ¡n cho vai trÃ²!",
        )


# gÃ¡n Ä‘á»“ng loáº¡t quyá»n háº¡n cho má»™t vai trÃ² (ghi Ä‘Ã¨ trong 1 transaction)
async def assign_role_permissions(
    db: AsyncSession,
    token: str,
    role_id: int,
    payload: RolePermissionsAssignRequest,
) -> RoleWithPermissionsOut:
    """
    GÃ¡n Ä‘á»“ng loáº¡t danh sÃ¡ch permission_id cho má»™t vai trÃ² (ADMIN).
    """
    await _require_admin(db, token)

    if role_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="role_id pháº£i lá»›n hÆ¡n 0!",
        )

    if not payload.permission_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Danh sÃ¡ch permission_ids khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng!",
        )

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role or not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y vai trÃ²!",
        )

    unique_ids = list(dict.fromkeys(payload.permission_ids))
    if any(pid <= 0 for pid in unique_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Má»—i permission_id pháº£i lá»›n hÆ¡n 0!",
        )

    active_ids = await role_repo.get_active_permission_ids(db, unique_ids)
    invalid_ids = [pid for pid in unique_ids if pid not in active_ids]
    if invalid_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CÃ¡c permission_id khÃ´ng tá»“n táº¡i hoáº·c Ä‘Ã£ bá»‹ vÃ´ hiá»‡u hÃ³a: {invalid_ids}",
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


# gá»¡ má»™t quyá»n háº¡n cá»¥ thá»ƒ khá»i vai trÃ²
async def remove_role_permission(
    db: AsyncSession,
    token: str,
    role_id: int,
    permission_id: int,
) -> None:
    """
    Gá»¡ má»™t quyá»n háº¡n cá»¥ thá»ƒ khá»i má»™t vai trÃ² (ADMIN).
    """
    await _require_admin(db, token)

    if role_id <= 0 or permission_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="role_id vÃ  permission_id pháº£i lá»›n hÆ¡n 0!",
        )

    target_role = await role_repo.get_role_by_id(db, role_id)
    if not target_role or not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y vai trÃ²!",
        )

    target_permission = await permission_repo.get_permission_by_id(db, permission_id)
    if not target_permission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KhÃ´ng tÃ¬m tháº¥y quyá»n háº¡n!",
        )

    removed = await role_repo.remove_role_permission(db, role_id, permission_id)
    if not removed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quyá»n háº¡n nÃ y chÆ°a Ä‘Æ°á»£c gÃ¡n cho vai trÃ²!",
        )