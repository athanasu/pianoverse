import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, cast

ENGINE_DIR = Path(__file__).resolve().parents[3]
LOCALHOST = "127.0.0.1"
RUNNERS = ("local", "modal")
AUTH_MODES = ("none", "dev", "supabase")
BILLING_MODES = ("none", "fake", "paddle")
PADDLE_ENVIRONMENTS = ("sandbox", "live")


@dataclass(frozen=True)
class Settings:
    api_key: str | None
    data_dir: Path
    database_url: str
    cors_origins: list[str]
    runner: Literal["local", "modal"]
    host: str
    port: int
    supabase_url: str | None
    supabase_service_key: str | None
    max_upload_bytes: int = 50 * 1024 * 1024
    stale_after_sec: int = 1200
    auth: Literal["none", "dev", "supabase"] = "none"
    billing: Literal["none", "fake", "paddle"] = "none"
    supabase_anon_key: str | None = None
    paddle_environment: Literal["sandbox", "live"] = "sandbox"
    paddle_api_key: str | None = None
    paddle_webhook_secret: str | None = None
    paddle_client_token: str | None = None
    paddle_price_pack: str | None = None
    paddle_price_monthly: str | None = None
    paddle_price_yearly: str | None = None
    free_songs: int = 2
    pack_songs: int = 10
    monthly_songs: int = 30
    max_active_jobs: int = 2

    @property
    def accounts(self) -> bool:
        return self.auth != "none"

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> "Settings":
        def get(name: str) -> str | None:
            return env.get(name, "").strip() or None

        def choice(name: str, allowed: tuple[str, ...], default: str) -> str:
            value = get(name) or default
            if value not in allowed:
                raise ValueError(f"{name} must be one of {', '.join(allowed)}")
            return value

        def count(name: str, default: int) -> int:
            value = int(get(name) or default)
            if value < 0:
                raise ValueError(f"{name} cannot be negative")
            return value

        api_key = get("PIANOVERSE_API_KEY")
        host = get("PIANOVERSE_HOST") or LOCALHOST
        auth = choice("PIANOVERSE_AUTH", AUTH_MODES, "none")
        paddle_api_key = get("PADDLE_API_KEY")
        default_billing = {"none": "none", "dev": "fake", "supabase": "paddle" if paddle_api_key else "none"}[auth]
        billing = choice("PIANOVERSE_BILLING", BILLING_MODES, default_billing)
        if auth == "none" and api_key is None and host != LOCALHOST:
            raise ValueError("PIANOVERSE_API_KEY is required when PIANOVERSE_HOST is not 127.0.0.1")
        if host != LOCALHOST and (auth == "dev" or billing == "fake"):
            raise ValueError("PIANOVERSE_AUTH=dev and PIANOVERSE_BILLING=fake only run on 127.0.0.1: "
                             "they let anyone sign in as anyone and pay nothing")
        if billing != "none" and auth == "none":
            raise ValueError("PIANOVERSE_BILLING needs accounts: set PIANOVERSE_AUTH")
        if auth == "supabase" and not (get("SUPABASE_URL") and get("SUPABASE_ANON_KEY")
                                       and get("SUPABASE_SERVICE_KEY")):
            raise ValueError(
                "PIANOVERSE_AUTH=supabase needs SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_KEY")
        paddle_webhook_secret, paddle_client_token = get("PADDLE_WEBHOOK_SECRET"), get("PADDLE_CLIENT_TOKEN")
        if billing == "paddle" and not (paddle_api_key and paddle_webhook_secret and paddle_client_token):
            raise ValueError(
                "PIANOVERSE_BILLING=paddle needs PADDLE_API_KEY, PADDLE_WEBHOOK_SECRET and PADDLE_CLIENT_TOKEN")
        runner = get("PIANOVERSE_RUNNER") or "local"
        if runner not in RUNNERS:
            raise ValueError(f"PIANOVERSE_RUNNER must be one of {', '.join(RUNNERS)}")
        data_dir = Path(get("PIANOVERSE_DATA_DIR") or ENGINE_DIR / "data")
        origins = get("PIANOVERSE_CORS_ORIGINS") or "http://localhost:5173"
        return cls(
            api_key=api_key,
            data_dir=data_dir,
            database_url=get("PIANOVERSE_DATABASE_URL") or f"sqlite:///{data_dir / 'pianoverse.db'}",
            cors_origins=[o.strip() for o in origins.split(",") if o.strip()],
            runner=cast(Literal["local", "modal"], runner),
            host=host,
            port=int(get("PIANOVERSE_PORT") or 8000),
            supabase_url=get("SUPABASE_URL"),
            supabase_service_key=get("SUPABASE_SERVICE_KEY"),
            auth=cast(Literal["none", "dev", "supabase"], auth),
            billing=cast(Literal["none", "fake", "paddle"], billing),
            supabase_anon_key=get("SUPABASE_ANON_KEY"),
            paddle_environment=cast(Literal["sandbox", "live"],
                                    choice("PADDLE_ENV", PADDLE_ENVIRONMENTS, "sandbox")),
            paddle_api_key=paddle_api_key,
            paddle_webhook_secret=paddle_webhook_secret,
            paddle_client_token=paddle_client_token,
            paddle_price_pack=get("PADDLE_PRICE_PACK"),
            paddle_price_monthly=get("PADDLE_PRICE_MONTHLY"),
            paddle_price_yearly=get("PADDLE_PRICE_YEARLY"),
            free_songs=count("PIANOVERSE_FREE_SONGS", 2),
            pack_songs=count("PIANOVERSE_PACK_SONGS", 10),
            monthly_songs=count("PIANOVERSE_MONTHLY_SONGS", 30),
            max_active_jobs=count("PIANOVERSE_MAX_ACTIVE_JOBS", 2),
        )
