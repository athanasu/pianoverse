import json
import logging
import os
import re
import tempfile
import time
from collections.abc import AsyncIterator, Awaitable, Callable, Mapping
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Annotated, Any, BinaryIO

from fastapi import APIRouter, Depends, FastAPI, File, Form, Header, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException

from ..audio import check_duration, probe_duration
from ..errors import AudioError
from .auth import Authenticator, AuthUnavailable, DevAuth, KeyAuth, SupabaseAuth, Unauthorized, User
from .billing import Billing, BillingUnavailable, NoCustomer, verify_signature
from .blobs import Blobs, LocalBlobs
from .config import Settings
from .ledger import ENTITLED_STATUSES, Ledger, NoCredits, SubscriptionRecord
from .runner import LocalRunner, Runner
from .store import JobRecord, SongRecord, Store, utcnow
from .worker import INTERNAL_MESSAGE, delete_song_files, song_key

MODES = ("auto", "vocal", "instrumental", "solo_piano")
SOURCES = ("recording", "file")
LEVELS = ("easy", "medium", "hard", "original")
CHUNK = 1024 * 1024
FORM_OVERHEAD_BYTES = 64 * 1024
MAX_WEBHOOK_BYTES = 1024 * 1024
log = logging.getLogger(__name__)
HTTP_CODES = {404: "not_found", 405: "method_not_allowed"}

Lifespan = Callable[[FastAPI], Any]


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


def iso(value: datetime) -> str:
    return value.isoformat().replace("+00:00", "Z")


def job_json(job: JobRecord) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": job.id, "title": job.title, "status": job.status, "progress": job.progress,
        "source": job.source, "durationSec": job.duration_sec, "createdAt": iso(job.created_at),
    }
    if job.song_id:
        out["songId"] = job.song_id
    if job.preview:
        out["preview"] = job.preview
    if job.error_code:
        out["error"] = {"code": job.error_code, "message": job.error_message or ""}
    return out


def song_summary_json(song: SongRecord) -> dict[str, Any]:
    return {
        "id": song.id, "title": song.title, "key": {"tonic": song.key_tonic, "mode": song.key_mode},
        "bpm": song.bpm, "durationSec": song.duration_sec, "sourceType": song.source_type,
        "chords": song.chords,
    }


def subscription_json(subscription: SubscriptionRecord | None) -> dict[str, Any] | None:
    if subscription is None:
        return None
    renews = subscription.status in ENTITLED_STATUSES and subscription.cancel_at is None
    return {
        "plan": subscription.plan, "status": subscription.status,
        "renewsAt": iso(subscription.next_billed_at) if renews and subscription.next_billed_at else None,
        "endsAt": iso(subscription.cancel_at) if subscription.cancel_at else None,
    }


class FakeCheckout(BaseModel):
    planId: str


def credit_ref(job_id: str) -> str:
    return f"job:{job_id}"


def build_auth(settings: Settings) -> Authenticator:
    if settings.auth == "dev":
        return DevAuth()
    if settings.auth == "supabase":
        assert settings.supabase_url is not None and settings.supabase_anon_key is not None
        return SupabaseAuth(settings.supabase_url, settings.supabase_anon_key, settings.supabase_service_key)
    return KeyAuth(settings.api_key)


def build_ledger(settings: Settings, store: Store) -> Ledger:
    return Ledger(store.engine, free_songs=settings.free_songs, monthly_songs=settings.monthly_songs)


def _audio_suffix(filename: str | None) -> str:
    suffix = Path(filename or "").suffix.lower()
    return suffix if re.fullmatch(r"\.[a-z0-9]{1,8}", suffix) else ".bin"


def _save_upload(source: BinaryIO, dest: Path, limit: int) -> None:
    size = 0
    with dest.open("wb") as out:
        while chunk := source.read(CHUNK):
            size += len(chunk)
            if size > limit:
                raise ApiError(413, "too_large", "The file is too large.")
            out.write(chunk)


