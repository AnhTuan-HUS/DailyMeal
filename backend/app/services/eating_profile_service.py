from datetime import date
from typing import List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EatingProfile, ProfileIngredientRestriction
from app.repositories import eating_profile_repo
from app.schemas.eating_profile import (
    EatingProfileCreate,
    EatingProfileOut,
    EatingProfileUpdate,
    NON_NULLABLE_UPDATE_FIELDS,
    RestrictionItemIn,
    RestrictionItemOut,
)


def compute_age(birth_year: Optional[int]) -> Optional[int]:
    """Tính tuổi hiện tại từ năm sinh; trả về None nếu hồ sơ cũ chưa có birth_year."""
    if birth_year is None:
        return None
    return max(0, date.today().year - birth_year)


def derive_age_flags(birth_year: int) -> Tuple[bool, bool]:
    """Đồng bộ cặp cờ (is_child, is_elderly) từ birth_year: age < 12 và age >= 60."""
    age = compute_age(birth_year)
    return (age < 12, age >= 60)


def map_profile_to_out(profile: EatingProfile) -> EatingProfileOut:
    """
    Chuyển đổi thực thể ORM `EatingProfile` (kèm quan hệ `restrictions.ingredient`)
    sang đối tượng Pydantic `EatingProfileOut`.

    Đầu vào:
        profile (EatingProfile): Đối tượng ORM đã được nạp sẵn `restrictions.ingredient`.
    Đầu ra:
        EatingProfileOut: Schema chuẩn hóa trả về cho client.
    """
    restriction_list: List[RestrictionItemOut] = []
    for item in profile.restrictions:
        if item.ingredient is not None:
            restriction_list.append(
                RestrictionItemOut(
                    profile_id=item.profile_id,
                    ingredient_id=item.ingredient_id,
                    ingredient_name=item.ingredient.ingredient_name,
                    restriction_type=item.restriction_type,
                )
            )

    return EatingProfileOut(
        profile_id=profile.profile_id,
        user_id=profile.user_id,
        profile_name=profile.profile_name,
        birth_year=profile.birth_year,
        age=compute_age(profile.birth_year),
        sex=profile.sex,
        activity_level=profile.activity_level,
        is_child=profile.is_child,
        is_elderly=profile.is_elderly,
        spice_level=profile.spice_level,
        created_at=profile.created_at,
        restrictions=restriction_list,
    )


async def validate_restrictions(
    db: AsyncSession, restrictions: List[RestrictionItemIn]
) -> None:
    """
    Kiểm tra danh sách nguyên liệu hạn chế không bị trùng `ingredient_id`
    và tất cả `ingredient_id` đều tồn tại trong CSDL.

    Đầu vào:
        db (AsyncSession): Phiên kết nối CSDL bất đồng bộ.
        restrictions (List[RestrictionItemIn]): Danh sách nguyên liệu hạn chế.
    Đầu ra:
        None (Ném HTTPException 400 nếu dữ liệu không hợp lệ).
    """
    if not restrictions:
        return

    ingredient_ids = [r.ingredient_id for r in restrictions]
    if len(ingredient_ids) != len(set(ingredient_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Danh sách hạn chế có chứa ingredient_id bị trùng lặp",
        )

    existing_ids = await eating_profile_repo.get_existing_ingredient_ids(
        db, ingredient_ids
    )
    missing_ids = sorted(set(ingredient_ids) - existing_ids)
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Các ingredient_id không tồn tại trong hệ thống: {missing_ids}",
        )


async def _get_owned_profile(
    db: AsyncSession,
    profile_id: int,
    user_id: int,
    with_restrictions: bool = False,
) -> EatingProfile:
    """
    Lấy hồ sơ ăn uống theo `profile_id` và kiểm tra quyền sở hữu của `user_id`.
    """
    if with_restrictions:
        profile = await eating_profile_repo.get_by_id_with_restrictions(db, profile_id)
    else:
        profile = await eating_profile_repo.get_by_id(db, profile_id)

    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy hồ sơ ăn uống ID {profile_id}",
        )

    if profile.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền truy cập hồ sơ ăn uống này",
        )

    return profile


