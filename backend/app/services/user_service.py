from fastapi import BackgroundTasks, HTTPException, status
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.security import create_access_token, decode_access_token
from app.core.config import settings
import hashlib
import hmac
import logging
import math
import re
import secrets
import time
from typing import List, Optional, Tuple

from app.schemas.common import PaginationMeta

from app.schemas.auth import (
    VerifyOTPRequest,
    ResetPasswordRequest,
    UserRegisterRequest,
    UserLoginRequest,
    UserBasicOut,
    TokenResponse,
)
from app.schemas.role_permission import RoleOut
from app.schemas.user import UserOut, UserProfileUpdate

from app.repositories import user_repo

from app.services.email_service import send_otp_email
from app.services.redis_service import redis_service

from app.models import User

logger = logging.getLogger(__name__)
MAX_OTP_VERIFY_ATTEMPTS = 5


_PASSWORD_RULES = (
    (r"[a-z]", "Mật khẩu phải chứa ít nhất một chữ cái viết thường."),
    (r"[A-Z]", "Mật khẩu phải chứa ít nhất một chữ cái viết hoa."),
    (r"\d", "Mật khẩu phải chứa ít nhất một chữ số."),
    (r"[^a-zA-Z0-9]", "Mật khẩu phải chứa ít nhất một ký tự đặc biệt."),
)


def validate_password(password: str) -> None:
    """
    Kiểm tra mật khẩu hợp lệ và đủ độ mạnh.
    Ném ra ValueError (hoặc TypeError) kèm thông báo cụ thể nếu không đạt chuẩn.
    """
    if not isinstance(password, str):
        raise TypeError("Mật khẩu phải là chuỗi ký tự.")

    if not password:
        raise ValueError("Mật khẩu không được để trống.")

    if re.search(r"\s", password):
        raise ValueError("Mật khẩu không được chứa khoảng trắng.")

    if len(password) < 8:
        raise ValueError("Mật khẩu phải có độ dài tối thiểu 8 ký tự.")
    if len(password) > 100:
        raise ValueError("Mật khẩu không được vượt quá 100 ký tự.")

    if not re.fullmatch(r"[\x21-\x7E]+", password):
        raise ValueError(
            "Mật khẩu chỉ được chứa ký tự không dấu và ký tự đặc biệt hợp lệ."
        )

    for pattern, message in _PASSWORD_RULES:
        if not re.search(pattern, password):
            raise ValueError(message)


# bam mat khau
def hash_password(password: str) -> str:
    """
    Function hash password

    Args:
        - password : str

    Return:
        - password_hash : str
    """
    return hashlib.sha256(password.encode()).hexdigest()


async def register_user(db: AsyncSession, user_in: UserRegisterRequest) -> UserBasicOut:
    """
    Register new user

    Args:
        - db : AsyncSession
        - user_in : UserRegisterRequest

    Return:
        - UserBasicOut
    """
    email_norm = user_in.email.strip().lower()
    user_name_clean = user_in.user_name.strip()

    if len(user_name_clean) < 2 or len(user_name_clean) > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User name phải có từ 2 đến 100 ký tự!",
        )

    try:
        validate_password(user_in.password)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    # 1. Kiem tra email da duoc su dung chua
    is_exits = await user_repo.check_mail_exits(db, email_norm)

    if is_exits:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Email da duoc su dung"
        )

    # 2. Lay role_id cho user (mac dinh la GENERAL_USER)
    role_id = await user_repo.get_role_id_by_name(db, "GENERAL_USER")
    if not role_id:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Chua thiet lap role cho GENERAL_USER",
        )

    # 3. Bam mat khau
    password_hash = hash_password(user_in.password)

    # 4. Tao nguoi dung moi trong database
    new_user = await user_repo.create_user(
        db, user_name_clean, email_norm, password_hash, role_id
    )

    # 5. Lay role va danh sach permissions de dong goi UserBasicOut
    role_obj = await user_repo.get_role_by_id(db, role_id)
    permission_names = await user_repo.get_permission_by_role_id(db, role_id)

    return UserBasicOut(
        user_id=new_user.user_id,
        email=new_user.email,
        user_name=new_user.user_name,
        avatar_url=new_user.avatar_url,
        created_at=new_user.created_at,
        role=RoleOut.model_validate(role_obj) if role_obj else None,
        permissions=permission_names,
    )


