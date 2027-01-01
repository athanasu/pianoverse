"""The API when it sells songs: every request belongs to a signed-in user with a balance of songs."""
import hashlib
import hmac
import json
import threading
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from pianoverse_engine.errors import PipelineError
from pianoverse_engine.server.api import app_from_env, build_ledger, credit_ref
from pianoverse_engine.server.auth import AuthUnavailable, User
from pianoverse_engine.server.billing import BillingUnavailable
from pianoverse_engine.server.config import Settings
from pianoverse_engine.server.store import Store
from server_helpers import AUTH, as_user, upload

ANN, BOB = as_user("ann@example.com"), as_user("bob@example.com")
SECRET = "pdl_ntfset_test"
PADDLE = dict(auth="supabase", billing="paddle", supabase_url="https://x.supabase.co", supabase_anon_key="anon",
              paddle_api_key="key", paddle_webhook_secret=SECRET, paddle_client_token="test_token",
              paddle_price_pack="pri_pack", paddle_price_monthly="pri_month")


@pytest.fixture
def server(make_server):
    return make_server(auth="dev", billing="fake", api_key=None)


def _me(server, headers=ANN) -> dict:
    response = server.client.get("/api/me", headers=headers)
    assert response.status_code == 200
    return response.json()


def _song(server, headers=ANN) -> str:
    response = upload(server.client, headers=headers)
    assert response.status_code == 202, response.json()
    assert server.runner.join_idle(10)
    return response.json()["jobId"]


def _failing(src, workdir, **kwargs):
    raise PipelineError("no_melody", "No melody was found.")


def test_a_new_user_starts_with_the_free_songs(server):
    me = _me(server)
    assert me["user"]["email"] == "ann@example.com"
    assert me["accounts"] is True
    assert me["credits"] == {"total": 2, "permanent": 2, "subscription": None}
    assert me["subscription"] is None


@pytest.mark.parametrize("headers", [{}, AUTH, {"Authorization": "Bearer dev:nope"}])
def test_requests_without_a_signed_in_user_are_refused(server, headers):
    for path in ("/api/me", "/api/songs", "/api/jobs"):
        response = server.client.get(path, headers=headers)
        assert (response.status_code, response.json()["error"]["code"]) == (401, "unauthorized")
    assert upload(server.client, headers=headers).status_code == 401


def test_the_personal_server_has_one_local_user_without_limits(make_server):
    server = make_server()
    assert server.client.get("/api/me", headers=AUTH).json() == {
        "user": {"id": "local", "email": None}, "accounts": False, "credits": None, "subscription": None}
    for _ in range(3):
        assert upload(server.client).status_code == 202
    assert server.client.delete("/api/me", headers=AUTH).status_code == 404


def test_a_song_costs_one_credit(server):
    _song(server)
    assert _me(server)["credits"]["total"] == 1


def test_without_credits_the_upload_is_refused(server):
    _song(server)
    _song(server)
    response = upload(server.client, headers=ANN)
    assert (response.status_code, response.json()["error"]["code"]) == (402, "no_credits")
    assert server.client.get("/api/jobs", headers=ANN).json() == []
    assert len(server.client.get("/api/songs", headers=ANN).json()) == 2


def test_a_failed_analysis_gives_the_credit_back(make_server):
    server = make_server(run=_failing, auth="dev", billing="fake", api_key=None)
    job_id = upload(server.client, headers=ANN).json()["jobId"]
    assert server.runner.join_idle(10)
    assert server.client.get(f"/api/jobs/{job_id}", headers=ANN).json()["error"]["code"] == "no_melody"
    assert _me(server)["credits"]["total"] == 2


def test_a_rejected_file_costs_nothing(make_server):
    server = make_server(probe=lambda path: 3.0, auth="dev", billing="fake", api_key=None)
    assert upload(server.client, headers=ANN).json()["error"]["code"] == "too_short"
    assert _me(server)["credits"]["total"] == 2


def test_only_a_few_songs_are_analysed_at_once(make_server):
    release = threading.Event()

    def slow(src, workdir, **kwargs):
        release.wait(10)
        raise PipelineError("no_melody", "No melody was found.")

    server = make_server(run=slow, auth="dev", billing="fake", api_key=None, free_songs=5, max_active_jobs=2)
    try:
        assert upload(server.client, headers=ANN).status_code == 202
        assert upload(server.client, headers=ANN).status_code == 202
        response = upload(server.client, headers=ANN)
        assert (response.status_code, response.json()["error"]["code"]) == (429, "too_many_jobs")
        assert upload(server.client, headers=BOB).status_code == 202
    finally:
        release.set()
    assert server.runner.join_idle(10)


