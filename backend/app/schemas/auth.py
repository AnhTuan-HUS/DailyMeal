try:
    import email_validator  # noqa: F401
    from pydantic import EmailStr
except ImportError:
    EmailStr = str  # Fallback nếu môi trường chưa cài email-validator
from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import datetime
from app.schemas.role_permission import RoleOut


def _normalize_email_input(v):
    if isinstance(v, str):
        return v.strip().lower()
    return v


# create user
class UserRegisterRequest(BaseModel):
    user_name: str = Field(
        ..., min_length=2, max_length=100, description="Họ và tên hoặc tên hiển thị"
    )
    email: EmailStr = Field(..., description="Email đăng nhập")
    password: str = Field(
        ..., min_length=8, max_length=100, description="Mật khẩu đăng nhập"
    )

    @field_validator("user_name")
    @classmethod
    def validate_user_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2 or len(cleaned) > 100:
            raise ValueError(
                "User name phải có từ 2 đến 100 ký tự"
            )
        return cleaned

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return _normalize_email_input(v)


class UserLoginRequest(BaseModel):
    email: EmailStr = Field(..., description="Email đăng ký")
    password: str = Field(..., description="Mật khẩu đăng nhập")

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return _normalize_email_input(v)


# thong tin co ban cua user
class UserBasicOut(BaseModel):
    user_id: int
    email: EmailStr
    user_name: str
    avatar_url: Optional[str] = None
    created_at: datetime
    role: Optional[RoleOut] = None
    permissions: List[str] = Field(
        default=[], description="Danh sách mã quyền hạn của người dùng"
    )


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "Bearer"
    expires_in: int = 86400  # thoi gian hieu luc cua token
    user: UserBasicOut


class ForgotPasswordRequest(BaseModel):
    email: EmailStr = Field(..., description="Email nhận mã xác thực đặt lại mật khẩu")

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return _normalize_email_input(v)


class ResetPasswordRequest(BaseModel):
    email: EmailStr = Field(..., description="Email cần đặt lại mật khẩu")
    new_password: str = Field(
        ..., min_length=8, max_length=100, description="Mật khẩu mới"
    )

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return _normalize_email_input(v)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., description="Mật khẩu hiện tại")
    new_password: str = Field(
        ..., min_length=8, max_length=100, description="Mật khẩu mới"
    )


class VerifyOTPRequest(BaseModel):
    email: EmailStr = Field(..., description="Email cần đặt lại mật khẩu")
    reset_code: str = Field(
        ..., description="Mã OTP hoặc token xác thực đặt lại mật khẩu"
    )

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return _normalize_email_input(v)
