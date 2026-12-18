try:
    import email_validator  # noqa: F401
    from pydantic import EmailStr
except ImportError:
    EmailStr = str
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import Optional
from datetime import datetime
from app.schemas.role_permission import RoleOut


# profile cuar user
class UserProfileUpdate(BaseModel):
    user_name: Optional[str] = Field(
        None, min_length=2, max_length=100, description="Tên hiển thị mới"
    )
    avatar_url: Optional[str] = Field(None, description="URL ảnh đại diện mới")

    @field_validator("user_name")
    @classmethod
    def validate_user_name(cls, v: Optional[str]) -> str:
        if v is None:
            raise ValueError("user_name không được để trống (null)")
        cleaned = v.strip()
        if len(cleaned) < 2 or len(cleaned) > 100:
            raise ValueError(
                "user_name phải có từ 2 đến 100 ký tự (không tính khoảng trắng thừa)"
            )
        return cleaned

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("avatar_url không được là chuỗi rỗng")
        parsed = urlparse(cleaned)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError("avatar_url phải là đường dẫn http:// hoặc https:// hợp lệ")
        return cleaned


class UserRoleUpdate(BaseModel):
    role_id: int = Field(..., gt=0, description="ID vai trò mới cần gán cho người dùng")


# du lieu cuar nguoi dung
class UserOut(BaseModel):
    user_id: int
    email: EmailStr
    user_name: str
    avatar_url: Optional[str] = None
    created_at: datetime
    role_id: int
    role: Optional[RoleOut] = None

    model_config = ConfigDict(from_attributes=True)
