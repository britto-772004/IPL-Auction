from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    cors_origins: str = "http://localhost:5173"

    mongodb_url: str
    mongodb_db_name: str = "auction"

    jwt_secret: str = Field(min_length=32)
    jwt_access_ttl_minutes: int = 15
    jwt_refresh_ttl_days: int = 7
    cookie_secure: bool = False

    s3_endpoint_url: str | None = None
    s3_access_key: str | None = None
    s3_secret_key: str | None = None
    s3_region: str = "us-east-1"
    s3_bucket: str = "auction-images"
    s3_public_base_url: str | None = None

    # Read only by `uv run db-seed` to create the admin account
    admin_email: str | None = None
    admin_password: str | None = None

    # Where password-reset links point (the frontend origin)
    frontend_base_url: str = "http://localhost:5173"
    password_reset_ttl_minutes: int = 30

    # Outgoing mail (Gmail SMTP: use an app password, not your account password)
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str | None = None
    smtp_from_name: str = "IPL Auction"

    log_level: str = "INFO"
    loki_url: str = "http://localhost:3100/loki/api/v1/push"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin]

    @property
    def smtp_enabled(self) -> bool:
        return bool(self.smtp_host and self.smtp_username and self.smtp_password)

    @property
    def storage_enabled(self) -> bool:
        return bool(
            self.s3_endpoint_url
            and self.s3_access_key
            and self.s3_secret_key
            and self.s3_public_base_url
        )


settings = Settings()
