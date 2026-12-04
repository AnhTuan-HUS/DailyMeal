from fastapi import APIRouter, BackgroundTasks, status, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.services import user_service
from sqlalchemy import text
from typing import Any
from app.schemas.common import ResponseEnvelope
from app.schemas.auth import (
    VerifyOTPRequest,
    ResetPasswordRequest,
    ForgotPasswordRequest,
    UserRegisterRequest,
    UserLoginRequest,
    UserBasicOut,
    TokenResponse,
)

from app.services.redis_service import redis_service

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/register",
    response_model=ResponseEnvelope[UserBasicOut],
    status_code=status.HTTP_201_CREATED,
    summary="Đăng ký tài khoản mới",
    description="Tạo tài khoản người dùng mới với vai trò mặc định GENERAL_USER",
)
async def register_user(
    payload: UserRegisterRequest, db: AsyncSession = Depends(get_db)
):
    """
    API tao tai khoan moi
    """
    user = await user_service.register_user(db, payload)
    return ResponseEnvelope(
        success=True, message="Đăng ký tài khoản thành công", data=user
    )


# user login
@router.post(
    "/login",
    response_model=ResponseEnvelope[TokenResponse],
    summary="Đăng nhập tài khoản",
    description="Xác thực email và mật khẩu, trả về JWT Access Token",
)
async def login_user(
    payload: UserLoginRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    API Dang nhap he thong va nhan JWT Access Token

    Args:
        payload (UserLoginRequest):
        db (AsyncSession, optional): Defaults to Depends(get_db).

    Returns:
        ResponseEnvenlope
    """
    token_response = await user_service.user_login(db, payload)
    return ResponseEnvelope(
        success=True,
        message="Đăng nhập thành công",
        data=token_response,
    )


@router.post(
    "/logout", response_model=ResponseEnvelope[Any], summary="Đăng xuất tài khoản"
)
async def logout(credentials: HTTPAuthorizationCredentials = Depends(security)):
    await user_service.user_logout(token=credentials.credentials)
    return {"message": "Đăng xuất thành công"}


@router.post(
    "/forgot-password",
    response_model=ResponseEnvelope[None],
    summary="Yêu cầu mã OTP đặt lại mật khẩu",
    description="Gửi mã OTP 6 số qua email (hiệu lực 1 phút, chống spam 60 giây)",
)
async def forgot_password(
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    await user_service.request_password_reset(
        db, payload.email, background_tasks=background_tasks
    )
    return ResponseEnvelope(
        success=True,
        message="Mã OTP đã được gửi tới email của bạn",
        data=None,
    )


@router.post(
    "/reset-password",
    response_model=ResponseEnvelope[None],
    summary="Đặt lại mật khẩu bằng mã OTP",
    description="Xác thực mã OTP và đặt lại mật khẩu mới",
)
async def reset_password(
    payload: ResetPasswordRequest, db: AsyncSession = Depends(get_db)
):
    await user_service.reset_password(db, payload)
    return ResponseEnvelope(
        success=True,
        message="Đặt lại mật khẩu thành công",
        data=None,
    )


@router.post(
    "/verify-otp",
    response_model=ResponseEnvelope[None],
    summary="Xác thực mã OTP",
)
async def verify_otp(payload: VerifyOTPRequest, db: AsyncSession = Depends(get_db)):
    await user_service.verify_otp(payload, db)
    return ResponseEnvelope(
        success=True,
        message="Xác thực mã OTP thành công",
        data=None,
    )
