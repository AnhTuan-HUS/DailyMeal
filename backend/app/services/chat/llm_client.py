import asyncio
import inspect
from typing import AsyncGenerator, List, Optional, Tuple
from fastapi import HTTPException, status
from google import genai
from google.genai import types

from app.core.config import settings
from app.schemas.chat import ChatMessageItem


class GeminiLLMClient:
    """Lớp bọc Google Gemini SDK (google-genai) cho chatbot DailyMeal."""

    def __init__(self) -> None:
        self._client: Optional[genai.Client] = None

    @staticmethod
    def _ensure_api_key() -> str:
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Chatbot chưa được cấu hình GEMINI_API_KEY trên máy chủ.",
            )
        return api_key

    def ensure_ready(self) -> str:
        """Kiểm tra điều kiện sẵn sàng trước khi gọi Gemini hoặc mở SSE stream."""
        return self._ensure_api_key()

    def _get_client(self, api_key: str) -> genai.Client:
        if self._client is None or self._cached_api_key != api_key:
            self._client = genai.Client(api_key=api_key)
            self._cached_api_key = api_key
        return self._client

    @staticmethod
    def _build_config(system_prompt: str) -> types.GenerateContentConfig:
        return types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=0.3,
        )

    @staticmethod
    def _build_contents(
        history: List[ChatMessageItem],
        user_message: str,
    ) -> List[types.Content]:
        """Đóng gói các request-response trong cuôcj hội thoại

        Args:
            history (List[ChatMessageItem]): danh sách các hội thoại cũ
            user_message (str): request hiện tại 

        Returns:
            List[types.Content]: 
        """
        contents: List[types.Content] = []
        for item in history:
            gemini_role = "model" if item.role == "assistant" else "user"
            contents.append(
                types.Content(
                    role=gemini_role,
                    parts=[types.Part.from_text(text=item.content)],
                )
            )
        contents.append(
            types.Content(
                role="user",
                parts=[types.Part.from_text(text=user_message)],
            )
        )
        return contents

    async def generate_reply(
        self,
        system_prompt: str,
        history: List[ChatMessageItem],
        user_message: str,
    ) -> Tuple[str, str]:
        """Sinh câu trả lời tiếp theo dựa trên các ngữ cảnh lịch sử

        Args:
            system_prompt (str): promt hệ thống  
            history (List[ChatMessageItem]): danh sách các hội thoại cũ
            user_message (str): request hiện tại 

        Returns:
            Tuple[str, str]: response (reply_text, model_name)
        """
        api_key = self.ensure_ready()
        model_name = settings.GEMINI_MODEL
        contents = self._build_contents(history=history, user_message=user_message)
        config = self._build_config(system_prompt)
        client = self._get_client(api_key)

        try:
            response = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=config,
                ),
                timeout=settings.GEMINI_TIMEOUT_SECONDS,
            )
        except asyncio.TimeoutError as exc:
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Dịch vụ AI phản hồi quá thời gian quy định. Vui lòng thử lại.",
            ) from exc
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Không thể nhận phản hồi từ dịch vụ AI: {exc}",
            ) from exc

        reply_text = (response.text or "").strip()
        if not reply_text:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Dịch vụ AI không trả về nội dung phản hồi hợp lệ.",
            )

        return reply_text, model_name

    async def generate_reply_stream(
        self,
        system_prompt: str,
        history: List[ChatMessageItem],
        user_message: str,
    ) -> AsyncGenerator[str, None]:
        """
        Sinh phản hồi dưới dạng stream dựa trên các ngữ cảnh lịch sử

        Args:
            system_prompt (str): prompt hệ thống
            history (List[ChatMessageItem]): danh sách các hội thoại cũ
            user_message (str): request hiện tại

        Yields:
            AsyncGenerator[str, None]: stream phản hồi
        """
        api_key = self.ensure_ready()
        model_name = settings.GEMINI_MODEL
        contents = self._build_contents(history=history, user_message=user_message)
        config = self._build_config(system_prompt)
        client = self._get_client(api_key)

        try:
            stream = client.aio.models.generate_content_stream(
                model=model_name,
                contents=contents,
                config=config,
            )
            if inspect.isawaitable(stream):
                stream = await asyncio.wait_for(
                    stream,
                    timeout=settings.GEMINI_TIMEOUT_SECONDS,
                )

            iterator = stream.__aiter__()
            while True:
                try:
                    chunk = await asyncio.wait_for(
                        iterator.__anext__(),
                        timeout=settings.GEMINI_TIMEOUT_SECONDS,
                    )
                except StopAsyncIteration:
                    break

                text = getattr(chunk, "text", None) or ""
                if text:
                    yield text
        except asyncio.TimeoutError as exc:
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Dịch vụ AI phản hồi quá thời gian quy định. Vui lòng thử lại.",
            ) from exc
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Không thể nhận phản hồi stream từ dịch vụ AI: {exc}",
            ) from exc


llm_client = GeminiLLMClient()