def test_an_upload_must_declare_a_size_within_the_limit(make_server):
    server = make_server(auth="dev", billing="fake", api_key=None, max_upload_bytes=100)
    response = upload(server.client, headers=ANN, audio=b"x" * (100 + 70_000))
    assert (response.status_code, response.json()["error"]["code"]) == (413, "too_large")
    assert _me(server)["credits"]["total"] == 2


def test_users_see_only_their_own_songs_and_jobs(make_server):
    server = make_server(auth="dev", billing="fake", api_key=None)
    song_id = _song(server, ANN)
    assert [s["id"] for s in server.client.get("/api/songs", headers=ANN).json()] == [song_id]
    assert server.client.get("/api/songs", headers=BOB).json() == []
    for path in (f"/api/songs/{song_id}", f"/api/songs/{song_id}/midi", f"/api/jobs/{song_id}"):
        assert server.client.get(path, headers=ANN).status_code == 200
        assert server.client.get(path, headers=BOB).status_code == 404
    assert server.client.delete(f"/api/songs/{song_id}", headers=BOB).status_code == 404
    assert server.client.delete(f"/api/jobs/{song_id}", headers=BOB).status_code == 404


def test_failed_jobs_are_listed_and_dismissed_per_user(make_server):
    server = make_server(run=_failing, auth="dev", billing="fake", api_key=None)
    job_id = upload(server.client, headers=ANN).json()["jobId"]
    assert server.runner.join_idle(10)
    assert server.client.get("/api/jobs", headers=BOB).json() == []
    assert [job["id"] for job in server.client.get("/api/jobs", headers=ANN).json()] == [job_id]
    assert server.client.delete(f"/api/jobs/{job_id}", headers=ANN).status_code == 204
    with pytest.raises(KeyError):
        server.blobs.get_bytes(f"audio/{job_id}.m4a")


def test_deleting_a_song_removes_its_files_and_keeps_the_credit_spent(server):
    song_id = _song(server)
    assert server.client.delete(f"/api/songs/{song_id}", headers=ANN).status_code == 204
    assert server.client.get("/api/songs", headers=ANN).json() == []
    assert server.store.get_job(song_id) is None
    for key in (f"songs/{song_id}/song.json", f"songs/{song_id}/easy.mid", f"audio/{song_id}.m4a"):
        with pytest.raises(KeyError):
            server.blobs.get_bytes(key)
    assert _me(server)["credits"]["total"] == 1


def test_the_plans_are_public(server):
    plans = server.client.get("/api/billing/plans").json()
    assert (plans["provider"], plans["environment"], plans["clientToken"], plans["freeSongs"]) == ("fake", None, None, 2)
    assert [(p["id"], p["songs"], p["displayPrice"]) for p in plans["plans"]] == [
        ("pack", 10, "€9"), ("monthly", 30, "€7"), ("yearly", 30, "€59")]


def test_a_fake_pack_purchase_adds_songs(server):
    response = server.client.post("/api/billing/fake/checkout", headers=ANN, json={"planId": "pack"})
    assert response.status_code == 204
    assert _me(server)["credits"] == {"total": 12, "permanent": 12, "subscription": None}
    assert _me(server, BOB)["credits"]["total"] == 2


def test_a_fake_subscription_can_be_bought_and_cancelled(server):
    assert server.client.post("/api/billing/fake/checkout", headers=ANN, json={"planId": "monthly"}).status_code == 204
    me = _me(server)
    assert me["credits"]["total"] == 32
    assert (me["credits"]["subscription"]["remaining"], me["credits"]["subscription"]["allowance"]) == (30, 30)
    assert (me["subscription"]["plan"], me["subscription"]["status"], me["subscription"]["endsAt"]) == (
        "monthly", "active", None)
    assert me["subscription"]["renewsAt"].endswith("Z")
    _song(server)
    assert _me(server)["credits"] == {**me["credits"], "total": 31,
                                      "subscription": {**me["credits"]["subscription"], "remaining": 29}}
    assert server.client.post("/api/billing/fake/cancel", headers=ANN).status_code == 204
    ended = _me(server)["subscription"]
    assert (ended["status"], ended["renewsAt"]) == ("active", None)
    assert ended["endsAt"] == me["subscription"]["renewsAt"]


