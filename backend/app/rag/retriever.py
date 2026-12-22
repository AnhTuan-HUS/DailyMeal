from dataclasses import dataclass, field
import logging
from typing import Any, Dict, List, Optional

from qdrant_client import AsyncQdrantClient
from qdrant_client.models import FieldCondition, Filter, MatchAny

from app.core.config import settings
from app.rag.embedder import embedder

logger = logging.getLogger(__name__)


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
                        metadata={k: v for k, v in payload.items() if k not in ("content", "source_type")},
                    )
                )
            return chunks
        except Exception as exc:
            logger.warning("RAG retrieve thất bại (%s); tiếp tục trả lời không kèm RAG", exc)
            return []

    async def close(self) -> None:
        if self._client is not None:
            await self._client.close()
            self._client = None
            self._cached_url = None


rag_retriever = QdrantRagRetriever()
