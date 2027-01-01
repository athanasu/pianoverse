import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import RowMapping, delete, insert, select, update

from .tables import LOCAL_USER, jobs, open_database, songs

ACTIVE_STATUSES = ("queued", "separating", "analyzing", "melody", "arranging")
INTERRUPTED_MESSAGE = "Processing was interrupted. Try again."


@dataclass
class JobRecord:
    id: str
    title: str
    mode: str
    source: str
    duration_sec: float
    status: str
    progress: float
    preview: dict[str, Any] | None
    song_id: str | None
    error_code: str | None
    error_message: str | None
    audio_key: str
    attempts: int
    created_at: datetime
    updated_at: datetime
    user_id: str = LOCAL_USER


@dataclass
class SongRecord:
    id: str
    title: str
    created_at: datetime
    duration_sec: float
    source_type: str
    key_tonic: str
    key_mode: str
    bpm: float
    chords: list[str]
    user_id: str = LOCAL_USER


def utcnow() -> datetime:
    return datetime.now(UTC)


def _utc(value: datetime) -> datetime:
    # SQLite hands back naive datetimes; everything stored here is UTC.
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _job(row: RowMapping) -> JobRecord:
    return JobRecord(**{**row, "created_at": _utc(row["created_at"]), "updated_at": _utc(row["updated_at"])})


def _song(row: RowMapping) -> SongRecord:
    return SongRecord(**{**row, "created_at": _utc(row["created_at"])})


class Store:
    """Job and song metadata. One implementation for SQLite (local) and Postgres (cloud).

    Lists take the owner's user id; leaving it out means every user (the local maintenance tools).
    """

    def __init__(self, database_url: str):
        self.engine = open_database(database_url)

    def create_job(self, *, title: str, mode: str, source: str, duration_sec: float,
                   audio_key: str, user_id: str = LOCAL_USER) -> JobRecord:
        now = utcnow()
        job = JobRecord(id=uuid.uuid4().hex[:12], title=title, mode=mode, source=source,
                        duration_sec=duration_sec, status="queued", progress=0.0, preview=None,
                        song_id=None, error_code=None, error_message=None, audio_key=audio_key,
                        attempts=0, created_at=now, updated_at=now, user_id=user_id)
        with self.engine.begin() as conn:
            conn.execute(insert(jobs).values(**vars(job)))
        return job

    def get_job(self, job_id: str) -> JobRecord | None:
        with self.engine.connect() as conn:
            row = conn.execute(select(jobs).where(jobs.c.id == job_id)).mappings().first()
        return _job(row) if row else None

    def list_active_jobs(self, user_id: str | None = None) -> list[JobRecord]:
        return self._list_jobs(jobs.c.status.in_(ACTIVE_STATUSES), user_id)

    def list_failed_jobs(self, user_id: str | None = None) -> list[JobRecord]:
        return self._list_jobs(jobs.c.status == "failed", user_id)

    def list_jobs(self, user_id: str) -> list[JobRecord]:
        return self._list_jobs(jobs.c.user_id == user_id, None)

    def _list_jobs(self, condition: Any, user_id: str | None) -> list[JobRecord]:
        if user_id is not None:
            condition = condition & (jobs.c.user_id == user_id)
        query = select(jobs).where(condition).order_by(jobs.c.created_at.desc())
        with self.engine.connect() as conn:
            return [_job(row) for row in conn.execute(query).mappings()]

    def update_job(self, job_id: str, **fields: Any) -> None:
        with self.engine.begin() as conn:
            conn.execute(update(jobs).where(jobs.c.id == job_id).values(**fields, updated_at=utcnow()))

    def fail_interrupted(self, *, older_than: datetime | None = None) -> list[str]:
        """Fail every job still in a running state; returns their ids."""
        condition = jobs.c.status.in_(ACTIVE_STATUSES)
        if older_than is not None:
            condition = condition & (jobs.c.updated_at < older_than)
        with self.engine.begin() as conn:
            job_ids = list(conn.execute(select(jobs.c.id).where(condition)).scalars())
            if job_ids:
                conn.execute(update(jobs).where(jobs.c.id.in_(job_ids) & jobs.c.status.in_(ACTIVE_STATUSES)).values(
                    status="failed", error_code="interrupted", error_message=INTERRUPTED_MESSAGE,
                    updated_at=utcnow()))
        return job_ids

    def dismiss_job(self, job_id: str) -> None:
        with self.engine.begin() as conn:
            conn.execute(delete(jobs).where((jobs.c.id == job_id) & (jobs.c.status == "failed")))

    def delete_job(self, job_id: str) -> None:
        with self.engine.begin() as conn:
            conn.execute(delete(jobs).where(jobs.c.id == job_id))

    def save_song(self, rec: SongRecord) -> None:
        """Insert the song, replacing any earlier record with the same id."""
        with self.engine.begin() as conn:
            conn.execute(delete(songs).where(songs.c.id == rec.id))
            conn.execute(insert(songs).values(**vars(rec)))

    def list_songs(self, user_id: str | None = None) -> list[SongRecord]:
        query = select(songs).order_by(songs.c.created_at.desc())
        if user_id is not None:
            query = query.where(songs.c.user_id == user_id)
        with self.engine.connect() as conn:
            return [_song(row) for row in conn.execute(query).mappings()]

    def get_song(self, song_id: str) -> SongRecord | None:
        with self.engine.connect() as conn:
            row = conn.execute(select(songs).where(songs.c.id == song_id)).mappings().first()
        return _song(row) if row else None

    def delete_song(self, song_id: str) -> None:
        """Remove the song and the job it came from (they share an id)."""
        with self.engine.begin() as conn:
            conn.execute(delete(songs).where(songs.c.id == song_id))
            conn.execute(delete(jobs).where(jobs.c.id == song_id))