def test_fake_checkout_refuses_unknown_plans_and_bad_bodies(server):
    response = server.client.post("/api/billing/fake/checkout", headers=ANN, json={"planId": "gold"})
    assert (response.status_code, response.json()["error"]["code"]) == (400, "bad_plan")
    assert server.client.post("/api/billing/fake/checkout", headers=ANN, json={}).status_code == 400
    assert server.client.post("/api/billing/fake/checkout", json={"planId": "pack"}).status_code == 401


def test_the_fake_provider_has_no_portal(server):
    response = server.client.post("/api/billing/portal", headers=ANN)
    assert (response.status_code, response.json()["error"]["code"]) == (409, "portal_unavailable")


class Everyone:
    """Sign-in that accepts any `Bearer <user id>`, standing in for Supabase."""

    def __init__(self):
        self.deleted: list[str] = []
        self.fail_delete = False

    def authenticate(self, authorization):
        user_id = (authorization or "").removeprefix("Bearer ")
        return User(user_id, f"{user_id}@example.com")

    def delete_user(self, user_id):
        if self.fail_delete:
            raise AuthUnavailable("down")
        self.deleted.append(user_id)


def _post_event(server, event: dict, *, secret: str = SECRET, timestamp: int | None = None):
    body = json.dumps(event).encode()
    timestamp = int(time.time()) if timestamp is None else timestamp
    digest = hmac.new(secret.encode(), f"{timestamp}:".encode() + body, hashlib.sha256).hexdigest()
    return server.client.post("/api/billing/webhook", content=body,
                              headers={"Paddle-Signature": f"ts={timestamp};h1={digest}"})


PACK_BOUGHT = {"event_id": "evt_1", "event_type": "transaction.completed", "occurred_at": "2027-03-01T09:00:00Z",
               "data": {"id": "txn_1", "status": "completed", "customer_id": "ctm_1",
                        "custom_data": {"user_id": "user-1"}, "items": [{"price": {"id": "pri_pack"}, "quantity": 1}]}}
USER_1 = {"Authorization": "Bearer user-1"}


def test_a_signed_paddle_event_adds_the_songs(make_server):
    server = make_server(parts={"auth": Everyone()}, **PADDLE)
    assert _me(server, USER_1)["credits"]["total"] == 2
    response = _post_event(server, PACK_BOUGHT)
    assert (response.status_code, response.json()) == (200, {"ok": True})
    assert _post_event(server, PACK_BOUGHT).status_code == 200
    assert _me(server, USER_1)["credits"]["total"] == 12


@pytest.mark.parametrize("change", [{"secret": "wrong"}, {"timestamp": 1000}])
def test_an_unsigned_or_stale_event_is_refused(make_server, change):
    server = make_server(parts={"auth": Everyone()}, **PADDLE)
    _me(server, USER_1)
    response = _post_event(server, PACK_BOUGHT, **change)
    assert (response.status_code, response.json()["error"]["code"]) == (401, "bad_signature")
    assert server.client.post("/api/billing/webhook", content=b"{}").status_code == 401
    assert _me(server, USER_1)["credits"]["total"] == 2


def test_there_is_no_webhook_without_paddle(server):
    assert server.client.post("/api/billing/webhook", content=b"{}").status_code == 404


def test_fake_purchases_do_not_exist_with_paddle(make_server):
    server = make_server(parts={"auth": Everyone()}, **PADDLE)
    assert server.client.post("/api/billing/fake/checkout", headers=USER_1, json={"planId": "pack"}).status_code == 404
    assert server.client.post("/api/billing/fake/cancel", headers=USER_1).status_code == 404
    plans = server.client.get("/api/billing/plans").json()
    assert (plans["provider"], plans["environment"], plans["clientToken"]) == ("paddle", "sandbox", "test_token")
    assert [p["id"] for p in plans["plans"]] == ["pack", "monthly"]


def test_deleting_the_account_does_not_bring_the_free_songs_back(server):
    _song(server)
    _song(server)
    assert server.client.delete("/api/me", headers=ANN).status_code == 204
    assert _me(server)["credits"]["total"] == 0
    assert upload(server.client, headers=ANN).status_code == 402


