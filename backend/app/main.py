import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.core.redis import close_redis
from app.rag import rag_retriever
from app.api.v1.api import api_router
from app.services.recipe_cache_service import warm_recipe_index_cache

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Đảm bảo các cột bổ sung của bảng role/permission được đồng bộ và nạp sẵn cache Redis."""
    async with engine.begin() as conn:
        await conn.execute(
            text(
                "ALTER TABLE role ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;"
            )
        )
        await conn.execute(
            text(
                "ALTER TABLE permission ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;"
            )
        )
        await conn.execute(
            text(
                "ALTER TABLE shopping_list_item ADD COLUMN IF NOT EXISTS is_added_to_fridge BOOLEAN NOT NULL DEFAULT FALSE;"
            )
        )

    try:
        async with AsyncSessionLocal() as db:
            await warm_recipe_index_cache(db)
    except Exception as exc:
        logger.warning("Không thể nạp sẵn cache chỉ mục công thức vào Redis: %s", exc)

    yield

    try:
        await close_redis()
    except Exception as exc:
        logger.warning("Lỗi khi đóng kết nối Redis: %s", exc)

    try:
        await rag_retriever.close()
    except Exception as exc:
        logger.warning("Lỗi khi đóng kết nối Qdrant: %s", exc)


app = FastAPI(
    lifespan=lifespan,
    title=settings.PROJECT_NAME,
    description="""
# DailyMeal Backend API - "Hôm Nay Ăn Gì?"
Hệ thống Web App Trợ lý lập mâm cơm gia đình và điều phối nấu ăn thông minh tích hợp AI.

### Các phân hệ chính:
1. **Decision Flow**: Gợi ý 3 combo mâm cơm Việt cân bằng dinh dưỡng.
2. **Smart Grocery & Rescue Fridge**: Đi chợ gom quầy & Giải cứu thực phẩm sắp hết hạn.
3. **Parallel Cooking Assistant**: Điều phối timeline song song nhiều bếp & Chế độ rảnh tay.
4. **Personalization & Nutrition**: Hồ sơ khẩu vị gia đình, chia nhánh nêm gia vị cho trẻ nhỏ/người lớn.
5. **Database Reports**: Thống kê, truy vấn phân tích phục vụ đồ án học phần CSDL Web & HTTT 2026.
    """,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API v1
app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/health", tags=["Hệ thống"])
async def health_check():
    """Kiểm tra trạng thái hoạt động của hệ thống (Liveness & Readiness probe)."""
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "environment": settings.ENVIRONMENT,
        "api_version": "v1"
    }


@app.get("/", tags=["Hệ thống"])
async def root():
    return {
        "message": "Chào mừng đến với DailyMeal API!",
        "docs": "/docs",
        "health": "/health"
    }
