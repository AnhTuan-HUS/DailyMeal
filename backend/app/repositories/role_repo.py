from fastapi import HTTPException
from sqlalchemy import text, update, select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, List

from app.models import Role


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


async def get_list_role(db: AsyncSession) -> List[Role]:
    """
    Lấy tất cả các role trong db

    Args:
        db (AsyncSession): Phiên làm việc db

    Returns:
        List[Role]: Danh sách các role
    """

    stmt = select(Role).order_by(Role.role_id)
    result = await db.execute(stmt)

    return result.scalars().all()
