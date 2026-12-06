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
    Láº¥y danh sÃ¡ch vai trÃ² trong cÆ¡ sá»Ÿ dá»¯ liá»‡u.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        include_inactive: Cá» cho phÃ©p láº¥y cáº£ vai trÃ² Ä‘Ã£ vÃ´ hiá»‡u hÃ³a.

    Returns:
        Danh sÃ¡ch cÃ¡c vai trÃ² phÃ¹ há»£p vá»›i Ä‘iá»u kiá»‡n lá»c.
    """
    stmt = select(Role)
    if not include_inactive:
        stmt = stmt.where(Role.is_active.is_(True))
    stmt = stmt.order_by(Role.role_id)
    result = await db.execute(stmt)

    return result.scalars().all()

# check role Ä‘Ã£ tá»“n táº¡i hay chÆ°a
async def check_role_exits(db: AsyncSession, role_name: str) -> bool:
    stmt = select(Role).where(func.upper(Role.role_name) == role_name.strip().upper())
    result = await db.execute(stmt)

    return result.scalar_one_or_none() is not None

# create new role
async def create_new_role(db: AsyncSession, role_name: str, description: Optional[str]) -> Role:
    """
    Táº¡o má»›i má»™t vai trÃ² trong cÆ¡ sá»Ÿ dá»¯ liá»‡u.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        role_name: TÃªn vai trÃ² cáº§n táº¡o má»›i.
        description: MÃ´ táº£ chi tiáº¿t vá» vai trÃ².

    Returns:
        Äá»‘i tÆ°á»£ng vai trÃ² vá»«a Ä‘Æ°á»£c táº¡o trong cÆ¡ sá»Ÿ dá»¯ liá»‡u.
    """
    role = Role(
        role_name=role_name,
        description=description,
    )

    db.add(role)

    await db.commit()
    await db.refresh(role)
    return role


# cáº­p nháº­t thÃ´ng tin role
async def update_role(
    db: AsyncSession,
    role_id: int,
    role_name: str,
    description: Optional[str],
) -> Optional[Role]:
    """
    Cáº­p nháº­t tÃªn vÃ  mÃ´ táº£ vai trÃ² theo role_id.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n cáº­p nháº­t.
        role_name: TÃªn vai trÃ² má»›i.
        description: MÃ´ táº£ má»›i cá»§a vai trÃ².

    Returns:
        Äá»‘i tÆ°á»£ng vai trÃ² sau khi cáº­p nháº­t hoáº·c None náº¿u khÃ´ng tÃ¬m tháº¥y.
    """
    stmt = (
        update(Role)
        .where(Role.role_id == role_id)
        .values(role_name=role_name, description=description)
    )
    await db.execute(stmt)
    await db.commit()
    return await get_role_by_id(db, role_id)


# kiá»ƒm tra cÃ³ user nÃ o Ä‘ang sá»­ dá»¥ng role nÃ y hay khÃ´ng
async def has_users_with_role(db: AsyncSession, role_id: int) -> bool:
    """
    Kiá»ƒm tra xem cÃ³ ngÆ°á»i dÃ¹ng nÃ o Ä‘ang Ä‘Æ°á»£c gÃ¡n vai trÃ² nÃ y hay khÃ´ng.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n kiá»ƒm tra.

    Returns:
        True náº¿u cÃ³ Ã­t nháº¥t má»™t ngÆ°á»i dÃ¹ng Ä‘ang sá»­ dá»¥ng vai trÃ², ngÆ°á»£c láº¡i lÃ  False.
    """
    stmt = select(User.user_id).where(User.role_id == role_id).limit(1)
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


# cáº­p nháº­t tráº¡ng thÃ¡i hoáº¡t Ä‘á»™ng cá»§a role
async def set_role_active(
    db: AsyncSession, role_id: int, is_active: bool
) -> Optional[Role]:
    """
    Cáº­p nháº­t tráº¡ng thÃ¡i hoáº¡t Ä‘á»™ng cá»§a vai trÃ² phá»¥c vá»¥ xÃ³a má»m hoáº·c khÃ´i phá»¥c.

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n cáº­p nháº­t tráº¡ng thÃ¡i.
        is_active: Tráº¡ng thÃ¡i hoáº¡t Ä‘á»™ng má»›i cá»§a vai trÃ².

    Returns:
        Äá»‘i tÆ°á»£ng vai trÃ² sau khi cáº­p nháº­t hoáº·c None náº¿u khÃ´ng tÃ¬m tháº¥y.
    """
    stmt = update(Role).where(Role.role_id == role_id).values(is_active=is_active)
    await db.execute(stmt)
    await db.commit()
    return await get_role_by_id(db, role_id)

# lay permission qua role id
async def get_permission_by_role_id(db: AsyncSession, role_id: int) -> List[Permission]:
    """
    Láº¥y danh sÃ¡ch cÃ¡c quyá»n háº¡n Ä‘ang hoáº¡t Ä‘á»™ng Ä‘Æ°á»£c gÃ¡n cho má»™t vai trÃ².

    Args:
        db: PhiÃªn lÃ m viá»‡c cÆ¡ sá»Ÿ dá»¯ liá»‡u báº¥t Ä‘á»“ng bá»™.
        role_id: MÃ£ Ä‘á»‹nh danh cá»§a vai trÃ² cáº§n láº¥y quyá»n háº¡n.

    Returns:
        Danh sÃ¡ch cÃ¡c Ä‘á»‘i tÆ°á»£ng Permission Ä‘ang hoáº¡t Ä‘á»™ng cá»§a vai trÃ².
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
    Láº¥y táº­p há»£p cÃ¡c permission_id tá»“n táº¡i vÃ  Ä‘ang hoáº¡t Ä‘á»™ng (is_active=True).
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
    XÃ³a toÃ n bá»™ quyá»n cÅ© cá»§a role_id vÃ  gÃ¡n danh sÃ¡ch permission_ids má»›i trong 1 transaction.
    """
    await db.execute(
        delete(RolePermission).where(RolePermission.role_id == role_id)
    )
    await db.flush()
    for pid in permission_ids:
        db.add(RolePermission(role_id=role_id, permission_id=pid))
    await db.commit()
