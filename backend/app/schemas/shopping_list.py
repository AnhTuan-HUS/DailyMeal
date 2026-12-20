from datetime import datetime
from decimal import Decimal
from typing import Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field

INT32_MAX = 2_147_483_647


class ShoppingListItemCreate(BaseModel):
    """Dữ liệu đầu vào khi thêm một nguyên liệu cần mua vào danh sách mua sắm."""

    ingredient_id: int = Field(
        ...,
        gt=0,
        le=INT32_MAX,
        description="ID của nguyên liệu trong bảng ingredient",
    )
    quantity: Decimal = Field(
        ...,
        ge=Decimal("0.01"),
        le=Decimal("99999999.99"),
        max_digits=10,
        decimal_places=2,
        description="Số lượng cần mua (0.01 - 99999999.99)",
    )
    unit: str = Field(
        ...,
        min_length=1,
        max_length=30,
        description="Đơn vị tính (VD: g, kg, bó, quả)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class ShoppingListItemUpdate(BaseModel):
    """Dữ liệu đầu vào khi cập nhật số lượng hoặc đơn vị nguyên liệu cần mua."""

    quantity: Optional[Decimal] = Field(
        default=None,
        ge=Decimal("0.01"),
        le=Decimal("99999999.99"),
        max_digits=10,
        decimal_places=2,
        description="Số lượng cần mua mới (0.01 - 99999999.99)",
    )
    unit: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=30,
        description="Đơn vị tính mới (VD: g, kg, bó, quả)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class PurchaseStatusUpdate(BaseModel):
    """Dữ liệu đầu vào khi đánh dấu trạng thái đã mua nguyên liệu."""

    is_purchased: bool = Field(
        ..., description="Trạng thái đã mua (True) hay chưa mua (False)"
    )
    auto_add_to_fridge: bool = Field(
        default=False,
        description="Nếu True và is_purchased chuyển sang True, tự động cộng dồn nguyên liệu vào tủ lạnh",
    )


class ShoppingListItemOut(BaseModel):
    """Dữ liệu đầu ra hiển thị một nguyên liệu trong danh sách mua sắm."""

    shopping_list_id: int
    ingredient_id: int
    ingredient_name: str
    market_stall: str
    quantity: float
    unit: str
    is_purchased: bool = False

    model_config = ConfigDict(from_attributes=True)


class ShoppingListCreate(BaseModel):
    """Dữ liệu đầu vào khi khởi tạo một danh sách mua sắm mới."""

    list_name: str = Field(
        ...,
        min_length=1,
        max_length=150,
        description="Tên danh sách mua sắm (VD: Đi chợ cuối tuần)",
    )
    items: List[ShoppingListItemCreate] = Field(
        default_factory=list,
        description="Danh sách nguyên liệu cần mua ban đầu (tùy chọn)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class ShoppingListUpdate(BaseModel):
    """Dữ liệu đầu vào khi cập nhật tên danh sách mua sắm."""

    list_name: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=150,
        description="Tên danh sách mua sắm mới",
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class ShoppingListOut(BaseModel):
    """Dữ liệu đầu ra tổng quan của một danh sách mua sắm."""

    shopping_list_id: int
    user_id: int
    list_name: str
    created_at: datetime
    total_items: int = 0
    purchased_items: int = 0

    model_config = ConfigDict(from_attributes=True)


class ShoppingListDetailOut(ShoppingListOut):
    """Dữ liệu đầu ra chi tiết một danh sách mua sắm kèm các mặt hàng và gom nhóm theo quầy."""

    items: List[ShoppingListItemOut] = Field(default_factory=list)
    grouped_by_stall: Dict[str, List[ShoppingListItemOut]] = Field(default_factory=dict)

    model_config = ConfigDict(from_attributes=True)
