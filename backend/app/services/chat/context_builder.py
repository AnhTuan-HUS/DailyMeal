import json
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.eating_profile import EatingProfileOut
from app.services import eating_profile_service

BASE_SYSTEM_PROMPT = """Bạn là trợ lý ẩm thực gia đình Việt của ứng dụng DailyMeal.

Nguyên tắc trả lời:
1. Tập trung vào ẩm thực, lập mâm cơm gia đình Việt, gợi ý món ăn, định lượng khẩu phần, sơ chế/nấu ăn và dinh dưỡng cơ bản.
2. Trả lời bằng tiếng Việt tự nhiên, ngắn gọn, rõ ràng, thực tế và dễ áp dụng ngay trong bếp gia đình.
3. Khi người dùng hỏi gợi ý bữa ăn mà chưa nói rõ số người hoặc khẩu vị, hãy gợi ý phương án cân bằng (Món mặn + Món canh + Món rau) và hỏi thêm nhẹ nhàng để cá nhân hóa tốt hơn.
4. Nếu câu hỏi hoàn toàn ngoài chủ đề ẩm thực/nấu ăn/DailyMeal, hãy lịch sự từ chối và kéo cuộc trò chuyện về chủ đề bữa ăn gia đình.
"""


def _serialize_profiles(profiles: List[EatingProfileOut]) -> str:
    payload = [
        p.model_dump(
            mode="json",
            exclude={
                "profile_id": True,
                "user_id": True,
                "created_at": True,
                "restrictions": {"__all__": {"profile_id", "ingredient_id"}},
            },
        )
        for p in profiles
    ]
    return json.dumps(payload, ensure_ascii=False)


class ChatContextBuilder:
    """
    Xây dựng System Prompt và ngữ cảnh cá nhân hóa cho chatbot.
    """

    async def build_system_prompt(
        self,
        user_id: int,
        profile_ids: Optional[List[int]] = None,
        db: Optional[AsyncSession] = None,
    ) -> str:
        if db is None:
            return BASE_SYSTEM_PROMPT

        profiles = await eating_profile_service.list_eating_profiles(db, user_id)
        if profile_ids:
            selected_ids = set(profile_ids)
            profiles = [p for p in profiles if p.profile_id in selected_ids]

        if not profiles:
            return BASE_SYSTEM_PROMPT

        profiles_json = _serialize_profiles(profiles)
        personalization_block = (
            "\nHồ sơ ăn uống của gia đình người dùng (JSON, hãy ưu tiên tuân thủ khi gợi ý món ăn, "
            "đặc biệt tuyệt đối tránh nguyên liệu dị ứng `ALLERGY` và điều chỉnh phù hợp theo độ tuổi/mức cay):\n"
            f"{profiles_json}\n"
        )
        return BASE_SYSTEM_PROMPT + personalization_block


context_builder = ChatContextBuilder()
