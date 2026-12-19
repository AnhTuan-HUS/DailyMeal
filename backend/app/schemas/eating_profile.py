from datetime import date, datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

RestrictionType = Literal["ALLERGY", "CANNOT_EAT", "DISLIKE"]
SexType = Literal["MALE", "FEMALE"]
ActivityLevelType = Literal["LIGHT", "MODERATE", "HEAVY"]
INT32_MAX = 2_147_483_647
MIN_BIRTH_YEAR = 1900

NON_NULLABLE_UPDATE_FIELDS = frozenset(
    {
        "profile_name",
        "birth_year",
        "sex",
        "activity_level",
        "is_child",
        "is_elderly",
        "spice_level",
    }
)


def _validate_birth_year_range(value: int) -> int:
    current_year = date.today().year
    if value < MIN_BIRTH_YEAR or value > current_year:
        raise ValueError(
            f"Năm sinh phải nằm trong khoảng từ {MIN_BIRTH_YEAR} đến {current_year}"
        )
    return value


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
    birth_year: int = Field(
        ...,
        ge=MIN_BIRTH_YEAR,
        description="Năm sinh (từ 1900 đến năm hiện tại); dùng để tự tính age, is_child và is_elderly",
    )
    sex: SexType = Field(
        ...,
        description="Giới tính sinh học: MALE (nam) hoặc FEMALE (nữ)",
    )
    activity_level: ActivityLevelType = Field(
        default="LIGHT",
        description="Mức độ vận động: LIGHT (nhẹ), MODERATE (trung bình), HEAVY (nặng)",
    )
    is_child: bool = Field(
        default=False,
        description="Cờ trẻ nhỏ (hệ thống tự đồng bộ từ birth_year: age < 12)",
    )
    is_elderly: bool = Field(
        default=False,
        description="Cờ người lớn tuổi (hệ thống tự đồng bộ từ birth_year: age >= 60)",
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

    @field_validator("birth_year")
    @classmethod
    def validate_birth_year(cls, value: int) -> int:
        return _validate_birth_year_range(value)

    @model_validator(mode="after")
    def validate_age_flags(self) -> "EatingProfileCreate":
        if self.is_child and self.is_elderly:
            raise ValueError(
                "Một hồ sơ không thể đồng thời là trẻ nhỏ (is_child) và người lớn tuổi (is_elderly)"
            )
        return self


class EatingProfileUpdate(BaseModel):
    """Dữ liệu đầu vào khi cập nhật hồ sơ ăn uống (chỉ áp dụng các trường được truyền lên)."""

    profile_name: Optional[str] = Field(
        default=None, min_length=1, max_length=100, description="Tên hồ sơ"
    )
    birth_year: Optional[int] = Field(
        default=None,
        ge=MIN_BIRTH_YEAR,
        description="Năm sinh (từ 1900 đến năm hiện tại)",
    )
    sex: Optional[SexType] = Field(
        default=None,
        description="Giới tính sinh học: MALE hoặc FEMALE",
    )
    activity_level: Optional[ActivityLevelType] = Field(
        default=None,
        description="Mức độ vận động: LIGHT, MODERATE hoặc HEAVY",
    )
    is_child: Optional[bool] = Field(
        default=None,
        description="Đánh dấu hồ sơ của trẻ nhỏ (tự đồng bộ nếu hồ sơ đã có birth_year)",
    )
    is_elderly: Optional[bool] = Field(
        default=None,
        description="Đánh dấu hồ sơ của người lớn tuổi (tự đồng bộ nếu hồ sơ đã có birth_year)",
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

    @field_validator("birth_year")
    @classmethod
    def validate_birth_year(cls, value: Optional[int]) -> Optional[int]:
        if value is not None:
            return _validate_birth_year_range(value)
        return value

    @model_validator(mode="after")
    def validate_update_payload(self) -> "EatingProfileUpdate":
        for field_name in self.model_fields_set:
            if field_name in NON_NULLABLE_UPDATE_FIELDS and getattr(self, field_name) is None:
                raise ValueError(
                    f"Trường '{field_name}' không được phép nhận giá trị null"
                )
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
    birth_year: Optional[int] = None
    age: Optional[int] = None
    sex: Optional[SexType] = None
    activity_level: ActivityLevelType = "LIGHT"
    is_child: bool
    is_elderly: bool
    spice_level: int
    created_at: datetime
    restrictions: List[RestrictionItemOut] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
