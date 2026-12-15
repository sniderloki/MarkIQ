"""Provider registry describing configuration and supported capabilities per platform."""
from dataclasses import dataclass

from backend import config


@dataclass(frozen=True)
class Provider:
    platform: str
    name: str
    description: str
    config_vars: tuple[str, ...]
    supports_publish: bool = False
    supports_metrics: bool = False
    oauth_implemented: bool = False


PROVIDERS: tuple[Provider, ...] = (
    Provider(
        platform="youtube",
        name="YouTube",
        description="Google OAuth connection for video publishing and metric sync.",
        config_vars=("YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_TOKEN_ENCRYPTION_KEY", "JWT_SECRET_KEY"),
        supports_publish=True,
        supports_metrics=True,
        oauth_implemented=True,
    ),
    Provider(
        platform="instagram",
        name="Instagram",
        description="Provider scaffolding only. Direct OAuth publishing is not enabled yet.",
        config_vars=("INSTAGRAM_CLIENT_ID", "INSTAGRAM_CLIENT_SECRET"),
    ),
    Provider(
        platform="facebook",
        name="Facebook",
        description="Provider scaffolding only. Direct OAuth publishing is not enabled yet.",
        config_vars=("FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET"),
    ),
    Provider(
        platform="linkedin",
        name="LinkedIn",
        description="Provider scaffolding only. Direct OAuth publishing is not enabled yet.",
        config_vars=("LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"),
    ),
    Provider(
        platform="x",
        name="X",
        description="Provider scaffolding only. Direct OAuth publishing is not enabled yet.",
        config_vars=("X_CLIENT_ID", "X_CLIENT_SECRET"),
    ),
    Provider(
        platform="tiktok",
        name="TikTok",
        description="Provider scaffolding only. Direct OAuth publishing is not enabled yet.",
        config_vars=("TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"),
    ),
)

_BY_PLATFORM = {provider.platform: provider for provider in PROVIDERS}


def get_provider(platform: str) -> Provider | None:
    return _BY_PLATFORM.get((platform or "").strip().lower())


def list_providers() -> tuple[Provider, ...]:
    return PROVIDERS


def missing_configuration(provider: Provider) -> list[str]:
    return [name for name in provider.config_vars if not getattr(config, name, None)]


def is_configured(provider: Provider) -> bool:
    return not missing_configuration(provider)
