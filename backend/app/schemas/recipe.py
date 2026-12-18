from decimal import Decimal
from typing import List, Optional
from urllib.parse import urlparse
from pydantic import BaseModel, ConfigDict, Field, field_validator

INT32_MAX = 2_147_483_647


def _validate_http_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("URL phải là chuỗi ký tự")
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("URL phải sử dụng giao thức http:// hoặc https:// và có tên miền hợp lệ")
    return cleaned


class DishTypeOut(BaseModel):
    """Dữ liệu đầu ra hiển thị thông tin loại món ăn."""

    dish_type_id: int
    dish_type_name: str

    model_config = ConfigDict(from_attributes=True)


class CookingMethodOut(BaseModel):
    """Dữ liệu đầu ra hiển thị thông tin phương pháp chế biến."""

    cooking_method_id: int
    method_code: str
    method_name: str
    description: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class RecipeIngredientIn(BaseModel):
    """Dữ liệu đầu vào khi khai báo định lượng một nguyên liệu trong công thức."""

    ingredient_id: int = Field(
        ..., gt=0, le=INT32_MAX, description="ID của nguyên liệu trong bảng ingredient"
    )
    quantity: Decimal = Field(
        ...,
        ge=Decimal("0.01"),
        le=Decimal("99999999.99"),
        max_digits=10,
        decimal_places=2,
        description="Định lượng nguyên liệu cho 1 khẩu phần chuẩn (0.01 - 99999999.99)",
    )
    unit: str = Field(
        ..., min_length=1, max_length=30, description="Đơn vị tính (VD: g, ml, quả, muỗng)"
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class RecipeIngredientOut(BaseModel):
    """Dữ liệu đầu ra hiển thị nguyên liệu và định lượng trong công thức."""

    ingredient_id: int
    ingredient_name: str
    quantity: float
    unit: str

    model_config = ConfigDict(from_attributes=True)


class RecipeStepIn(BaseModel):
    """Dữ liệu đầu vào cho một bước chế biến món ăn."""

    step_number: int = Field(
        ..., gt=0, le=INT32_MAX, description="Số thứ tự bước chế biến (bắt đầu từ 1)"
    )
    instruction_text: str = Field(
        ..., min_length=1, description="Nội dung hướng dẫn chi tiết của bước"
    )
    image_url: Optional[str] = Field(
        default=None, description="Đường dẫn ảnh minh họa cho bước nấu"
    )

    model_config = ConfigDict(str_strip_whitespace=True)

    @field_validator("image_url", mode="before")
    @classmethod
    def validate_step_image_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_http_url(v)


class RecipeStepOut(BaseModel):
    """Dữ liệu đầu ra hiển thị chi tiết một bước chế biến."""

    step_id: int
    step_number: int
    instruction_text: str
    image_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class RecipeCreate(BaseModel):
    """Dữ liệu đầu vào khi tạo mới một công thức món ăn."""

    recipe_name: str = Field(
        ..., min_length=1, max_length=200, description="Tên công thức món ăn"
    )
    description: Optional[str] = Field(
        default=None, description="Mô tả ngắn gọn về hương vị hoặc đặc điểm món ăn"
    )
    instructions: str = Field(
        ..., min_length=1, description="Hướng dẫn chế biến tổng quát"
    )
    cooking_time: int = Field(
        default=20, ge=0, le=INT32_MAX, description="Tổng thời gian chế biến tính bằng phút"
    )
    servings: int = Field(
        default=1, gt=0, le=INT32_MAX, description="Số khẩu phần chuẩn của công thức"
    )
    image_url: Optional[str] = Field(
        default=None, description="Đường dẫn ảnh đại diện của món ăn"
    )
    source_url: Optional[str] = Field(
        default=None, description="Đường dẫn nguồn tham khảo công thức"
    )
    dish_type_id: int = Field(
        ..., gt=0, le=INT32_MAX, description="ID loại món ăn trong bảng dish_type"
    )
    cooking_method_id: int = Field(
        ..., gt=0, le=INT32_MAX, description="ID phương pháp chế biến trong bảng cooking_method"
    )
    ingredients: List[RecipeIngredientIn] = Field(
        default_factory=list, description="Danh sách nguyên liệu kèm định lượng"
    )
    steps: List[RecipeStepIn] = Field(
        default_factory=list, description="Danh sách từng bước chế biến chi tiết"
    )

    model_config = ConfigDict(str_strip_whitespace=True)

    @field_validator("image_url", "source_url", mode="before")
    @classmethod
    def validate_urls(cls, v: Optional[str]) -> Optional[str]:
        return _validate_http_url(v)


class RecipeUpdate(BaseModel):
    """Dữ liệu đầu vào khi cập nhật thông tin công thức món ăn."""

    recipe_name: Optional[str] = Field(
        default=None, min_length=1, max_length=200, description="Tên công thức món ăn"
    )
    description: Optional[str] = Field(
        default=None, description="Mô tả ngắn gọn về món ăn"
    )
    instructions: Optional[str] = Field(
        default=None, min_length=1, description="Hướng dẫn chế biến tổng quát"
    )
    cooking_time: Optional[int] = Field(
        default=None, ge=0, le=INT32_MAX, description="Tổng thời gian chế biến (phút)"
    )
    servings: Optional[int] = Field(
        default=None, gt=0, le=INT32_MAX, description="Số khẩu phần chuẩn"
    )
    image_url: Optional[str] = Field(
        default=None, description="Đường dẫn ảnh đại diện của món ăn"
    )
    source_url: Optional[str] = Field(
        default=None, description="Đường dẫn nguồn tham khảo công thức"
    )
    dish_type_id: Optional[int] = Field(
        default=None, gt=0, le=INT32_MAX, description="ID loại món ăn"
    )
    cooking_method_id: Optional[int] = Field(
        default=None, gt=0, le=INT32_MAX, description="ID phương pháp chế biến"
    )
    ingredients: Optional[List[RecipeIngredientIn]] = Field(
        default=None,
        description="Danh sách nguyên liệu mới (nếu truyền lên sẽ thay thế toàn bộ danh sách cũ)",
    )
    steps: Optional[List[RecipeStepIn]] = Field(
        default=None,
        description="Danh sách các bước mới (nếu truyền lên sẽ thay thế toàn bộ danh sách cũ)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)

    @field_validator("image_url", "source_url", mode="before")
    @classmethod
    def validate_urls(cls, v: Optional[str]) -> Optional[str]:
        return _validate_http_url(v)


class RecipeOut(BaseModel):
    """Dữ liệu đầu ra đầy đủ của một công thức món ăn."""

    recipe_id: int
    recipe_name: str
    description: Optional[str] = None
    instructions: str
    cooking_time: int
    servings: int
    image_url: Optional[str] = None
    source_url: Optional[str] = None
    dish_type_id: int
    cooking_method_id: int
    dish_type: Optional[DishTypeOut] = None
    cooking_method: Optional[CookingMethodOut] = None
    ingredients: List[RecipeIngredientOut] = Field(default_factory=list)
    steps: List[RecipeStepOut] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
