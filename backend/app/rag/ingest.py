"""
Chuyển dữ liệu raw trong `data/rag/` thành vector bằng `gemini-embedding-2` và nạp vào Qdrant.

Cách chạy (từ thư mục backend, đã bật Qdrant và có GEMINI_API_KEY):
    python -m app.rag.ingest --data-dir ../data/rag
"""

from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
from typing import Dict, List, Tuple
import uuid

from qdrant_client import AsyncQdrantClient
from qdrant_client.models import Distance, PayloadSchemaType, PointStruct, VectorParams

from app.core.config import settings
from app.rag.chunker import chunk_text
from app.rag.embedder import embedder

SOURCE_DIRS: List[Tuple[str, str]] = [
    ("recipes", "recipe"),
    ("troubleshooting", "troubleshooting"),
    ("culinary_tips", "culinary_tips"),
]


def load_and_chunk_documents(data_dir: Path) -> List[Dict[str, str]]:
    """Đọc 3 thư mục dữ liệu và chunk theo chiến lược riêng của từng `source_type`."""
    all_chunks: List[Dict[str, str]] = []

    for folder_name, source_type in SOURCE_DIRS:
        folder = data_dir / folder_name
        if not folder.exists():
            continue
        for jsonl_file in sorted(folder.glob("*.jsonl")):
            for line in jsonl_file.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                content = str(json.loads(line).get("content", "")).strip()
                if not content:
                    continue

                if source_type == "recipe":
                    # 1 món = 1 chunk để không tách rời nguyên liệu và các bước nấu
                    parts = [content]
                elif source_type == "troubleshooting":
                    parts = chunk_text(content, max_chars=1200, overlap_chars=100)
                else:
                    parts = chunk_text(content, max_chars=1200, overlap_chars=150)

                for part in parts:
                    all_chunks.append({"source_type": source_type, "content": part})

    return all_chunks


async def ensure_collection(client: AsyncQdrantClient, recreate: bool = False) -> None:
    """Tạo collection Qdrant + payload index `keyword` cho `source_type`."""
    name = settings.QDRANT_COLLECTION
    exists = await client.collection_exists(name)
    if exists and recreate:
        await client.delete_collection(name)
        exists = False

    if not exists:
        await client.create_collection(
            collection_name=name,
            vectors_config=VectorParams(
                size=settings.GEMINI_EMBEDDING_DIM,
                distance=Distance.COSINE,
            ),
        )
        await client.create_payload_index(
            collection_name=name,
            field_name="source_type",
            field_schema=PayloadSchemaType.KEYWORD,
        )


async def ingest_to_qdrant(
    data_dir: Path,
    batch_size: int = 50,
    start_index: int = 0,
    limit: int | None = None,
    delay_seconds: float = 0.0,
    recreate: bool = False,
) -> int:
    chunks = load_and_chunk_documents(data_dir)
    if start_index > 0:
        chunks = chunks[start_index:]
    if limit is not None:
        chunks = chunks[:limit]

    if not chunks:
        print("Không tìm thấy tài liệu nào để nạp.")
        return 0

    print(
        f"Chuẩn bị embed {len(chunks)} chunks (từ index {start_index}) bằng "
        f"{settings.GEMINI_EMBEDDING_MODEL} (dim={settings.GEMINI_EMBEDDING_DIM}) -> {settings.QDRANT_COLLECTION}..."
    )

    client = AsyncQdrantClient(url=settings.QDRANT_URL, timeout=30.0)
    try:
        await ensure_collection(client, recreate=recreate)
        total = 0
        for start in range(0, len(chunks), batch_size):
            batch = chunks[start : start + batch_size]
            texts = [item["content"] for item in batch]
            vectors = await embedder.embed_texts(
                texts,
                task_type="RETRIEVAL_DOCUMENT",
                batch_size=batch_size,
            )
            if len(vectors) != len(batch):
                raise RuntimeError(
                    f"Số vector trả về ({len(vectors)}) không khớp số chunk ({len(batch)})"
                )
            points = [
                PointStruct(
                    id=str(
                        uuid.uuid5(
                            uuid.NAMESPACE_URL,
                            f"{item['source_type']}::{item['content'][:200]}::{start_index + start + idx}",
                        )
                    ),
                    vector=vec,
                    payload={
                        "source_type": item["source_type"],
                        "content": item["content"],
                    },
                )
                for idx, (item, vec) in enumerate(zip(batch, vectors))
            ]
            await client.upsert(collection_name=settings.QDRANT_COLLECTION, points=points)
            total += len(points)
            print(f"  + Đã nạp {start_index + total} (phiên này {total}/{len(chunks)})", flush=True)
            if delay_seconds > 0 and (start + batch_size) < len(chunks):
                await asyncio.sleep(delay_seconds)
        return total
    finally:
        await client.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Embed dữ liệu RAG bằng gemini-embedding-001 và nạp vào Qdrant")
    parser.add_argument("--data-dir", type=Path, default=Path("../data/rag"))
    parser.add_argument("--batch-size", type=int, default=50)
    parser.add_argument("--start", type=int, default=0, help="Bỏ qua N chunk đầu để nạp tiếp")
    parser.add_argument("--limit", type=int, default=None, help="Giới hạn số chunk để chạy thử")
    parser.add_argument("--delay", type=float, default=0.0, help="Số giây nghỉ giữa mỗi batch (tránh rate limit)")
    parser.add_argument("--recreate", action="store_true", help="Xóa và tạo lại collection trước khi nạp")
    args = parser.parse_args()

    asyncio.run(
        ingest_to_qdrant(
            data_dir=args.data_dir,
            batch_size=args.batch_size,
            start_index=args.start,
            limit=args.limit,
            delay_seconds=args.delay,
            recreate=args.recreate,
        )
    )


if __name__ == "__main__":
    main()