# login user
async def user_login(db: AsyncSession, user_in: UserLoginRequest) -> TokenResponse:
    """
    User login
    Args:
        db (AsyncSession): connection
        user_in (UserLoginRequest): du lieu nguoi dung

    Raises:
        HTTPException: Trang thai HTTP

    Returns:
        TokenResponse: token
    """
    user = await user_repo.get_user_by_email(db, user_in.email)
    password_in_hash = hash_password(user_in.password)
    # check password after hash
    if not user or user.password_hash != password_in_hash:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password incorrect!",
        )

    role = await user_repo.get_role_by_id(db, user.role_id)
    permissions = await user_repo.get_permission_by_role_id(db, user.role_id)

    # tao jwt payload
    jwt_payload = {
        "sub": str(user.user_id),
        "email": user.email,
        "role": role.role_name if role else "GENERAL_USER",
    }

    token_str = create_access_token(jwt_payload)

    user_basic = UserBasicOut(
        user_id=user.user_id,
        email=user.email,
        user_name=user.user_name,
        avatar_url=user.avatar_url,
        created_at=user.created_at,
        role=RoleOut.model_validate(role) if role else None,
        permissions=permissions,
    )

    return TokenResponse(
        access_token=token_str,
        token_type="Bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,  # Đổi ra giây
        user=user_basic,
    )


async def user_logout(token: str):
    """
    Phương thức đăng xuất và add token vào blacklist

    Args:
        token (str): token access
    """
    # dencode token
    payload = decode_access_token(token=token)

    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ hoặc đã hết hạn",
        )

    if await redis_service.is_token_blacklisted(payload["jti"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token này đã được đăng xuất trước đó",
        )

    # save token vao blacklist
    ttl = int(payload["exp"] - time.time())
    await redis_service.add_token_to_blacklist(jti=payload["jti"], ttl_seconds=ttl)


async def get_current_user(db: AsyncSession, token: str) -> User:
    """
    Lấy đối tượng User (ORM model) từ token.

    Args:
        db (AsyncSession): Phiên làm việc DB
        token (str): Access token

    Returns:
        User: Đối tượng User trong database
    """
    info_token = decode_access_token(token=token)
    if not info_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ hoặc đã hết hạn",
        )

    jti = info_token.get("jti")
    raw_sub = info_token.get("sub")
    if not jti or raw_sub is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ hoặc đã hết hạn",
        )
    try:
        sub = int(raw_sub)
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ hoặc đã hết hạn",
        )

    try:
        is_blacklist = await redis_service.is_token_blacklisted(jti)
        pw_changed_at = await redis_service.get_user_password_changed_at(sub)
    except (RedisError, OSError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau",
        )

    if is_blacklist:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token không hợp lệ hoặc đã hết hạn!",
        )

    if pw_changed_at is not None:
        token_ts = info_token.get("iat_ns")
        if token_ts is None:
            raw_iat = info_token.get("iat")
            token_ts = int(raw_iat) * 1_000_000_000 if raw_iat is not None else 0
        if int(token_ts) < pw_changed_at:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token không hợp lệ hoặc đã hết hạn!",
            )

    user = await user_repo.get_user_by_id(db, sub)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Người dùng không tồn tại!"
        )

    return user


async def get_current_user_info(
    db: AsyncSession,
    current_user: User,
) -> UserOut:
    """
    Lấy thông tin người dùng (UserOut) từ đối tượng User đã xác thực.

    Args:
        db (AsyncSession): Phiên làm việc DB
        current_user (User): Đối tượng User đã xác thực qua dependency

    Returns:
        UserOut: Thông tin của người dùng
    """
    role_obj = await user_repo.get_role_by_id(db, current_user.role_id)

    return UserOut(
        user_id=current_user.user_id,
        email=current_user.email,
        user_name=current_user.user_name,
        avatar_url=current_user.avatar_url,
        created_at=current_user.created_at,
        role_id=current_user.role_id,
        role=RoleOut.model_validate(role_obj) if role_obj else None,
    )


