from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

RestrictionType = Literal["ALLERGY", "CANNOT_EAT", "DISLIKE"]
INT32_MAX = 2_147_483_647


class RestrictionItemIn(BaseModel):
    """Dữ liệu đầu vào cho một nguyên liệu hạn chế trong hồ sơ ăn uống."""

    ingredient_id: int = Field(
        ..., gt=0, le=INT32_MAX, description="ID của nguyên liệu trong bảng ingredient"
    )
    restriction_type: RestrictionType = Field(
        ...,
        description="Mức độ hạn chế: ALLERGY (dị ứng), CANNOT_EAT (không ăn được), DISLIKE (không thích)",
    )


class RestrictionItemOut(BaseModel):
    """Dữ liệu đầu ra hiển thị nguyên liệu hạn chế của một hồ sơ ăn uống."""

    profile_id: int
    ingredient_id: int
    ingredient_name: str
    restriction_type: RestrictionType

    model_config = ConfigDict(from_attributes=True)


class EatingProfileCreate(BaseModel):
    """Dữ liệu đầu vào khi tạo mới hồ sơ ăn uống cá nhân hoặc thành viên gia đình."""

    profile_name: str = Field(
        ..., min_length=1, max_length=100, description="Tên hồ sơ (VD: Bé Bo, Ông nội)"
    )
    is_child: bool = Field(default=False, description="Đánh dấu hồ sơ của trẻ nhỏ")
    is_elderly: bool = Field(
        default=False, description="Đánh dấu hồ sơ của người lớn tuổi"
    )
    spice_level: int = Field(
        default=2,
        ge=0,
        le=5,
        description="Mức độ ăn cay từ 0 (không ăn cay) đến 5 (rất cay)",
    )
    restrictions: List[RestrictionItemIn] = Field(
        default_factory=list,
        description="Danh sách nguyên liệu dị ứng / kiêng / không thích",
    )

    model_config = ConfigDict(str_strip_whitespace=True)

    @model_validator(mode="after")
    def validate_age_flags(self) -> "EatingProfileCreate":
        if self.is_child and self.is_elderly:
            raise ValueError(
                "Một hồ sơ không thể đồng thời là trẻ nhỏ (is_child) và người lớn tuổi (is_elderly)"
            )
        return self


class EatingProfileUpdate(BaseModel):
    """Dữ liệu đầu vào khi cập nhật hồ sơ ăn uống."""

    profile_name: Optional[str] = Field(
        default=None, min_length=1, max_length=100, description="Tên hồ sơ"
    )
    is_child: Optional[bool] = Field(
        default=None, description="Đánh dấu hồ sơ của trẻ nhỏ"
    )
    is_elderly: Optional[bool] = Field(
        default=None, description="Đánh dấu hồ sơ của người lớn tuổi"
    )
    spice_level: Optional[int] = Field(
        default=None,
        ge=0,
        le=5,
        description="Mức độ ăn cay từ 0 đến 5",
    )
    restrictions: Optional[List[RestrictionItemIn]] = Field(
        default=None,
        description="Danh sách nguyên liệu hạn chế mới (nếu truyền lên sẽ thay thế toàn bộ danh sách cũ)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)

    @model_validator(mode="after")
    def validate_age_flags(self) -> "EatingProfileUpdate":
        if self.is_child is True and self.is_elderly is True:
            raise ValueError(
                "Một hồ sơ không thể đồng thời là trẻ nhỏ (is_child) và người lớn tuổi (is_elderly)"
            )
        return self


class EatingProfileOut(BaseModel):
    """Dữ liệu đầu ra của một hồ sơ ăn uống kèm danh sách nguyên liệu hạn chế."""

    profile_id: int
    user_id: int
    profile_name: str
    is_child: bool
    is_elderly: bool
    spice_level: int
    created_at: datetime
    restrictions: List[RestrictionItemOut] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