def test_parallel_uploads_cannot_exceed_the_limit_of_songs_in_analysis(make_server):
    release, barrier, answers = threading.Event(), threading.Barrier(6), []

    def slow(src, workdir, **kwargs):
        release.wait(10)
        raise PipelineError("no_melody", "No melody was found.")

    server = make_server(run=slow, auth="dev", billing="fake", api_key=None, free_songs=10, max_active_jobs=2)

    def send() -> None:
        barrier.wait()
        answers.append(upload(server.client, headers=ANN).status_code)

    threads = [threading.Thread(target=send) for _ in range(6)]
    try:
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        assert len(server.store.list_active_jobs()) <= 2
        assert set(answers) <= {202, 429} and answers.count(202) <= 2
    finally:
        release.set()
    assert server.runner.join_idle(10)
    assert _me(server)["credits"]["total"] == 10


def test_the_portal_needs_a_purchase_first(make_server):
    server = make_server(parts={"auth": Everyone()}, **PADDLE)
    response = server.client.post("/api/billing/portal", headers=USER_1)
    assert (response.status_code, response.json()["error"]["code"]) == (409, "no_customer")


def test_deleting_the_account_removes_songs_files_credits_and_the_sign_in(make_server):
    auth = Everyone()
    server = make_server(parts={"auth": auth}, **PADDLE)
    song_id = _song(server, USER_1)
    other = _song(server, {"Authorization": "Bearer user-2"})
    assert server.client.delete("/api/me", headers=USER_1).status_code == 204
    assert auth.deleted == ["user-1"]
    assert (server.store.get_song(song_id), server.store.get_job(song_id)) == (None, None)
    assert server.ledger.get_account("user-1") is None
    with pytest.raises(KeyError):
        server.blobs.get_bytes(f"songs/{song_id}/song.json")
    assert server.store.get_song(other) is not None
    assert server.blobs.get_bytes(f"songs/{other}/song.json")


def test_nothing_is_deleted_when_the_subscription_cannot_be_cancelled(make_server):
    class Down:
        provider, plans = "paddle", []

        def cancel_now(self, user_id):
            raise BillingUnavailable("down")

    server = make_server(parts={"auth": Everyone(), "billing": Down()}, **PADDLE)
    song_id = _song(server, USER_1)
    response = server.client.delete("/api/me", headers=USER_1)
    assert (response.status_code, response.json()["error"]["code"]) == (502, "billing_unavailable")
    assert server.store.get_song(song_id) is not None


def test_a_sign_in_that_cannot_be_removed_is_reported(make_server):
    auth = Everyone()
    auth.fail_delete = True
    server = make_server(parts={"auth": auth}, **PADDLE)
    response = server.client.delete("/api/me", headers=USER_1)
    assert (response.status_code, response.json()["error"]["code"]) == (502, "auth_unavailable")


def test_an_identity_provider_outage_is_not_a_sign_out(make_server):
    class Outage:
        def authenticate(self, authorization):
            raise AuthUnavailable("down")

    server = make_server(parts={"auth": Outage()}, **PADDLE)
    response = server.client.get("/api/me", headers=USER_1)
    assert (response.status_code, response.json()["error"]["code"]) == (503, "auth_unavailable")


def test_a_library_from_before_accounts_belongs_to_the_local_user(tmp_path):
    url = f"sqlite:///{tmp_path / 'old.db'}"
    old = create_engine(url)
    with old.begin() as conn:
        conn.execute(text(
            "CREATE TABLE songs (id VARCHAR(32) PRIMARY KEY, title TEXT NOT NULL, created_at DATETIME NOT NULL, "
            "duration_sec FLOAT NOT NULL, source_type VARCHAR(16) NOT NULL, key_tonic VARCHAR(4) NOT NULL, "
            "key_mode VARCHAR(8) NOT NULL, bpm FLOAT NOT NULL, chords JSON NOT NULL)"))
        conn.execute(text(
            "CREATE TABLE jobs (id VARCHAR(32) PRIMARY KEY, title TEXT NOT NULL, mode VARCHAR(16) NOT NULL, "
            "source VARCHAR(16) NOT NULL, duration_sec FLOAT NOT NULL, status VARCHAR(16) NOT NULL, "
            "progress FLOAT NOT NULL, preview JSON, song_id VARCHAR(32), error_code VARCHAR(64), error_message TEXT, "
            "audio_key TEXT NOT NULL, attempts INTEGER NOT NULL, created_at DATETIME NOT NULL, "
            "updated_at DATETIME NOT NULL)"))
        conn.execute(text(
            "INSERT INTO songs VALUES ('s1', 'Old song', '2026-11-09 10:00:00.000000', 200.0, 'vocal', 'A', 'minor', "
            "92.5, '[\"Am\"]')"))
        conn.execute(text(
            "INSERT INTO jobs VALUES ('s1', 'Old song', 'auto', 'file', 200.0, 'done', 1.0, NULL, 's1', NULL, NULL, "
            "'audio/s1.mp3', 1, '2026-11-09 10:00:00.000000', '2026-11-09 10:01:00.000000')"))
    old.dispose()

    for _ in range(2):   # opening it again must not try to add the column twice
        store = Store(url)
    assert [(song.id, song.user_id) for song in store.list_songs("local")] == [("s1", "local")]
    assert store.get_job("s1").user_id == "local"
    assert store.list_songs("someone-else") == []
    assert store.create_job(title="New", mode="auto", source="file", duration_sec=30, audio_key="",
                            user_id="u1").user_id == "u1"