async def create_eating_profile(
    db: AsyncSession,
    user_id: int,
    payload: EatingProfileCreate,
) -> EatingProfileOut:
    """
    Tạo mới một hồ sơ ăn uống cho người dùng kèm danh sách nguyên liệu hạn chế.
    """
    await validate_restrictions(db, payload.restrictions)

    is_child, is_elderly = derive_age_flags(payload.birth_year)

    new_profile = EatingProfile(
        user_id=user_id,
        profile_name=payload.profile_name,
        birth_year=payload.birth_year,
        sex=payload.sex,
        activity_level=payload.activity_level,
        is_child=is_child,
        is_elderly=is_elderly,
        spice_level=payload.spice_level,
    )
    restriction_models = [
        ProfileIngredientRestriction(
            ingredient_id=r.ingredient_id,
            restriction_type=r.restriction_type,
        )
        for r in payload.restrictions
    ]

    try:
        created = await eating_profile_repo.create_profile(
            db, new_profile, restriction_models
        )
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dữ liệu hồ sơ ăn uống không hợp lệ hoặc vi phạm ràng buộc CSDL",
        )

    loaded = await eating_profile_repo.get_by_id_with_restrictions(
        db, created.profile_id
    )
    return map_profile_to_out(loaded)


async def list_eating_profiles(
    db: AsyncSession, user_id: int
) -> List[EatingProfileOut]:
    """
    Lấy danh sách tất cả hồ sơ ăn uống của người dùng hiện tại.
    """
    profiles = await eating_profile_repo.list_by_user(db, user_id)
    return [map_profile_to_out(p) for p in profiles]


async def get_eating_profile(
    db: AsyncSession, user_id: int, profile_id: int
) -> EatingProfileOut:
    """
    Lấy thông tin chi tiết một hồ sơ ăn uống (kiểm tra quyền sở hữu).
    """
    profile = await _get_owned_profile(
        db, profile_id, user_id, with_restrictions=True
    )
    return map_profile_to_out(profile)


async def update_eating_profile(
    db: AsyncSession,
    user_id: int,
    profile_id: int,
    payload: EatingProfileUpdate,
) -> EatingProfileOut:
    """
    Cập nhật thông tin hồ sơ ăn uống và đồng bộ danh sách nguyên liệu hạn chế (nếu có).
    """
    profile = await _get_owned_profile(db, profile_id, user_id)

    update_fields = payload.model_dump(exclude_unset=True, exclude={"restrictions"})
    for field_name, value in update_fields.items():
        if field_name in NON_NULLABLE_UPDATE_FIELDS and value is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Trường '{field_name}' không được phép nhận giá trị null",
            )

    effective_birth_year = update_fields.get("birth_year", profile.birth_year)
    if effective_birth_year is not None:
        synced_is_child, synced_is_elderly = derive_age_flags(effective_birth_year)
        update_fields["is_child"] = synced_is_child
        update_fields["is_elderly"] = synced_is_elderly
    else:
        new_is_child = update_fields.get("is_child", profile.is_child)
        new_is_elderly = update_fields.get("is_elderly", profile.is_elderly)
        if new_is_child and new_is_elderly:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Một hồ sơ không thể đồng thời là trẻ nhỏ (is_child) và người lớn tuổi (is_elderly)",
            )

    if payload.restrictions is not None:
        await validate_restrictions(db, payload.restrictions)

    for field_name, value in update_fields.items():
        setattr(profile, field_name, value)

    try:
        if payload.restrictions is not None:
            restriction_models = [
                ProfileIngredientRestriction(
                    ingredient_id=r.ingredient_id,
                    restriction_type=r.restriction_type,
                )
                for r in payload.restrictions
            ]
            await eating_profile_repo.replace_restrictions(
                db, profile_id, restriction_models
            )
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể cập nhật hồ sơ ăn uống do vi phạm ràng buộc CSDL",
        )

    db.expire_all()
    loaded = await eating_profile_repo.get_by_id_with_restrictions(db, profile_id)
    return map_profile_to_out(loaded)


async def delete_eating_profile(
    db: AsyncSession, user_id: int, profile_id: int
) -> None:
    """
    Xóa một hồ sơ ăn uống thuộc quyền sở hữu của người dùng hiện tại.
    """
    profile = await _get_owned_profile(db, profile_id, user_id)
    await eating_profile_repo.delete_profile(db, profile)
    await db.commit()
