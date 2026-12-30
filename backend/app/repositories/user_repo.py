from sqlalchemy import func, or_, text, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from typing import List, Optional, Tuple

from app.models import User, Role

from app.schemas.user import UserProfileUpdate


# kiem tra nguoi dung cos ton tai
async def check_mail_exits(db: AsyncSession, email: str) -> bool:
    """
    Check email is exits

    Args:
        - email : str

    Return
        - bool
    """
    email_normal = email.strip().lower()

    stmt = text("SELECT 1 FROM users WHERE email = :email")
    result = await db.execute(stmt, {"email": email_normal})

    return result.scalar_one_or_none() is not None


async def get_user_by_id(db: AsyncSession, user_id) -> Optional[User]:
    """lay user tu user_id

    Args:
        db (AsyncSession): _description_
        user_id (_type_): _description_

    Returns:
        User: du lieu ve user
    """
    stmt = select(User).where(User.user_id == user_id)
    result = await db.execute(stmt)

    return result.scalar_one_or_none()


# get user by email
async def get_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
    """
    Get user by email

    Args:
        - db : AsyncSession
        - email : str

    Return:
        - user: Optional[User]
    """

    stmt = select(User).where(User.email == email.strip().lower())
    result = await db.execute(stmt)

    return result.scalar_one_or_none()


async def get_role_id_by_name(db: AsyncSession, role_name: str) -> Optional[int]:
    """
    Get role id from role_name

    Args:
        - role_name : str

    Return
        - role_id : Optional[int]
    """

    stmt = text("SELECT role_id FROM role WHERE role_name = :role_name")
    result = await db.execute(stmt, {"role_name": role_name})

    return result.scalar_one_or_none()


async def get_role_by_id(db: AsyncSession, role_id: int) -> Optional[Role]:
    """Lay thong tin ve role

    Args:
        db (AsyncSession)
        role_id (int):

    Returns:
        Optional[Role]: Role
    """

    stmt = select(Role).where(Role.role_id == role_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_permission_by_role_id(db: AsyncSession, role_id: int) -> List[str]:
    """Lấy danh sách mã quyền hạn đang hoạt động theo role_id."""
    stmt = text("""
        SELECT p.permission_name
        FROM permission p
        JOIN role_permission rp ON rp.permission_id = p.permission_id
        WHERE rp.role_id = :role_id AND p.is_active = TRUE
        """)
    result = await db.execute(stmt, {"role_id": role_id})
    return list(result.scalars().all())


async def create_user(
    db: AsyncSession, user_name: str, email: str, password_hash: str, role_id: int
) -> User:
    """
    Create new user

    Args:
        - email : str
        - password_hash : str
        - user_name : str

    Return
        - User
    """

    new_user = User(
        email=email,
        password_hash=password_hash,
        user_name=user_name,
        role_id=role_id,
    )

    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return new_user


async def update_profile_user(
    db: AsyncSession, user_id: int, payload: UserProfileUpdate
):
    """
    Update profile vao database

    Args:
        db (AsyncSession):
        user_id (int): id nguoi dung
        payload (UserProfileUpdate): user_name va avatar url
    """
    data_payload = payload.model_dump(exclude_unset=True)

    if data_payload:
        stmt = update(User).where(User.user_id == user_id).values(**data_payload)
        await db.execute(stmt)
        await db.commit()


async def update_password_user(db: AsyncSession, user_id: int, new_password_hash: str):
    """
    Update password

    Args:
        db (AsyncSession): _database connection
        user_id (int): id nguoi dung
        new_password_hash (str): password hash moi
    """
    stmt = (
        update(User)
        .where(User.user_id == user_id)
        .values(password_hash=new_password_hash)
    )
    await db.execute(stmt)
    await db.commit()


async def update_role_user(db: AsyncSession, user_id: int, new_role_id: int):
    """
    Thay đổi quyền cho người dùng

    Args:
        db (AsyncSession): _description_
        user_id (int): _description_
        new_role_id (int): _description_
    """
    stmt = update(User).where(User.user_id == user_id).values(role_id=new_role_id)
    await db.execute(stmt)
    await db.commit()


async def list_users(
    db: AsyncSession,
    q: Optional[str] = None,
    role_id: Optional[int] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[User], int]:
    """Lấy danh sách tài khoản người dùng có lọc theo từ khóa/vai trò và phân trang (join sẵn User.role)."""
    conditions = []

    keyword = (q or "").strip()
    if keyword:
        pattern = f"%{keyword}%"
        conditions.append(
            or_(
                User.user_name.ilike(pattern),
                User.email.ilike(pattern),
            )
        )

    if role_id is not None:
        conditions.append(User.role_id == role_id)

    count_stmt = select(func.count()).select_from(User).where(*conditions)
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    offset = (page - 1) * limit
    stmt = (
        select(User)
        .options(selectinload(User.role))
        .where(*conditions)
        .order_by(User.created_at.desc(), User.user_id.desc())
        .offset(offset)
        .limit(limit)
    )
    result = await db.execute(stmt)
    return list(result.scalars().unique().all()), total
