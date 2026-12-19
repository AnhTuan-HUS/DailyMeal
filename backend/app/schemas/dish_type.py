from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class DishTypeCreate(BaseModel):
    """Dữ liệu đầu vào khi tạo mới một loại món ăn."""

    dish_type_name: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Tên loại món ăn (VD: Món mặn, Món canh, Món xào)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class DishTypeUpdate(BaseModel):
    """Dữ liệu đầu vào khi cập nhật thông tin loại món ăn."""

    dish_type_name: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="Tên loại món ăn mới",
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class DishTypeOut(BaseModel):
    """Dữ liệu đầu ra hiển thị thông tin loại món ăn."""

    dish_type_id: int
    dish_type_name: str

    model_config = ConfigDict(from_attributes=True)
