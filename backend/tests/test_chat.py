import asyncio
import json
from types import SimpleNamespace
from typing import Dict, List, Optional, Tuple
import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.schemas.chat import ChatMessageItem
from app.chat import llm_client as llm_module
from app.chat import memory_store as memory_module


class FakeRedis:
    """In-memory Redis giả lập cho unit/integration test không phụ thuộc Redis thật."""

    def __init__(self) -> None:
        self._store: Dict[str, str] = {}
        self._ttls: Dict[str, int] = {}
        self.last_ttl: Optional[int] = None

    async def get(self, name: str) -> Optional[str]:
        return self._store.get(name)

    async def set(self, name: str, value: str, ex: Optional[int] = None) -> bool:
        self._store[name] = value
        self.last_ttl = ex
        if ex is not None:
            self._ttls[name] = ex
        return True

    async def delete(self, key: str) -> int:
        self._ttls.pop(key, None)
        return 1 if self._store.pop(key, None) is not None else 0

    async def incr(self, key: str) -> int:
        current = int(self._store.get(key, "0")) + 1
        self._store[key] = str(current)
        return current

    async def ttl(self, key: str) -> int:
        if key not in self._store:
            return -2
        return self._ttls.get(key, -1)

    async def expire(self, key: str, seconds: int) -> bool:
        if key not in self._store:
            return False
        self._ttls[key] = seconds
        return True


def _parse_sse_events(raw_body: str) -> List[Tuple[str, dict]]:
    events: List[Tuple[str, dict]] = []
    for block in raw_body.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = ""
        data_line = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line.split(":", 1)[1].strip()
            elif line.startswith("data:"):
                data_line = line.split(":", 1)[1].strip()
        if event_name and data_line:
            events.append((event_name, json.loads(data_line)))
    return events


@pytest.fixture
def fake_redis(monkeypatch):
    redis = FakeRedis()

    async def _get_fake_redis():
        return redis

    monkeypatch.setattr(memory_module, "get_redis", _get_fake_redis)
    return redis


@pytest.fixture
def auth_user_override(db_session):
    fake_user = SimpleNamespace(user_id=101, email="chef@dailymeal.vn")
    prev_user = app.dependency_overrides.get(get_current_user)
    prev_db = app.dependency_overrides.get(get_db)

    async def _override_get_db():
        yield db_session

    app.dependency_overrides[get_current_user] = lambda: fake_user
    app.dependency_overrides[get_db] = _override_get_db
    try:
        yield fake_user
    finally:
        if prev_user is None:
            app.dependency_overrides.pop(get_current_user, None)
        else:
            app.dependency_overrides[get_current_user] = prev_user
        if prev_db is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev_db


