from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

INT32_MAX = 2_147_483_647


def _normalize_expiry_date(value: Optional[datetime]) -> Optional[datetime]:
    """Chuẩn hóa datetime có múi giờ về naive UTC để tương thích cột TIMESTAMP của PostgreSQL."""
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


class AvailableIngredientCreate(BaseModel):
    """Dữ liệu đầu vào khi thêm một thực phẩm sẵn có vào tủ lạnh."""

    ingredient_id: int = Field(
        ...,
        gt=0,
        le=INT32_MAX,
        description="ID của nguyên liệu trong bảng ingredient",
    )
    quantity: Decimal = Field(
        ...,
        ge=Decimal("0"),
        le=Decimal("99999999.99"),
        max_digits=10,
        decimal_places=2,
        description="Số lượng hiện có trong tủ lạnh (0 - 99999999.99)",
    )
    unit: str = Field(
        ...,
        min_length=1,
        max_length=30,
        description="Đơn vị tính (VD: g, ml, quả, hộp)",
    )
    expiry_date: Optional[datetime] = Field(
        default=None,
        description="Hạn sử dụng dự kiến của thực phẩm (ISO 8601, có thể bỏ trống)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)

    @field_validator("expiry_date", mode="after")
    @classmethod
    def normalize_expiry_date(cls, v: Optional[datetime]) -> Optional[datetime]:
        return _normalize_expiry_date(v)


class AvailableIngredientUpdate(BaseModel):
    """Dữ liệu đầu vào khi cập nhật số lượng, đơn vị hoặc hạn sử dụng thực phẩm sẵn có."""

    quantity: Optional[Decimal] = Field(
        default=None,
        ge=Decimal("0"),
        le=Decimal("99999999.99"),
        max_digits=10,
        decimal_places=2,
        description="Số lượng còn lại trong tủ lạnh (0 - 99999999.99)",
    )
    unit: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=30,
        description="Đơn vị tính (VD: g, ml, quả, hộp)",
    )
    expiry_date: Optional[datetime] = Field(
        default=None,
        description="Hạn sử dụng dự kiến (gửi null để xóa hạn sử dụng)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)

    @field_validator("expiry_date", mode="after")
    @classmethod
    def normalize_expiry_date(cls, v: Optional[datetime]) -> Optional[datetime]:
        return _normalize_expiry_date(v)


class AvailableIngredientOut(BaseModel):
    """Dữ liệu đầu ra hiển thị thông tin một thực phẩm sẵn có trong tủ lạnh."""

    user_id: int
    ingredient_id: int
    ingredient_name: str
    food_group: str
    quantity: float
    unit: str
    expiry_date: Optional[datetime] = None
    created_at: datetime
    days_until_expiry: Optional[int] = Field(
        default=None,
        description="Số ngày còn lại đến hạn sử dụng (âm nếu đã quá hạn, null nếu không có hạn sử dụng)",
    )
    is_expired: bool = Field(
        default=False,
        description="Đánh dấu thực phẩm đã quá hạn sử dụng hay chưa",
    )

    model_config = ConfigDict(from_attributes=True)
