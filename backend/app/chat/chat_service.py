from datetime import datetime, timezone
import json
import logging
from typing import AsyncGenerator, Dict, List, Optional, Tuple
import uuid

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.chat import (
    ChatMessageItem,
    ChatMessageRequest,
    ChatMessageResponse,
    ChatSessionHistoryOut,
)
from app.chat.context_builder import context_builder
from app.chat.llm_client import llm_client
from app.chat.memory_store import memory_store
from app.rag import rag_retriever

logger = logging.getLogger(__name__)


def _format_sse(event: str, data: Dict[str, object]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


class ChatService:
    """Service điều phối luồng xử lý chatbot DailyMeal."""

    async def send_message(
        self,
        user_id: int,
        payload: ChatMessageRequest,
        db: Optional[AsyncSession] = None,
    ) -> ChatMessageResponse:
        await memory_store.check_rate_limit(user_id=user_id)

        session_id = payload.session_id or uuid.uuid4().hex
        history = await memory_store.get_history(user_id=user_id, session_id=session_id)

        system_prompt = await context_builder.build_system_prompt(
            user_id=user_id,
            profile_ids=payload.profile_ids,
            db=db,
        )
        rag_chunks = await rag_retriever.retrieve(payload.message)
        augmented_message = context_builder.build_user_message_with_rag(
            payload.message, rag_chunks
        )

        reply_text, _ = await llm_client.generate_reply(
            system_prompt=system_prompt,
            history=history,
            user_message=augmented_message,
        )

        now = datetime.now(timezone.utc)
        await memory_store.append_messages(
            user_id=user_id,
            session_id=session_id,
            new_messages=[
                ChatMessageItem(role="user", content=payload.message, created_at=now),
                ChatMessageItem(role="assistant", content=reply_text, created_at=now),
            ],
        )

        return ChatMessageResponse(
            session_id=session_id,
            reply=reply_text,
        )

    async def prepare_stream(
        self,
        user_id: int,
        payload: ChatMessageRequest,
        db: Optional[AsyncSession] = None,
    ) -> Tuple[str, List[ChatMessageItem], str]:
        await memory_store.check_rate_limit(user_id=user_id)
        llm_client.ensure_ready()

        session_id = payload.session_id or uuid.uuid4().hex
        history = await memory_store.get_history(user_id=user_id, session_id=session_id)
        system_prompt = await context_builder.build_system_prompt(
            user_id=user_id,
            profile_ids=payload.profile_ids,
            db=db,
        )
        return session_id, history, system_prompt

    async def stream_events(
        self,
        user_id: int,
        session_id: str,
        history: List[ChatMessageItem],
        system_prompt: str,
        user_message: str,
    ) -> AsyncGenerator[str, None]:
        yield _format_sse("meta", {"session_id": session_id})

        chunks: List[str] = []
        try:
            rag_chunks = await rag_retriever.retrieve(user_message)
            augmented_message = context_builder.build_user_message_with_rag(
                user_message, rag_chunks
            )
            async for chunk in llm_client.generate_reply_stream(
                system_prompt=system_prompt,
                history=history,
                user_message=augmented_message,
            ):
                chunks.append(chunk)
                yield _format_sse("delta", {"content": chunk})

            full_reply = "".join(chunks).strip()
            if not full_reply:
                yield _format_sse(
                    "error",
                    {"detail": "Dịch vụ AI không trả về nội dung phản hồi hợp lệ."},
                )
                return

            now = datetime.now(timezone.utc)
            await memory_store.append_messages(
                user_id=user_id,
                session_id=session_id,
                new_messages=[
                    ChatMessageItem(role="user", content=user_message, created_at=now),
                    ChatMessageItem(role="assistant", content=full_reply, created_at=now),
                ],
            )
            yield _format_sse("done", {"session_id": session_id, "reply": full_reply})
        except HTTPException as exc:
            logger.warning(
                "Chat stream HTTP error for user_id=%s session_id=%s: %s",
                user_id,
                session_id,
                exc.detail,
            )
            yield _format_sse("error", {"detail": str(exc.detail)})
        except Exception:
            logger.exception(
                "Unexpected chat stream error for user_id=%s session_id=%s",
                user_id,
                session_id,
            )
            yield _format_sse(
                "error",
                {"detail": "Đã xảy ra lỗi trong quá trình phản hồi."},
            )

    async def get_session_history(
        self,
        user_id: int,
        session_id: str,
    ) -> ChatSessionHistoryOut:
        messages = await memory_store.get_history(user_id=user_id, session_id=session_id)
        return ChatSessionHistoryOut(
            session_id=session_id,
            messages=messages,
            total_messages=len(messages),
        )

    async def delete_session(
        self,
        user_id: int,
        session_id: str,
    ) -> bool:
        return await memory_store.delete_session(user_id=user_id, session_id=session_id)


chat_service = ChatService()
