from sqlalchemy import (
    JSON, Column, DateTime, Engine, Float, Integer, MetaData, String, Table, Text, create_engine, inspect, text,
)

LOCAL_USER = "local"

metadata = MetaData()

jobs = Table(
    "jobs", metadata,
    Column("id", String(32), primary_key=True),
    Column("title", Text, nullable=False),
    Column("mode", String(16), nullable=False),
    Column("source", String(16), nullable=False),
    Column("duration_sec", Float, nullable=False),
    Column("status", String(16), nullable=False, index=True),
    Column("progress", Float, nullable=False),
    Column("preview", JSON, nullable=True),
    Column("song_id", String(32), nullable=True),
    Column("error_code", String(64), nullable=True),
    Column("error_message", Text, nullable=True),
    Column("audio_key", Text, nullable=False),
    Column("attempts", Integer, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
    Column("user_id", String(64), nullable=False, server_default=LOCAL_USER, index=True),
)

songs = Table(
    "songs", metadata,
    Column("id", String(32), primary_key=True),
    Column("title", Text, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("duration_sec", Float, nullable=False),
    Column("source_type", String(16), nullable=False),
    Column("key_tonic", String(4), nullable=False),
    Column("key_mode", String(8), nullable=False),
    Column("bpm", Float, nullable=False),
    Column("chords", JSON, nullable=False),
    Column("user_id", String(64), nullable=False, server_default=LOCAL_USER, index=True),
)

accounts = Table(
    "accounts", metadata,
    Column("user_id", String(64), primary_key=True),
    Column("email", Text, nullable=True),
    Column("billing_customer_id", String(64), nullable=True, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
)

# Song credits as a ledger: grants are positive, spends negative. `ref` is unique, so writing the same
# grant, spend or refund twice (a webhook retry, a job retry) changes nothing.
credit_entries = Table(
    "credit_entries", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("user_id", String(64), nullable=False, index=True),
    Column("amount", Integer, nullable=False),
    Column("bucket", String(16), nullable=False),
    Column("reason", String(16), nullable=False),
    Column("ref", String(128), nullable=False, unique=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

# Kept when an account is deleted, so deleting and signing up again does not hand out the free songs twice.
gift_claims = Table(
    "gift_claims", metadata,
    Column("claimant", String(64), primary_key=True),
    Column("claimed_at", DateTime(timezone=True), nullable=False),
)

subscriptions = Table(
    "subscriptions", metadata,
    Column("provider_id", String(64), primary_key=True),
    Column("user_id", String(64), nullable=False, index=True),
    Column("plan", String(16), nullable=False),
    Column("status", String(16), nullable=False),
    Column("period_start", DateTime(timezone=True), nullable=True),
    Column("period_end", DateTime(timezone=True), nullable=True),
    Column("next_billed_at", DateTime(timezone=True), nullable=True),
    Column("cancel_at", DateTime(timezone=True), nullable=True),
    Column("event_at", DateTime(timezone=True), nullable=False),
)

OWNED_TABLES = ("jobs", "songs")


def open_database(database_url: str) -> Engine:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    engine = create_engine(database_url, connect_args=connect_args)
    metadata.create_all(engine)
    _add_owner_columns(engine)
    return engine


def _add_owner_columns(engine: Engine) -> None:
    """Libraries created before accounts existed have no user_id: everything in them belongs to the local user."""
    for table in OWNED_TABLES:
        if any(column["name"] == "user_id" for column in inspect(engine).get_columns(table)):
            continue
        with engine.begin() as conn:
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN user_id VARCHAR(64) NOT NULL DEFAULT '{LOCAL_USER}'"))
            conn.execute(text(f"CREATE INDEX IF NOT EXISTS ix_{table}_user_id ON {table} (user_id)"))
