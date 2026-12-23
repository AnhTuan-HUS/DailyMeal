import asyncio
import re
from typing import List, Optional
from google import genai
from google.genai import types

from app.core.config import settings


class GeminiEmbedder:
    """Tạo vector embedding bằng Google Gemini SDK (google-genai)."""

    def __init__(self) -> None:
        self._client: Optional[genai.Client] = None
        self._cached_api_key: Optional[str] = None

    def is_ready(self) -> bool:
        return bool((settings.GEMINI_API_KEY or "").strip())

    def _get_client(self) -> genai.Client:
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY chưa được cấu hình")
        if self._client is None or self._cached_api_key != api_key:
            self._client = genai.Client(api_key=api_key)
            self._cached_api_key = api_key
        return self._client

    async def embed_texts(
        self,
        texts: List[str],
        task_type: str = "RETRIEVAL_DOCUMENT",
        batch_size: int = 50,
    ) -> List[List[float]]:
        if not texts:
            return []
        client = self._get_client()
        config = types.EmbedContentConfig(
            task_type=task_type,
            output_dimensionality=settings.GEMINI_EMBEDDING_DIM,
        )
        all_vectors: List[List[float]] = []
        for start in range(0, len(texts), batch_size):
            batch = texts[start : start + batch_size]
            for attempt in range(10):
                try:
                    response = await client.aio.models.embed_content(
                        model=settings.GEMINI_EMBEDDING_MODEL,
                        contents=batch,
                        config=config,
                    )
                    break
                except Exception as exc:
                    msg = str(exc)
                    if "PerDay" in msg:
                        raise
                    if attempt < 9 and ("429" in msg or "RESOURCE_EXHAUSTED" in msg or "503" in msg):
                        m = re.search(r"retry in ([\d.]+)s", msg, re.IGNORECASE)
                        wait_s = (float(m.group(1)) + 3.0) if m else min(65.0, float(2 ** (attempt + 1)))
                        await asyncio.sleep(wait_s)
                        continue
                    raise
            all_vectors.extend(list(emb.values) for emb in response.embeddings)
        return all_vectors

    async def embed_query(self, query: str) -> List[float]:
        vectors = await self.embed_texts([query], task_type="RETRIEVAL_QUERY")
        return vectors[0] if vectors else []


embedder = GeminiEmbedder()


async def embed_texts(
    texts: List[str], task_type: str = "RETRIEVAL_DOCUMENT"
) -> List[List[float]]:
    return await embedder.embed_texts(texts, task_type=task_type)


async def embed_query(query: str) -> List[float]:
    return await embedder.embed_query(query)
