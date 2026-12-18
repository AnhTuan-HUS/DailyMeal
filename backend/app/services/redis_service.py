from typing import Optional, Any
from app.core.redis import get_redis


class RedisService:
    @staticmethod
    async def set_value(
        key: str, value: Any, expire_seconds: Optional[int] = None
    ) -> bool:
        """
        Lưu một giá trị vào Redis với thời gian hết hạn (expire_seconds) tùy chọn.
        """
        client = await get_redis()
        return await client.set(name=key, value=str(value), ex=expire_seconds)

    @staticmethod
    async def get_value(key: str) -> Optional[str]:
        """
        Lấy giá trị từ Redis theo key.
        """
        client = await get_redis()
        return await client.get(name=key)

    @staticmethod
    async def delete_key(key: str) -> bool:
        """
        Xóa một key khỏi Redis.
        """
        client = await get_redis()
        result = await client.delete(key)
        return result > 0

    @staticmethod
    async def add_token_to_blacklist(jti: str, ttl_seconds: int) -> bool:
        """
        Đưa jti token vào danh sách đen (Blacklist) với thời gian sống (TTL)
        bằng thời gian còn lại trước khi token tự hết hạn.
        """
        if ttl_seconds <= 0:
            return True
        key = f"blacklist:{jti}"
        client = await get_redis()
        return await client.set(name=key, value="revoked", ex=ttl_seconds)

    @staticmethod
    async def is_token_blacklisted(jti: str) -> bool:
        """
        Kiểm tra xem token có nằm trong Blacklist (đã đăng xuất) hay không.
        """
        key = f"blacklist:{jti}"
        client = await get_redis()
        exists = await client.exists(key)
        return exists > 0

    @staticmethod
    async def incr_with_ttl(key: str, expire_seconds: int) -> int:
        """
        Tăng bộ đếm trong Redis và gán TTL nếu key mới tạo hoặc chưa có TTL.
        """
        client = await get_redis()
        count = await client.incr(key)
        if count == 1 or await client.ttl(key) == -1:
            await client.expire(key, expire_seconds)
        return int(count)

    @staticmethod
    async def set_user_password_changed_at(
        user_id: int, timestamp_ns: int, ttl_seconds: int
    ) -> bool:
        """
        Lưu mốc thời gian đổi/đặt lại mật khẩu (ns) để vô hiệu hóa các token cũ hơn mốc này.
        """
        if ttl_seconds <= 0:
            return True
        key = f"pw_changed_at:{user_id}"
        client = await get_redis()
        return await client.set(name=key, value=str(timestamp_ns), ex=ttl_seconds)

    @staticmethod
    async def get_user_password_changed_at(user_id: int) -> Optional[int]:
        """
        Lấy mốc thời gian đổi/đặt lại mật khẩu gần nhất (ns) của người dùng.
        """
        key = f"pw_changed_at:{user_id}"
        client = await get_redis()
        value = await client.get(name=key)
        return int(value) if value is not None else None


redis_service = RedisService()
