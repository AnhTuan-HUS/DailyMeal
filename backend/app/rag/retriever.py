from dataclasses import dataclass, field
import logging
import re
from typing import Any, Dict, List, Optional

from qdrant_client import AsyncQdrantClient
from qdrant_client.models import FieldCondition, Filter, MatchAny

from app.core.config import settings
from app.rag.embedder import embedder

logger = logging.getLogger(__name__)

_TROUBLE_RE = re.compile(
    r"("
    r"bị mặn|bị cay|bị khê|bị cháy|bị nhão|bị sống|bị đục|bị tanh|bị hôi|bị đắng|"
    r"bị chua|bị dai|bị khô|bị nát|bị thâm|dính chảo|vón cục|tách dầu|chữa cháy|"
    r"cứu món|khắc phục|lỡ tay|sự cố|khử mùi"
    r")",
    re.IGNORECASE,
)
_RECIPE_RE = re.compile(
    r"("
    r"cách nấu|cách làm|công thức|nguyên liệu.*món|hướng dẫn nấu|món .* gồm gì|"
    r"nấu món|làm món|chế biến món|gợi ý món|ăn gì"
    r")",
    re.IGNORECASE,
)
_TIPS_RE = re.compile(
    r"("
    r"mẹo|cách chọn|sơ chế|bảo quản|ngăn mát|ngăn đông|rã đông|thay thế|"
    r"quy đổi|thìa canh|thìa cà phê|phân biệt|kinh nghiệm|giữ tươi"
    r")",
    re.IGNORECASE,
)


def route_query(query: str) -> Optional[Dict[str, int]]:
    """
    Phân loại nhanh ý định câu hỏi để lấy quota tài liệu theo từng `source_type`.
    Trả `None` nếu là câu hỏi chung (tìm đều trên cả 3 nguồn).
    """
    if _TROUBLE_RE.search(query):
        return {"troubleshooting": 3, "culinary_tips": 1}
    if _RECIPE_RE.search(query):
        return {"recipe": 3, "culinary_tips": 1}
    if _TIPS_RE.search(query):
        return {"culinary_tips": 3, "troubleshooting": 1}
    return None


@dataclass
class RagChunk:
    """Một đoạn tài liệu tri thức được truy xuất từ Qdrant."""

    doc_id: str
    source_type: str  # "recipe" | "troubleshooting" | "culinary_tips"
    content: str
    score: float = 0.0
    metadata: Dict[str, Any] = field(default_factory=dict)


class QdrantRagRetriever:
    """Truy xuất Top-K đoạn tài liệu liên quan từ Qdrant theo cosine similarity."""

    def __init__(self) -> None:
        self._client: Optional[AsyncQdrantClient] = None
        self._cached_url: Optional[str] = None

    def _get_client(self) -> AsyncQdrantClient:
        url = settings.QDRANT_URL
        if self._client is None or self._cached_url != url:
            self._client = AsyncQdrantClient(url=url, timeout=10.0)
            self._cached_url = url
        return self._client

    async def _search_with_vector(
        self,
        query_vector: List[float],
        limit: int,
        source_types: Optional[List[str]],
        score_threshold: float,
    ) -> List[RagChunk]:
        query_filter = None
        if source_types:
            query_filter = Filter(
                must=[
                    FieldCondition(
                        key="source_type",
                        match=MatchAny(any=source_types),
                    )
                ]
            )
        client = self._get_client()
        result = await client.query_points(
            collection_name=settings.QDRANT_COLLECTION,
            query=query_vector,
            query_filter=query_filter,
            limit=limit,
            score_threshold=score_threshold,
            with_payload=True,
        )
        chunks: List[RagChunk] = []
        for pt in result.points:
            payload = pt.payload or {}
            content = str(payload.get("content", "")).strip()
            if not content:
                continue
            chunks.append(
                RagChunk(
                    doc_id=str(pt.id),
                    source_type=str(payload.get("source_type", "general")),
                    content=content,
                    score=float(pt.score or 0.0),
                    metadata={
                        k: v for k, v in payload.items() if k not in ("content", "source_type")
                    },
                )
            )
        return chunks

    async def retrieve(
        self,
        query: str,
        top_k: Optional[int] = None,
        source_types: Optional[List[str]] = None,
        score_threshold: float = 0.35,
    ) -> List[RagChunk]:
        cleaned = (query or "").strip()
        if not cleaned or not embedder.is_ready():
            return []

        limit = top_k or settings.RAG_TOP_K
        try:
            query_vector = await embedder.embed_query(cleaned)
            if not query_vector:
                return []

            if source_types:
                return await self._search_with_vector(
                    query_vector, limit, source_types, score_threshold
                )

            quotas = route_query(cleaned)
            if not quotas:
                return await self._search_with_vector(
                    query_vector, limit, None, score_threshold
                )

            results: List[RagChunk] = []
            seen_ids: set[str] = set()
            for stype, q_limit in quotas.items():
                found = await self._search_with_vector(
                    query_vector, q_limit, [stype], score_threshold
                )
                for chunk in found:
                    if chunk.doc_id not in seen_ids:
                        seen_ids.add(chunk.doc_id)
                        results.append(chunk)
            return results[:limit]
        except Exception as exc:
            logger.warning("RAG retrieve thất bại (%s); tiếp tục trả lời không kèm RAG", exc)
            return []

    async def close(self) -> None:
        if self._client is not None:
            await self._client.close()
            self._client = None
            self._cached_url = None


rag_retriever = QdrantRagRetriever()
