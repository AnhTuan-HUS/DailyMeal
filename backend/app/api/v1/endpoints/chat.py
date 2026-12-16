from fastapi import APIRouter, Depends, Path
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.chat import (
    ChatMessageRequest,
    ChatMessageResponse,
    ChatSessionHistoryOut,
)
from app.schemas.common import ResponseEnvelope
from app.services.chat import chat_service

router = APIRouter()
SESSION_ID_PATTERN = r"^[a-zA-Z0-9_-]+$"


@router.post(
    "/messages",
    response_model=ResponseEnvelope[ChatMessageResponse],
    summary="Gửi tin nhắn cho trợ lý chatbot",
    description="Gửi câu hỏi tới trợ lý ẩm thực DailyMeal; tự động tạo session_id mới nếu chưa truyền và lưu ngữ cảnh ngắn hạn trên Redis",
)
async def send_chat_message(
    payload: ChatMessageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ChatMessageResponse]:
    data = await chat_service.send_message(
        user_id=current_user.user_id,
        payload=payload,
        db=db,
    )
    return ResponseEnvelope(
        success=True,
        message="Phản hồi chatbot thành công",
        data=data,
    )


@router.post(
    "/messages/stream",
    summary="Gửi tin nhắn và nhận phản hồi dạng stream (SSE)",
    description="Gửi câu hỏi tới trợ lý ẩm thực DailyMeal và nhận luồng sự kiện Server-Sent Events (meta, delta, done, error)",
)
async def stream_chat_message(
    payload: ChatMessageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> StreamingResponse:
    session_id, history, system_prompt = await chat_service.prepare_stream(
        user_id=current_user.user_id,
        payload=payload,
        db=db,
    )
    return StreamingResponse(
        chat_service.stream_events(
            user_id=current_user.user_id,
            session_id=session_id,
            history=history,
            system_prompt=system_prompt,
            user_message=payload.message,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get(
    "/sessions/{session_id}",
    response_model=ResponseEnvelope[ChatSessionHistoryOut],
    summary="Xem lịch sử phiên chat",
    description="Lấy danh sách tin nhắn đang lưu trên Redis của một phiên chat thuộc người dùng hiện tại",
)
async def get_chat_session_history(
    session_id: str = Path(
        ...,
        min_length=1,
        max_length=64,
        pattern=SESSION_ID_PATTERN,
        description="Mã phiên hội thoại",
    ),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[ChatSessionHistoryOut]:
    data = await chat_service.get_session_history(
        user_id=current_user.user_id,
        session_id=session_id,
    )
    return ResponseEnvelope(
        success=True,
        message="Lấy lịch sử phiên chat thành công",
        data=data,
    )


@router.delete(
    "/sessions/{session_id}",
    response_model=ResponseEnvelope[None],
    summary="Xóa phiên chat",
    description="Xóa toàn bộ lịch sử hội thoại của phiên chat khỏi Redis để bắt đầu cuộc trò chuyện mới",
)
async def delete_chat_session(
    session_id: str = Path(
        ...,
        min_length=1,
        max_length=64,
        pattern=SESSION_ID_PATTERN,
        description="Mã phiên hội thoại cần xóa",
    ),
    current_user: User = Depends(get_current_user),
) -> ResponseEnvelope[None]:
    deleted = await chat_service.delete_session(
        user_id=current_user.user_id,
        session_id=session_id,
    )
    msg = (
        f"Đã xóa phiên chat {session_id}"
        if deleted
        else f"Phiên chat {session_id} không tồn tại hoặc đã hết hạn"
    )
    return ResponseEnvelope(
        success=True,
        message=msg,
        data=None,
    )
