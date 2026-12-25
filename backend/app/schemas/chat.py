from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

ChatRole = Literal["user", "assistant"]


class ChatMessageItem(BaseModel):
    """Một tin nhắn trong lịch sử hội thoại của phiên chat."""

    role: ChatRole = Field(..., description="Vai trò người gửi: user hoặc assistant")
    content: str = Field(..., description="Nội dung tin nhắn")
    created_at: datetime = Field(..., description="Thời điểm tạo tin nhắn (UTC)")


class ChatMessageRequest(BaseModel):
    """Payload gửi tin nhắn tới trợ lý chatbot DailyMeal."""

    message: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="Nội dung câu hỏi hoặc yêu cầu của người dùng",
    )
    session_id: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=64,
        pattern=r"^[a-zA-Z0-9_-]+$",
        description="Mã phiên hội thoại (bỏ trống để hệ thống tự tạo phiên mới)",
    )
    profile_ids: List[int] = Field(
        default_factory=list,
        description="Danh sách ID hồ sơ ăn uống gia đình (để sẵn cho giai đoạn cá nhân hóa khẩu phần)",
    )

    model_config = ConfigDict(str_strip_whitespace=True)


class ChatMessageResponse(BaseModel):
    """Kết quả phản hồi từ trợ lý chatbot."""

    session_id: str = Field(..., description="Mã phiên hội thoại đang sử dụng")
    reply: str = Field(..., description="Nội dung phản hồi từ trợ lý AI")


class ChatSessionHistoryOut(BaseModel):
    """Lịch sử hội thoại của một phiên chat."""

    session_id: str = Field(..., description="Mã phiên hội thoại")
    messages: List[ChatMessageItem] = Field(
        default_factory=list, description="Danh sách tin nhắn theo thứ tự thời gian"
    )
    total_messages: int = Field(..., ge=0, description="Tổng số tin nhắn trong phiên")
