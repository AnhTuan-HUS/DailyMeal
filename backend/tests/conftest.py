import os
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.core.database import get_db
from app.core.redis import close_redis
from app.main import app


def _get_test_database_uri() -> str:
    """Ưu tiên DB test riêng qua biến môi trường TEST_POSTGRES_DB để tránh làm bẩn DB dev."""
    test_db = os.getenv("TEST_POSTGRES_DB", "").strip()
    if test_db:
        return (
            f"postgresql+asyncpg://{settings.POSTGRES_USER}:{settings.POSTGRES_PASSWORD}"
            f"@{settings.POSTGRES_SERVER}:{settings.POSTGRES_PORT}/{test_db}"
        )
    return settings.SQLALCHEMY_DATABASE_URI


@pytest_asyncio.fixture(autouse=True)
async def reset_redis_client():
    """Đóng Redis client sau mỗi test để tránh lỗi cross-event-loop."""
    try:
        yield
    finally:
        await close_redis()


@pytest_asyncio.fixture
async def db_session():
    """Tạo engine không dùng pool (NullPool) để không bị giữ connection giữa các event loop."""
    engine = create_async_engine(_get_test_database_uri(), poolclass=NullPool)
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    async with session_factory() as session:
        yield session

    await engine.dispose()


@pytest_asyncio.fixture
async def api_client(db_session):
    """Tạo AsyncClient dùng chung db_session của test hiện tại."""
    prev_override = app.dependency_overrides.get(get_db)

    async def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        ) as client:
            yield client
    finally:
        if prev_override is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev_override



