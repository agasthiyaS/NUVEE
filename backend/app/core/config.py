from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = 'NUVEE Footwear API'
    environment: str = 'development'
    database_url: str = 'postgresql+psycopg://postgres:postgres@localhost:5432/nuvee'
    cors_origins: str = 'http://localhost:5173,http://127.0.0.1:5173'
    cors_origin_regex: str = ''
    jwt_secret_key: str = 'change-me-in-local-env'
    jwt_algorithm: str = 'HS256'
    jwt_expire_minutes: int = 1440
    upload_dir: str = 'uploads'
    storage_backend: str = 'auto'  # 'auto' | 'supabase' | 'local'
    supabase_url: str = ''
    supabase_service_role_key: str = ''
    supabase_storage_bucket: str = 'nuvee-product-images'

    # Resend HTTPS Email API (production & Render-friendly email delivery)
    resend_api_key: str = ''
    resend_from_email: str = ''
    resend_from_name: str = 'NUVEE'
    admin_notification_email: str = ''

    # Legacy Gmail SMTP settings (retained only for reference; delivery uses Resend HTTPS API)
    smtp_host: str = 'smtp.gmail.com'
    smtp_port: int = 587
    smtp_username: str = ''
    smtp_password: str = ''
    smtp_from_email: str = ''
    smtp_from_name: str = 'NUVEE'

    # Registration OTP settings
    otp_secret_key: str = ''
    otp_expire_minutes: int = 5
    otp_resend_cooldown_seconds: int = 60
    otp_max_attempts: int = 5

    # Google Apps Script / Google Sheets integration
    google_sheets_webhook_url: str = ''
    google_sheets_shared_secret: str = ''

    model_config = SettingsConfigDict(
        env_file='.env',
        env_file_encoding='utf-8',
        extra='ignore',
    )

    @property
    def effective_otp_secret(self) -> str:
        return (self.otp_secret_key or self.jwt_secret_key).strip()

    @field_validator('supabase_url', mode='before')
    @classmethod
    def normalize_supabase_url(cls, value: str) -> str:
        if not isinstance(value, str):
            return ''
        return value.strip().rstrip('/')

    @field_validator('storage_backend', mode='before')
    @classmethod
    def normalize_storage_backend(cls, value: str) -> str:
        if not isinstance(value, str):
            return 'auto'
        return value.strip().lower() or 'auto'

    @property
    def use_supabase_storage(self) -> bool:
        if self.storage_backend == 'supabase':
            return True
        if self.storage_backend == 'local':
            return False
        return bool(self.supabase_url and self.supabase_service_role_key)

    @field_validator('database_url', mode='before')
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        if not isinstance(value, str):
            return value
        url = value.strip()
        if url.startswith('postgres://'):
            return 'postgresql+psycopg://' + url[len('postgres://') :]
        if url.startswith('postgresql://'):
            return 'postgresql+psycopg://' + url[len('postgresql://') :]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip().rstrip('/')
            for origin in self.cors_origins.split(',')
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()
