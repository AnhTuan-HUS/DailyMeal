from typing import List, Union, Optional
from pydantic import AnyHttpUrl, field_validator

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", case_sensitive=True, extra="ignore"
    )

    PROJECT_NAME: str = "DailyMeal API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_STR: str = "/api/v1"

    # PostgreSQL Database Settings
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_PORT: int = 15432
    POSTGRES_USER: str = "dailymeal_user"
    POSTGRES_PASSWORD: str = "dailymeal_secret_password"
    POSTGRES_DB: str = "dailymeal_db"

    @property
    def SQLALCHEMY_DATABASE_URI(self) -> str:
        return f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_SERVER}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"

    # JWT / Security Settings
    SECRET_KEY: str = "super_secret_development_key_please_change_in_production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # Google Gemini API & Chatbot Settings
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"
    GEMINI_EMBEDDING_DIM: int = 768
    GEMINI_TIMEOUT_SECONDS: float = 30.0
    CHAT_SESSION_TTL_SECONDS: int = 3600  # 1 giờ
    CHAT_MAX_HISTORY_MESSAGES: int = (
        20  # Tối đa 20 tin nhắn (10 lượt hỏi-đáp) trong 1 phiên
    )
    CHAT_RATE_LIMIT_PER_MINUTE: int = 15
    CHAT_RATE_LIMIT_PER_DAY: int = 100

    # Qdrant Vector DB & RAG Settings
    QDRANT_URL: str = "http://localhost:16333"
    QDRANT_COLLECTION: str = "dailymeal_knowledge"
    RAG_TOP_K: int = 4

    # CORS
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:13000",
        "http://127.0.0.1:13000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "*",
    ]

    # Redis Settings
    REDIS_HOST: str = "127.0.0.1"
    REDIS_PORT: int = 6379
    REDIS_PASSWORD: Optional[str] = None
    REDIS_DB: int = 0
    REDIS_URL: Optional[str] = None

    @field_validator("REDIS_URL", mode="before")
    @classmethod
    def assemble_redis_url(cls, v: Optional[str], info) -> str:
        if v:
            return v
        data = info.data
        host = data.get("REDIS_HOST", "127.0.0.1")
        port = data.get("REDIS_PORT", 6379)
        db = data.get("REDIS_DB", 0)
        password = data.get("REDIS_PASSWORD")
        if password:
            return f"redis://:{password}@{host}:{port}/{db}"
        return f"redis://{host}:{port}/{db}"

    # Email / SMTPS Settings
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 465
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""


settings = Settings()