def test_settings_default_to_the_personal_tool():
    settings = Settings.from_env({})
    assert (settings.auth, settings.billing, settings.accounts) == ("none", "none", False)
    assert (settings.free_songs, settings.pack_songs, settings.monthly_songs, settings.max_active_jobs) == (2, 10, 30, 2)


def test_dev_accounts_come_with_fake_billing():
    settings = Settings.from_env({"PIANOVERSE_AUTH": "dev", "PIANOVERSE_FREE_SONGS": "3"})
    assert (settings.auth, settings.billing, settings.accounts, settings.free_songs) == ("dev", "fake", True, 3)


def test_supabase_accounts_use_paddle_when_it_is_configured():
    env = {"PIANOVERSE_AUTH": "supabase", "PIANOVERSE_HOST": "0.0.0.0", "SUPABASE_URL": "https://x.supabase.co",
           "SUPABASE_ANON_KEY": "anon", "SUPABASE_SERVICE_KEY": "service"}
    assert Settings.from_env(env).billing == "none"
    settings = Settings.from_env({**env, "PADDLE_API_KEY": "key", "PADDLE_WEBHOOK_SECRET": "secret",
                                  "PADDLE_CLIENT_TOKEN": "live_token", "PADDLE_ENV": "live",
                                  "PADDLE_PRICE_PACK": "pri_1"})
    assert (settings.billing, settings.paddle_environment, settings.paddle_price_pack) == ("paddle", "live", "pri_1")
    assert settings.api_key is None


@pytest.mark.parametrize("env", [
    {"PIANOVERSE_AUTH": "magic"},
    {"PIANOVERSE_AUTH": "dev", "PIANOVERSE_HOST": "0.0.0.0"},
    {"PIANOVERSE_AUTH": "supabase", "PIANOVERSE_BILLING": "fake", "PIANOVERSE_HOST": "0.0.0.0",
     "SUPABASE_URL": "https://x.supabase.co", "SUPABASE_ANON_KEY": "anon"},
    {"PIANOVERSE_BILLING": "fake"},
    {"PIANOVERSE_AUTH": "supabase", "SUPABASE_URL": "https://x.supabase.co", "SUPABASE_ANON_KEY": "anon"},
    {"PIANOVERSE_AUTH": "supabase", "SUPABASE_URL": "https://x.supabase.co", "SUPABASE_ANON_KEY": "anon",
     "SUPABASE_SERVICE_KEY": "service", "PADDLE_API_KEY": "key"},
    {"PIANOVERSE_AUTH": "dev", "PADDLE_ENV": "production"},
    {"PIANOVERSE_AUTH": "dev", "PIANOVERSE_FREE_SONGS": "-1"},
])
def test_unsafe_or_incomplete_settings_refuse_to_start(env):
    with pytest.raises(ValueError):
        Settings.from_env(env)


def test_a_song_interrupted_by_a_restart_gives_its_credit_back(tmp_path):
    env = {"PIANOVERSE_DATA_DIR": str(tmp_path), "PIANOVERSE_AUTH": "dev"}
    with TestClient(app_from_env(env)) as client:
        user_id = client.get("/api/me", headers=ANN).json()["user"]["id"]
    store = Store(f"sqlite:///{tmp_path / 'pianoverse.db'}")
    job = store.create_job(title="x", mode="auto", source="file", duration_sec=30.0, audio_key="audio/x.m4a",
                           user_id=user_id)
    store.update_job(job.id, status="separating")
    build_ledger(Settings.from_env(env), store).spend(user_id, credit_ref(job.id))
    with TestClient(app_from_env(env)) as client:
        assert client.get(f"/api/jobs/{job.id}", headers=ANN).json()["error"]["code"] == "interrupted"
        assert client.get("/api/me", headers=ANN).json()["credits"]["total"] == 2