@pytest.mark.asyncio
async def test_chat_requires_authentication():
    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.post(
            "/api/v1/chat/messages",
            json={"message": "Tối nay ăn gì?"},
        )
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_chat_full_session_lifecycle(monkeypatch, fake_redis, auth_user_override):
    recorded_calls: List[Tuple[str, List[ChatMessageItem], str]] = []

    async def _fake_generate_reply(
        system_prompt: str,
        history: List[ChatMessageItem],
        user_message: str,
    ) -> Tuple[str, str]:
        recorded_calls.append((system_prompt, list(history), user_message))
        return f"Gợi ý cho: {user_message}", "gemini-2.5-flash"

    monkeypatch.setattr(llm_module.llm_client, "generate_reply", _fake_generate_reply)

    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        # 1. Gửi tin nhắn đầu tiên (tự tạo session_id)
        res1 = await client.post(
            "/api/v1/chat/messages",
            json={"message": "Nhà mình 4 người tối nay ăn gì?"},
        )
        assert res1.status_code == 200
        body1 = res1.json()
        assert body1["success"] is True
        data1 = body1["data"]
        session_id = data1["session_id"]
        assert session_id
        assert set(data1.keys()) == {"session_id", "reply"}
        assert data1["reply"] == "Gợi ý cho: Nhà mình 4 người tối nay ăn gì?"
        assert len(recorded_calls[0][1]) == 0  # Chưa có history ở lượt 1
        assert fake_redis.last_ttl == settings.CHAT_SESSION_TTL_SECONDS

        # 2. Gửi tin nhắn thứ 2 cùng session_id → phải truyền history lượt 1 vào LLM
        res2 = await client.post(
            "/api/v1/chat/messages",
            json={
                "session_id": session_id,
                "message": "Đổi món canh thành canh chua nhé",
            },
        )
        assert res2.status_code == 200
        data2 = res2.json()["data"]
        assert data2["session_id"] == session_id
        assert len(recorded_calls[1][1]) == 2
        assert recorded_calls[1][1][0].role == "user"
        assert recorded_calls[1][1][1].role == "assistant"

        # 3. Xem lại lịch sử phiên
        res_hist = await client.get(f"/api/v1/chat/sessions/{session_id}")
        assert res_hist.status_code == 200
        hist_data = res_hist.json()["data"]
        assert hist_data["session_id"] == session_id
        assert hist_data["total_messages"] == 4
        assert [m["role"] for m in hist_data["messages"]] == [
            "user",
            "assistant",
            "user",
            "assistant",
        ]

        # 4. Xóa phiên chat
        res_del = await client.delete(f"/api/v1/chat/sessions/{session_id}")
        assert res_del.status_code == 200
        assert res_del.json()["success"] is True

        # 5. Kiểm tra lại sau khi xóa
        res_after = await client.get(f"/api/v1/chat/sessions/{session_id}")
        assert res_after.status_code == 200
        assert res_after.json()["data"]["total_messages"] == 0


@pytest.mark.asyncio
async def test_chat_stream_success_and_persists_history(
    monkeypatch, fake_redis, auth_user_override
):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-api-key")

    async def _fake_stream(
        system_prompt: str,
        history: List[ChatMessageItem],
        user_message: str,
    ):
        assert len(history) == 0
        yield "Gợi ý "
        yield "mâm cơm 3 món"

    monkeypatch.setattr(llm_module.llm_client, "generate_reply_stream", _fake_stream)

    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.post(
            "/api/v1/chat/messages/stream",
            json={"message": "Tối nay ăn gì?"},
        )
        assert res.status_code == 200
        assert res.headers["content-type"].startswith("text/event-stream")
        assert res.headers.get("x-accel-buffering") == "no"

        events = _parse_sse_events(res.text)
        assert [name for name, _ in events] == ["meta", "delta", "delta", "done"]

        session_id = events[0][1]["session_id"]
        assert events[1][1]["content"] == "Gợi ý "
        assert events[2][1]["content"] == "mâm cơm 3 món"
        assert events[3][1] == {
            "session_id": session_id,
            "reply": "Gợi ý mâm cơm 3 món",
        }

        res_hist = await client.get(f"/api/v1/chat/sessions/{session_id}")
        assert res_hist.status_code == 200
        hist = res_hist.json()["data"]
        assert hist["total_messages"] == 2
        assert hist["messages"][0]["content"] == "Tối nay ăn gì?"
        assert hist["messages"][1]["content"] == "Gợi ý mâm cơm 3 món"


@pytest.mark.asyncio
async def test_chat_stream_requires_api_key_returns_503(
    monkeypatch, fake_redis, auth_user_override
):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")

    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.post(
            "/api/v1/chat/messages/stream",
            json={"message": "Tối nay ăn gì?"},
        )
    assert res.status_code == 503


