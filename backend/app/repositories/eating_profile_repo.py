from typing import List, Optional
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import EatingProfile, Ingredient, ProfileIngredientRestriction


async def get_by_id(db: AsyncSession, profile_id: int) -> Optional[EatingProfile]:
    """
    Truy vấn một hồ sơ ăn uống cơ bản theo khóa chính `profile_id`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        profile_id (int): Khóa chính của hồ sơ ăn uống.
    Đầu ra:
        Optional[EatingProfile]: Đối tượng EatingProfile hoặc None nếu không tồn tại.
    """
    stmt = select(EatingProfile).where(EatingProfile.profile_id == profile_id)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_by_id_with_restrictions(
    db: AsyncSession, profile_id: int
) -> Optional[EatingProfile]:
    """
    Truy vấn hồ sơ ăn uống theo ID kèm nạp trước (eager load) bảng trung gian
    `profile_ingredient_restriction` và bảng `ingredient`.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        profile_id (int): Khóa chính của hồ sơ cần tải.
    Đầu ra:
        Optional[EatingProfile]: Đối tượng EatingProfile kèm hạn chế nguyên liệu hoặc None.
    """
    stmt = (
        select(EatingProfile)
        .options(
            selectinload(EatingProfile.restrictions).selectinload(
                ProfileIngredientRestriction.ingredient
            )
        )
        .where(EatingProfile.profile_id == profile_id)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def list_by_user(db: AsyncSession, user_id: int) -> List[EatingProfile]:
    """
    Lấy danh sách tất cả hồ sơ ăn uống của một người dùng kèm nguyên liệu hạn chế,
    sắp xếp theo `profile_id` tăng dần.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        user_id (int): ID của người dùng sở hữu hồ sơ.
    Đầu ra:
        List[EatingProfile]: Danh sách hồ sơ ăn uống của người dùng.
    """
    stmt = (
        select(EatingProfile)
        .options(
            selectinload(EatingProfile.restrictions).selectinload(
                ProfileIngredientRestriction.ingredient
            )
        )
        .where(EatingProfile.user_id == user_id)
        .order_by(EatingProfile.profile_id.asc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_existing_ingredient_ids(
    db: AsyncSession, ingredient_ids: List[int]
) -> set[int]:
    """
    Lấy tập hợp các `ingredient_id` đang tồn tại trong bảng `ingredient`
    từ danh sách ID đầu vào.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        ingredient_ids (List[int]): Danh sách mã nguyên liệu cần kiểm tra.
    Đầu ra:
        set[int]: Tập hợp các `ingredient_id` hợp lệ có trong CSDL.
    """
    if not ingredient_ids:
        return set()

    stmt = select(Ingredient.ingredient_id).where(
        Ingredient.ingredient_id.in_(ingredient_ids)
    )
    result = await db.execute(stmt)
    return set(result.scalars().all())


async def create_profile(
    db: AsyncSession,
    profile: EatingProfile,
    restrictions: List[ProfileIngredientRestriction],
) -> EatingProfile:
    """
    Thêm mới thực thể `EatingProfile` và các bản ghi `ProfileIngredientRestriction`
    vào phiên CSDL hiện tại (chưa commit để tầng Service quản lý transaction).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        profile (EatingProfile): Đối tượng ORM hồ sơ ăn uống mới.
        restrictions (List[ProfileIngredientRestriction]): Danh sách nguyên liệu hạn chế.
    Đầu ra:
        EatingProfile: Đối tượng hồ sơ đã được cấp `profile_id` sau `flush()`.
    """
    db.add(profile)
    await db.flush()

    for item in restrictions:
        item.profile_id = profile.profile_id
        db.add(item)

    return profile


async def replace_restrictions(
    db: AsyncSession,
    profile_id: int,
    restrictions: List[ProfileIngredientRestriction],
) -> None:
    """
    Xóa toàn bộ nguyên liệu hạn chế cũ của hồ sơ và thêm danh sách mới
    trong cùng transaction hiện tại.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        profile_id (int): ID hồ sơ cần đồng bộ nguyên liệu hạn chế.
        restrictions (List[ProfileIngredientRestriction]): Danh sách hạn chế mới.
    Đầu ra:
        None
    """
    await db.execute(
        delete(ProfileIngredientRestriction)
        .where(ProfileIngredientRestriction.profile_id == profile_id)
        .execution_options(synchronize_session="fetch")
    )
    await db.flush()

    for item in restrictions:
        item.profile_id = profile_id
        db.add(item)


async def delete_profile(db: AsyncSession, profile: EatingProfile) -> None:
    """
    Đánh dấu xóa một thực thể `EatingProfile` trong phiên CSDL hiện tại
    (chưa commit để tầng Service quản lý transaction).

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        profile (EatingProfile): Đối tượng ORM hồ sơ cần xóa.
    Đầu ra:
        None
    """
    await db.delete(profile)
