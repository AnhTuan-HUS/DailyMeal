from typing import List, Optional

BASE_SYSTEM_PROMPT = """Bạn là trợ lý ẩm thực gia đình Việt của ứng dụng DailyMeal.

Nguyên tắc trả lời:
1. Tập trung vào ẩm thực, lập mâm cơm gia đình Việt, gợi ý món ăn, định lượng khẩu phần, sơ chế/nấu ăn và dinh dưỡng cơ bản.
2. Trả lời bằng tiếng Việt tự nhiên, ngắn gọn, rõ ràng, thực tế và dễ áp dụng ngay trong bếp gia đình.
3. Khi người dùng hỏi gợi ý bữa ăn mà chưa nói rõ số người hoặc khẩu vị, hãy gợi ý phương án cân bằng (Món mặn + Món canh + Món rau) và hỏi thêm nhẹ nhàng để cá nhân hóa tốt hơn.
4. Nếu câu hỏi hoàn toàn ngoài chủ đề ẩm thực/nấu ăn/DailyMeal, hãy lịch sự từ chối và kéo cuộc trò chuyện về chủ đề bữa ăn gia đình.
"""


class ChatContextBuilder:
    """
    Xây dựng System Prompt và ngữ cảnh cho chatbot.
    """

    async def build_system_prompt(
        self,
        user_id: int,
        profile_ids: Optional[List[int]] = None,
    ) -> str:
        # Giai đoạn 1 (Khung): sử dụng system prompt nền.
        # Giai đoạn 2: truy vấn eating_profile_service.list_eating_profiles(db, user_id)
        # và ghép tóm tắt hộ gia đình (người lớn / trẻ nhỏ / người lớn tuổi / dị ứng) vào đây.
        _ = (user_id, profile_ids)
        return BASE_SYSTEM_PROMPT


context_builder = ChatContextBuilder()