async def update_current_user_profile(
    db: AsyncSession,
    current_user: User,
    payload: UserProfileUpdate,
) -> UserOut:
    """
    Cập nhật thông tin cá nhân của người dùng hiện tại và trả về đầy đủ UserOut kèm role.
    """
    await user_repo.update_profile_user(
        db, user_id=current_user.user_id, payload=payload
    )
    await db.refresh(current_user)
    role_obj = await user_repo.get_role_by_id(db, current_user.role_id)

    return UserOut(
        user_id=current_user.user_id,
        email=current_user.email,
        user_name=current_user.user_name,
        avatar_url=current_user.avatar_url,
        created_at=current_user.created_at,
        role_id=current_user.role_id,
        role=RoleOut.model_validate(role_obj) if role_obj else None,
    )


async def change_password(
    db: AsyncSession,
    user_id: int,
    current_password: str,
    new_password: str,
    token: str | None = None,
):
    """
    Thay đổi mật khẩu của người dùng.

    Args:
        db (AsyncSession): Phiên làm việc DB
        user_id (int): ID của người dùng
        current_password (str): Mật khẩu hiện tại
        new_password (str): Mật khẩu mới

    Raises:
        HTTPException: Nếu mật khẩu cũ không đúng hoặc người dùng không tồn tại.
    """
    user = await user_repo.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Người dùng không tồn tại!"
        )
    try:
        validate_password(new_password)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    current_password_hash = hash_password(current_password)

    if user.password_hash != current_password_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu không chính xác!",
        )

    new_password_hash = hash_password(new_password)

    # xác thực mật khaair mới và mật khảu cũ trùng nhau
    if new_password_hash == current_password_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu mới không được trùng với mật khẩu cũ!",
        )

    await user_repo.update_password_user(db, user_id, new_password_hash)

    if token:
        token_payload = decode_access_token(token)
        if token_payload and token_payload.get("jti") and token_payload.get("exp"):
            ttl = int(token_payload["exp"] - time.time())
            try:
                await redis_service.add_token_to_blacklist(
                    jti=token_payload["jti"], ttl_seconds=ttl
                )
            except (RedisError, OSError) as exc:
                logger.warning("Không thể đưa token vào blacklist khi đổi mật khẩu: %s", exc)


async def _send_otp_email_and_cleanup(
    email: str, otp: str, otp_key: str, attempts_key: str
) -> None:
    """Gửi email OTP trong background và dọn key Redis nếu gửi thất bại."""
    try:
        await send_otp_email(email, otp)
    except Exception as exc:
        logger.warning("Gửi email OTP thất bại cho %s: %s", email, exc)
        try:
            await redis_service.delete_key(otp_key)
            await redis_service.delete_key(attempts_key)
        except (RedisError, OSError):
            pass


async def request_password_reset(
    db: AsyncSession,
    email: str,
    background_tasks: BackgroundTasks | None = None,
) -> None:
    """
    Gửi mã OTP đặt lại mật khẩu tới email người dùng.
    Args:
        db (AsyncSession): Phiên làm việc DB
        email (str): Địa chỉ email của người dùng
    """
    email_norm = email.strip().lower()
    user = await user_repo.get_user_by_email(db, email_norm)
    if not user:
        return None

    # kiểm tra request
    otp_key = f"reset_pw:{email_norm}"
    attempts_key = f"reset_otp_attempts:{email_norm}"
    otp = f"{secrets.randbelow(1_000_000):06d}"
    try:
        if await redis_service.get_value(otp_key):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Vui lòng đợi 60 giây trước khi gửi lại mã OTP.",
            )
        await redis_service.set_value(otp_key, otp, expire_seconds=60)
        await redis_service.delete_key(attempts_key)
    except (RedisError, OSError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau",
        )

    if background_tasks is not None:
        background_tasks.add_task(
            _send_otp_email_and_cleanup, email_norm, otp, otp_key, attempts_key
        )
    else:
        try:
            await send_otp_email(email_norm, otp)
        except Exception:
            try:
                await redis_service.delete_key(otp_key)
                await redis_service.delete_key(attempts_key)
            except (RedisError, OSError):
                pass
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Không thể gửi email xác thực, vui lòng kiểm tra cấu hình SMTP.",
            )


