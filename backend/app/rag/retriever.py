from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class RagChunk:
    """Một đoạn tài liệu tri thức được truy xuất từ kho RAG."""

    doc_id: str
    source_type: str  # "recipe" | "troubleshooting" | "culinary_tips"
    title: str
    content: str
    score: float = 0.0
    metadata: Dict[str, Any] = field(default_factory=dict)


class RagRetriever:
    """Giao diện truy xuất tài liệu RAG (sẵn sàng cắm pgvector/keyword ở bước tiếp theo)."""

    async def retrieve(
        self,
        query: str,
        top_k: int = 4,
        source_types: Optional[List[str]] = None,
    ) -> List[RagChunk]:
        return []


rag_retriever = RagRetriever()
