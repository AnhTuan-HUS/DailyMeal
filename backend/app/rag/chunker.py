from typing import List


def chunk_text(
    text: str,
    max_chars: int = 1200,
    overlap_chars: int = 150,
) -> List[str]:
    """
    Tách nội dung văn bản raw thành các chunk gọn theo heading/đoạn văn.
    Nếu có dòng tiêu đề đầu tiên ngắn (<= 160 ký tự), gắn vào các chunk sau để giữ ngữ cảnh.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    lines = cleaned.splitlines()
    title_prefix = ""
    if lines and 0 < len(lines[0].strip()) <= 160:
        title_prefix = lines[0].strip()

    paragraphs = [p.strip() for p in cleaned.split("\n\n") if p.strip()]
    chunks: List[str] = []
    current = ""

    for para in paragraphs:
        if len(para) > max_chars:
            if current:
                chunks.append(current.strip())
                current = ""
            # Cắt theo cửa sổ có overlap đối với đoạn quá dài
            step = max(200, max_chars - overlap_chars)
            for start in range(0, len(para), step):
                part = para[start : start + max_chars].strip()
                if part:
                    chunks.append(part)
            continue

        candidate = f"{current}\n\n{para}" if current else para
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                chunks.append(current.strip())
            tail = current[-overlap_chars:].strip() if (overlap_chars > 0 and current) else ""
            current = f"{tail}\n\n{para}" if tail and len(tail) + len(para) + 2 <= max_chars else para

    if current.strip():
        chunks.append(current.strip())

    # Gắn lại dòng tiêu đề ở đầu các chunk tiếp theo nếu chưa có
    if title_prefix and len(chunks) > 1:
        normalized: List[str] = [chunks[0]]
        for ch in chunks[1:]:
            if title_prefix.lower() not in ch[: len(title_prefix) + 10].lower():
                normalized.append(f"{title_prefix}\n\n{ch}")
            else:
                normalized.append(ch)
        return normalized

    return chunks