async def reset_password(db: AsyncSession, payload: ResetPasswordRequest) -> None:
    """
    Đặt lại mật khẩu mới sau khi người dùng đã xác thực OTP qua /verify-otp.
    """
    email_norm = payload.email.strip().lower()
    verified_key = f"reset_verified:{email_norm}"

    try:
        is_verified = await redis_service.get_value(verified_key)
    except (RedisError, OSError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau",
        )

    if not is_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng xác thực mã OTP trước khi đặt lại mật khẩu!",
        )

    try:
        validate_password(payload.new_password)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    user = await user_repo.get_user_by_email(db, email=email_norm)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Người dùng không tồn tại!",
        )

    await user_repo.update_password_user(
        db, user.user_id, hash_password(payload.new_password)
    )
    try:
        await redis_service.set_user_password_changed_at(
            user.user_id,
            time.time_ns(),
            ttl_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )
    except (RedisError, OSError):
        pass
    try:
        await redis_service.delete_key(verified_key)
    except (RedisError, OSError):
        pass


async def verify_otp(
    payload: VerifyOTPRequest, db: AsyncSession | None = None
) -> bool:
    email_raw = payload.email.strip().lower()
    otp_key = f"reset_pw:{email_raw}"
    attempts_key = f"reset_otp_attempts:{email_raw}"

    try:
        otp = await redis_service.get_value(otp_key)
    except (RedisError, OSError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau",
        )

    if not otp:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã xác thực không đúng hoặc đã hết hạn!",
        )

    if not hmac.compare_digest(otp, payload.reset_code.strip()):
        try:
            attempts = await redis_service.incr_with_ttl(
                attempts_key, expire_seconds=60
            )
            if attempts >= MAX_OTP_VERIFY_ATTEMPTS:
                await redis_service.delete_key(otp_key)
                await redis_service.delete_key(attempts_key)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Bạn đã nhập sai mã OTP quá số lần cho phép. Vui lòng yêu cầu mã OTP mới!",
                )
        except (RedisError, OSError):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã xác thực không chính xác!",
        )

    try:
        await redis_service.set_value(
            f"reset_verified:{email_raw}", "1", expire_seconds=60
        )
        await redis_service.delete_key(otp_key)
        await redis_service.delete_key(attempts_key)
    except (RedisError, OSError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Dịch vụ xác thực tạm thời gián đoạn, vui lòng thử lại sau",
        )

    return True

# thay đổi quyền của người dùng khác
async def update_user_role(
    user_id: int,
    role_id: int,
    db: AsyncSession,
    current_user: User,
) -> UserOut:
    """
    Thay đổi quyền của người dùng (ADMIN)

    Args:
        user_id (int): user_id của người cần được thay đổi
        role_id (int): role_id cần gán
        db (AsyncSession): Phiên làm việc CSDL
        current_user (User): Admin đã xác thực qua dependency
    """
    if user_id == current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể tự thay đổi vai trò của chính mình!",
        )

    # kiểm tra user có tồn tại hay không
    user = await user_repo.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Người dùng không tồn tại!",
        )

    # kiểm tra role mới có tồn tại hay không
    target_role = await user_repo.get_role_by_id(db, role_id)
    if not target_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vai trò không tồn tại!",
        )

    if not target_role.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể gán vai trò đã bị vô hiệu hóa!",
        )

    # gán lại role id cho người dùng đó
    await user_repo.update_role_user(db, user_id, role_id)
    await db.refresh(user)

    return UserOut(
        user_id=user.user_id,
        email=user.email,
        user_name=user.user_name,
        avatar_url=user.avatar_url,
        created_at=user.created_at,
        role_id=user.role_id,
        role=RoleOut.model_validate(target_role),
    )


async def list_users(
    db: AsyncSession,
    q: Optional[str] = None,
    role_id: Optional[int] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[UserOut], PaginationMeta]:
    """Lấy danh sách tài khoản người dùng cho Admin kèm phân trang (chỉ trả UserOut)."""
    users, total = await user_repo.list_users(
        db=db,
        q=q,
        role_id=role_id,
        page=page,
        limit=limit,
    )
    items = [UserOut.model_validate(u) for u in users]
    total_pages = math.ceil(total / limit) if total > 0 else 0
    meta = PaginationMeta(
        page=page,
        limit=limit,
        total_items=total,
        total_pages=total_pages,
    )
    return items, meta