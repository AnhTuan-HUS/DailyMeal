import json
from typing import List

from fastapi import HTTPException, status

from app.core.config import settings
from app.core.redis import get_redis
from app.schemas.chat import ChatMessageItem


class ChatMemoryStore:
    """Lưu trữ lịch sử hội thoại ngắn hạn theo phiên trên Redis."""

    @staticmethod
    def _build_key(user_id: int, session_id: str) -> str:
        return f"chat:session:{user_id}:{session_id}"

    async def get_history(self, user_id: int, session_id: str) -> List[ChatMessageItem]:
        """
        lấy danh sách tin nhắn trong phiên chat của người dùng từ Redis
        Args:
            user_id (int): _id của người dùng
            session_id (str): mã phiên chat

        Returns:
            List[ChatMessageItem]: danh sách tin nhắn trong phiên chat, theo thứ tự thời gian
        """
        client = await get_redis()
        raw = await client.get(self._build_key(user_id, session_id))
        if not raw:
            return []

        try:
            items = json.loads(raw)
            if not isinstance(items, list):
                return []
            return [ChatMessageItem.model_validate(item) for item in items]
        except (json.JSONDecodeError, ValueError):
            return []

    async def append_messages(
        self,
        user_id: int,
        session_id: str,
        new_messages: List[ChatMessageItem],
    ) -> List[ChatMessageItem]:
        """
        Thêm 1 tin nhắn vào redis

        Args:
            user_id (int): _id của người dùng
            session_id (str): mã phiên chat
            new_messages (List[ChatMessageItem]): danh sách tin nhắn mới

        Returns:
            List[ChatMessageItem]: danh sách tin nhắn sau khi đã cập nhật
        """
        history = await self.get_history(user_id, session_id)
        updated = (history + new_messages)[-settings.CHAT_MAX_HISTORY_MESSAGES :]

        payload = json.dumps(
            [msg.model_dump(mode="json") for msg in updated],
            ensure_ascii=False,
        )
        client = await get_redis()
        await client.set(
            name=self._build_key(user_id, session_id),
            value=payload,
            ex=settings.CHAT_SESSION_TTL_SECONDS,
        )
        return updated

    async def delete_session(self, user_id: int, session_id: str) -> bool:
        """xoá session

        Args:
            user_id (int): _id của người dùng
            session_id (str): mã phiên chat

        Returns:
            bool: True nếu đã xoá thành công, False nếu phiên chat không tồn tại
        """
        client = await get_redis()
        deleted = await client.delete(self._build_key(user_id, session_id))
        return deleted > 0

    @staticmethod
    async def _incr_rate_counter(client, key: str, ttl_seconds: int) -> int:
        """
        đếm rate limit chat của người dùng

        Args:
            client: Redis client
            key (str): key bộ đếm trong Redis
            ttl_seconds (int): thời gian tồn tại của cửa sổ rate limit (giây)
        """
        count = int(await client.incr(key))
        # khởi tạo key ban đầu với TTL nếu key chưa tồn tại hoặc đã hết hạn
        if count == 1 or await client.ttl(key) == -1:
            await client.expire(key, ttl_seconds)
        return count

    async def check_rate_limit(self, user_id: int) -> None:
        client = await get_redis()

        # kiểm tra giới hạn số lượt chat trong 1 phút
        if settings.CHAT_RATE_LIMIT_PER_MINUTE > 0:
            minute_key = f"chat:rate:min:{user_id}"
            minute_count = await self._incr_rate_counter(client, minute_key, 60)
            if minute_count > settings.CHAT_RATE_LIMIT_PER_MINUTE:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Bạn gửi tin nhắn quá nhanh. Vui lòng thử lại sau ít phút.",
                )

        # kiểm tra giới hạn số lượt chat trong 1 ngày
        if settings.CHAT_RATE_LIMIT_PER_DAY > 0:
            day_key = f"chat:rate:day:{user_id}"
            day_count = await self._incr_rate_counter(client, day_key, 86400)
            if day_count > settings.CHAT_RATE_LIMIT_PER_DAY:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Bạn đã đạt giới hạn số lượt chat trong ngày. Vui lòng quay lại vào ngày mai.",
                )


memory_store = ChatMemoryStore()