def create_app(settings: Settings, store: Store, blobs: Blobs, runner: Runner, *,
               probe: Callable[[Path], float] = probe_duration, lifespan: Lifespan | None = None,
               auth: Authenticator | None = None, ledger: Ledger | None = None,
               billing: Billing | None = None) -> FastAPI:
    app = FastAPI(title="Pianoverse", lifespan=lifespan)
    auth = auth or build_auth(settings)
    ledger = ledger or build_ledger(settings, store)
    billing = billing or Billing(settings, ledger)

    @app.exception_handler(ApiError)
    async def api_error(request: Request, err: ApiError) -> JSONResponse:
        return _error(err.status, err.code, err.message)

    @app.exception_handler(RequestValidationError)
    async def bad_request(request: Request, err: RequestValidationError) -> JSONResponse:
        return _error(400, "bad_request", "The request is missing fields or has invalid ones.")

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, err: StarletteHTTPException) -> JSONResponse:
        return _error(err.status_code, HTTP_CODES.get(err.status_code, f"http_{err.status_code}"), str(err.detail))

    def identify(authorization: str | None) -> User:
        try:
            user = auth.authenticate(authorization)
        except Unauthorized:
            message = "Sign in again." if settings.accounts else "Missing or wrong API key."
            raise ApiError(401, "unauthorized", message) from None
        except AuthUnavailable as err:
            log.error("could not check a sign-in", exc_info=err)
            raise ApiError(503, "auth_unavailable", "Sign-in is not available right now. Try again.") from None
        if settings.accounts:
            ledger.ensure_account(user.id, user.email)
        return user

    def check_upload(request: Request) -> None:
        """Everything that can refuse an upload without reading it: FastAPI reads the whole body first."""
        user = identify(request.headers.get("authorization"))
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            raise ApiError(411, "length_required", "The upload must say how large it is.")
        if int(length) > settings.max_upload_bytes + FORM_OVERHEAD_BYTES:
            raise ApiError(413, "too_large", "The file is too large.")
        if not settings.accounts:
            return
        if ledger.balance(user.id).total <= 0:
            raise ApiError(402, "no_credits", "You have no songs left.")
        if len(store.list_active_jobs(user.id)) >= settings.max_active_jobs:
            raise ApiError(429, "too_many_jobs", "Wait for the songs being analysed to finish.")

    # Registered before CORSMiddleware so CORS wraps it: Starlette puts the last-registered middleware outermost,
    # and a 500 served from ServerErrorMiddleware would carry no CORS headers.
    @app.middleware("http")
    async def guard(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
        origin = request.headers.get("origin")
        open_to_all = settings.auth == "none" and settings.api_key is None
        if open_to_all and origin is not None and origin not in settings.cors_origins:
            # Without a key, only the app's own origins may use the API; simple CORS requests skip preflight.
            return _error(403, "forbidden_origin", "This origin is not allowed.")
        try:
            if request.method == "POST" and request.url.path == "/api/jobs":
                await run_in_threadpool(check_upload, request)
            return await call_next(request)
        except ApiError as err:
            return _error(err.status, err.code, err.message)
        except Exception as err:
            log.error("unhandled error on %s %s", request.method, request.url.path, exc_info=err)
            return _error(500, "internal", "Something went wrong on the server.")

    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins,
                       allow_methods=["GET", "POST", "DELETE"], allow_headers=["Authorization", "Content-Type"])

    def current_user(authorization: Annotated[str | None, Header()] = None) -> User:
        return identify(authorization)

    CurrentUser = Annotated[User, Depends(current_user)]

    def refund_failed(job_ids: list[str]) -> None:
        for job_id in job_ids:
            ledger.refund(credit_ref(job_id))

    def expire_stale() -> None:
        # Locally a queue wait or a long CPU stage is not a crash, and startup recovery covers restarts.
        if settings.runner != "modal":
            return
        refund_failed(store.fail_interrupted(older_than=utcnow() - timedelta(seconds=settings.stale_after_sec)))

    def find_job(job_id: str, user: User) -> JobRecord:
        job = store.get_job(job_id)
        if job is None or job.user_id != user.id:
            raise ApiError(404, "not_found", "No such job.")
        return job

    def find_song(song_id: str, user: User) -> SongRecord:
        song = store.get_song(song_id)
        if song is None or song.user_id != user.id:
            raise ApiError(404, "not_found", "No such song.")
        return song

    def fake_only() -> None:
        if billing.provider != "fake":
            raise ApiError(404, "not_found", "Not found.")

    @app.get("/api/health")
    def health() -> dict[str, bool]:
        return {"ok": True}

    @app.get("/api/billing/plans")
    def plans() -> dict[str, Any]:
        return billing.plans_json()

    @app.post("/api/billing/webhook")
    async def webhook(request: Request) -> dict[str, bool]:
        secret = settings.paddle_webhook_secret
        if billing.provider != "paddle" or secret is None:
            raise ApiError(404, "not_found", "Not found.")
        length = request.headers.get("content-length", "")
        if not length.isdigit() or int(length) > MAX_WEBHOOK_BYTES:
            raise ApiError(413, "too_large", "The event is too large.")
        raw = await request.body()
        if not verify_signature(raw, request.headers.get("paddle-signature"), secret, time.time()):
            raise ApiError(401, "bad_signature", "The signature does not match.")
        try:
            event = json.loads(raw)
        except ValueError:
            raise ApiError(400, "bad_request", "The event is not JSON.") from None
        if isinstance(event, dict):
            await run_in_threadpool(billing.handle_event, event)
        return {"ok": True}

    api = APIRouter(prefix="/api", dependencies=[Depends(current_user)])

    @api.get("/me")
    def me(user: CurrentUser) -> dict[str, Any]:
        out: dict[str, Any] = {"user": {"id": user.id, "email": user.email}, "accounts": settings.accounts,
                               "credits": None, "subscription": None}
        if settings.accounts:
            balance = ledger.balance(user.id)
            allowance = balance.subscription
            out["credits"] = {
                "total": balance.total, "permanent": max(balance.permanent, 0),
                "subscription": allowance and {"remaining": allowance.remaining, "allowance": allowance.allowance,
                                               "resetsAt": iso(allowance.resets_at)},
            }
            out["subscription"] = subscription_json(ledger.get_subscription(user.id))
        return out

    @api.delete("/me", status_code=204)
    def delete_me(user: CurrentUser) -> Response:
        if not settings.accounts:
            raise ApiError(404, "not_found", "This server has no accounts.")
        try:
            billing.cancel_now(user.id)   # first: if it fails, nothing is gone and nothing keeps being charged
        except BillingUnavailable as err:
            log.error("could not cancel the subscription of %s", user.id, exc_info=err)
            raise ApiError(502, "billing_unavailable",
                           "Could not cancel the subscription, so nothing was deleted. Try again.") from None
        for job in store.list_jobs(user.id):
            delete_song_files(job.id, job.audio_key, blobs)
            store.delete_song(job.id)
        ledger.delete_user(user.id)
        try:
            auth.delete_user(user.id)
        except AuthUnavailable as err:
            log.error("deleted the data of %s but not the sign-in", user.id, exc_info=err)
            raise ApiError(502, "auth_unavailable",
                           "Your songs are deleted, but the sign-in could not be removed. Try again.") from None
        return Response(status_code=204)

    @api.post("/billing/portal")
    def portal(user: CurrentUser) -> dict[str, str]:
        if billing.provider != "paddle":
            raise ApiError(409, "portal_unavailable", "There is no billing portal on this server.")
        try:
            return {"url": billing.portal_url(user.id)}
        except NoCustomer:
            raise ApiError(409, "no_customer", "There are no purchases on this account yet.") from None
        except BillingUnavailable as err:
            log.error("could not open the billing portal for %s", user.id, exc_info=err)
            raise ApiError(502, "billing_unavailable", "Billing is not available right now. Try again.") from None

    @api.post("/billing/fake/checkout", status_code=204, dependencies=[Depends(fake_only)])
    def fake_checkout(body: FakeCheckout, user: CurrentUser) -> Response:
        if not billing.fake_purchase(user, body.planId):
            raise ApiError(400, "bad_plan", "No such plan.")
        return Response(status_code=204)

    @api.post("/billing/fake/cancel", status_code=204, dependencies=[Depends(fake_only)])
    def fake_cancel(user: CurrentUser) -> Response:
        billing.fake_cancel(user)
        return Response(status_code=204)

    @api.post("/jobs", status_code=202)
    def create_job(
        user: CurrentUser,
        audio: Annotated[UploadFile, File()],
        title: Annotated[str, Form()] = "",
        mode: Annotated[str, Form()] = "auto",
        source: Annotated[str, Form()] = "file",
    ) -> dict[str, str]:
        if mode not in MODES:
            raise ApiError(400, "bad_mode", f"mode must be one of {', '.join(MODES)}.")
        if source not in SOURCES:
            raise ApiError(400, "bad_source", f"source must be one of {', '.join(SOURCES)}.")
        title = title.strip()
        if not title:
            raise ApiError(400, "bad_title", "The title is empty.")
        suffix = _audio_suffix(audio.filename)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / f"upload{suffix}"
            _save_upload(audio.file, path, settings.max_upload_bytes)
            try:
                duration = probe(path)
                check_duration(duration)
            except AudioError as err:
                raise ApiError(500 if err.code == "ffmpeg_missing" else 400, err.code, err.message) from err
            job = store.create_job(title=title, mode=mode, source=source, duration_sec=round(duration, 3),
                                   audio_key="", user_id=user.id)
            if settings.accounts:
                # Again, now that this job is counted: parallel uploads all pass the check made before reading.
                if len(store.list_active_jobs(user.id)) > settings.max_active_jobs:
                    store.delete_job(job.id)
                    raise ApiError(429, "too_many_jobs", "Wait for the songs being analysed to finish.")
                try:
                    ledger.spend(user.id, credit_ref(job.id))
                except NoCredits:
                    store.delete_job(job.id)
                    raise ApiError(402, "no_credits", "You have no songs left.") from None
            audio_key = f"audio/{job.id}{suffix}"
            try:
                blobs.put_file(audio_key, path, audio.content_type or "application/octet-stream")
            except Exception:
                store.update_job(job.id, status="failed", error_code="internal", error_message=INTERNAL_MESSAGE)
                ledger.refund(credit_ref(job.id))
                raise
        store.update_job(job.id, audio_key=audio_key)
        runner.submit(job.id)
        return {"jobId": job.id}

    @api.get("/jobs")
    def list_jobs(user: CurrentUser, active: int = 1) -> list[dict[str, Any]]:
        # Only the unfinished view exists: running jobs plus failures the user has not dismissed.
        expire_stale()
        unfinished = store.list_active_jobs(user.id) + store.list_failed_jobs(user.id)
        unfinished.sort(key=lambda job: job.created_at, reverse=True)
        return [job_json(job) for job in unfinished]

    @api.get("/jobs/{job_id}")
    def get_job(job_id: str, user: CurrentUser) -> dict[str, Any]:
        expire_stale()
        return job_json(find_job(job_id, user))

    @api.delete("/jobs/{job_id}", status_code=204)
    def dismiss_job(job_id: str, user: CurrentUser) -> Response:
        job = find_job(job_id, user)
        if job.status != "failed":
            raise ApiError(409, "not_failed", "Only failed jobs can be dismissed.")
        store.dismiss_job(job_id)
        if job.audio_key:
            blobs.delete(job.audio_key)
        return Response(status_code=204)

    def song_blob(song_id: str, name: str, user: User) -> bytes:
        find_song(song_id, user)
        try:
            return blobs.get_bytes(song_key(song_id, name))
        except KeyError:
            raise ApiError(404, "not_found", "No such song file.") from None

    @api.get("/songs")
    def list_songs(user: CurrentUser) -> list[dict[str, Any]]:
        return [song_summary_json(song) for song in store.list_songs(user.id)]

    @api.get("/songs/{song_id}")
    def get_song(song_id: str, user: CurrentUser) -> Response:
        return Response(song_blob(song_id, "song.json", user), media_type="application/json")

    @api.get("/songs/{song_id}/midi")
    def get_midi(song_id: str, user: CurrentUser, level: str = "easy") -> Response:
        if level not in LEVELS:
            raise ApiError(404, "not_found", "No such level.")
        return Response(song_blob(song_id, f"{level}.mid", user), media_type="audio/midi",
                        headers={"Content-Disposition": f'attachment; filename="{song_id}-{level}.mid"'})

    @api.delete("/songs/{song_id}", status_code=204)
    def delete_song(song_id: str, user: CurrentUser) -> Response:
        find_song(song_id, user)
        job = store.get_job(song_id)
        delete_song_files(song_id, job.audio_key if job else None, blobs)
        store.delete_song(song_id)
        return Response(status_code=204)

    app.include_router(api)
    return app


def app_from_env(env: Mapping[str, str] = os.environ) -> FastAPI:
    settings = Settings.from_env(env)
    if settings.runner != "local":
        raise ValueError("Only PIANOVERSE_RUNNER=local is available so far")
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    store = Store(settings.database_url)
    blobs = LocalBlobs(settings.data_dir / "blobs")
    ledger = build_ledger(settings, store)

    def refund(job_id: str) -> None:
        ledger.refund(credit_ref(job_id))

    runner = LocalRunner(store, blobs, on_failed=refund)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        for job_id in store.fail_interrupted():   # the in-memory queue died with the previous process
            refund(job_id)
        runner.start()
        yield
        runner.stop()

    return create_app(settings, store, blobs, runner, lifespan=lifespan, ledger=ledger)
