from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import computed_field
from urllib.parse import quote_plus

class Settings(BaseSettings):
    PROJECT_NAME: str = "WorkStream Backend API"
    VERSION: str = "0.1.0"
    API_V1_STR: str = "/task_management/api/v1"
    PORT: int = 4000

    # PostgreSQL
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_USER: str = "workstream_admin"
    POSTGRES_PASSWORD: str = "Workstream@Dev2026!"
    POSTGRES_DB: str = "workstream_db"
    DATABASE_URL: str | None = None

    @computed_field
    def async_database_url(self) -> str:
        if self.DATABASE_URL:
            url = self.DATABASE_URL
            if url.startswith("postgres://"):
                url = url.replace("postgres://", "postgresql+asyncpg://", 1)
            elif url.startswith("postgresql://") and not url.startswith("postgresql+asyncpg://"):
                url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
            return url
        user = quote_plus(self.POSTGRES_USER)
        pwd = quote_plus(self.POSTGRES_PASSWORD)
        return f"postgresql+asyncpg://{user}:{pwd}@{self.POSTGRES_SERVER}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"

    # Redis
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_URL: str = "redis://localhost:6379"

    # Security
    SECRET_KEY: str = "taskflow-super-secret-nextauth-encryption-key-32chars-min!"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ALGORITHM: str = "HS256"

    # Aliases for token settings
    token_secret_key: str = "taskflow-super-secret-nextauth-encryption-key-32chars-min!"
    token_algorithm: str = "HS256"
    refresh_token_expire_days: int = 7

    # Email (Brevo SMTP)
    BREVO_SMTP_HOST: str = "smtp-relay.brevo.com"
    BREVO_SMTP_PORT: int = 587
    BREVO_SMTP_USER: str = "a48451001@smtp-brevo.com"
    BREVO_SMTP_KEY: str
    BREVO_SENDER_EMAIL: str = "monish123ar@gmail.com"
    APP_URL: str = "https://workstreamapp.vercel.app"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