@pytest.mark.asyncio
async def test_chat_stream_midstream_error_emits_error_event_without_saving_history(
    monkeypatch, fake_redis, auth_user_override
):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-api-key")

    async def _failing_stream(
        system_prompt: str,
        history: List[ChatMessageItem],
        user_message: str,
    ):
        yield "Phần đầu "
        raise HTTPException(status_code=502, detail="Lỗi kết nối Gemini")

    monkeypatch.setattr(llm_module.llm_client, "generate_reply_stream", _failing_stream)

    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.post(
            "/api/v1/chat/messages/stream",
            json={"session_id": "err_sess", "message": "Gợi ý canh chua"},
        )
        assert res.status_code == 200
        events = _parse_sse_events(res.text)
        assert [name for name, _ in events] == ["meta", "delta", "error"]
        assert events[2][1]["detail"] == "Lỗi kết nối Gemini"

        res_hist = await client.get("/api/v1/chat/sessions/err_sess")
        assert res_hist.status_code == 200
        assert res_hist.json()["data"]["total_messages"] == 0


@pytest.mark.asyncio
async def test_chat_rate_limit_per_minute_blocks_messages_and_stream(
    monkeypatch, fake_redis, auth_user_override
):
    monkeypatch.setattr(settings, "CHAT_RATE_LIMIT_PER_MINUTE", 2)
    monkeypatch.setattr(settings, "CHAT_RATE_LIMIT_PER_DAY", 100)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-api-key")

    async def _fake_generate_reply(
        system_prompt: str,
        history: List[ChatMessageItem],
        user_message: str,
    ) -> Tuple[str, str]:
        return "OK", "gemini-2.5-flash"

    monkeypatch.setattr(llm_module.llm_client, "generate_reply", _fake_generate_reply)

    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        r1 = await client.post("/api/v1/chat/messages", json={"message": "Lần 1"})
        r2 = await client.post("/api/v1/chat/messages", json={"message": "Lần 2"})
        r3 = await client.post("/api/v1/chat/messages", json={"message": "Lần 3"})
        r4 = await client.post("/api/v1/chat/messages/stream", json={"message": "Lần 4"})

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert r4.status_code == 429


@pytest.mark.asyncio
async def test_memory_store_trims_to_max_history(monkeypatch, fake_redis):
    monkeypatch.setattr(settings, "CHAT_MAX_HISTORY_MESSAGES", 4)
    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)
    for i in range(3):
        await memory_module.memory_store.append_messages(
            user_id=1,
            session_id="trim_test",
            new_messages=[
                ChatMessageItem(role="user", content=f"q{i}", created_at=now),
                ChatMessageItem(role="assistant", content=f"a{i}", created_at=now),
            ],
        )

    history = await memory_module.memory_store.get_history(
        user_id=1, session_id="trim_test"
    )
    assert len(history) == 4
    assert [m.content for m in history] == ["q1", "a1", "q2", "a2"]


@pytest.mark.asyncio
async def test_llm_client_raises_503_when_api_key_missing(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    with pytest.raises(HTTPException) as exc_info:
        await llm_module.llm_client.generate_reply(
            system_prompt="test",
            history=[],
            user_message="Xin chào",
        )
    assert exc_info.value.status_code == 503


@pytest.mark.asyncio
async def test_llm_client_timeout_raises_504(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-api-key")
    monkeypatch.setattr(settings, "GEMINI_TIMEOUT_SECONDS", 0.01)

    async def _slow_generate(*args, **kwargs):
        await asyncio.sleep(0.2)

    fake_client = SimpleNamespace(
        aio=SimpleNamespace(
            models=SimpleNamespace(generate_content=_slow_generate)
        )
    )
    monkeypatch.setattr(llm_module.llm_client, "_get_client", lambda _key: fake_client)

    with pytest.raises(HTTPException) as exc_info:
        await llm_module.llm_client.generate_reply(
            system_prompt="test",
            history=[],
            user_message="Xin chào",
        )
    assert exc_info.value.status_code == 504


@pytest.mark.asyncio
async def test_chat_rejects_whitespace_only_message(auth_user_override):
    async with AsyncClient(
        transport=ASGITransport(app=app, raise_app_exceptions=False),
        base_url="http://test",
    ) as client:
        res = await client.post(
            "/api/v1/chat/messages",
            json={"message": "   "},
        )
    assert res.status_code == 422
