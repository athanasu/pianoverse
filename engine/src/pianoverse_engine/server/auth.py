"""Who is calling: one of three ways to turn the Authorization header into a user."""
import hashlib
import hmac
import json
import re
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Protocol

from .tables import LOCAL_USER

DEV_PREFIX = "dev:"
EMAIL = re.compile(r"[^@\s:]{1,64}@[^@\s:]{1,255}")
TIMEOUT_SEC = 5


class Unauthorized(Exception):
    pass


class AuthUnavailable(Exception):
    pass


@dataclass(frozen=True)
class User:
    id: str
    email: str | None = None


class Authenticator(Protocol):
    def authenticate(self, authorization: str | None) -> User: ...
    def delete_user(self, user_id: str) -> None: ...


def _bearer(authorization: str | None) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme != "Bearer" or not token:
        raise Unauthorized
    return token


class KeyAuth:
    """The personal tool: one shared key, or none at all on localhost, and a single local user."""

    def __init__(self, api_key: str | None):
        self._api_key = api_key

    def authenticate(self, authorization: str | None) -> User:
        if self._api_key is not None:
            expected = f"Bearer {self._api_key}".encode()
            if authorization is None or not hmac.compare_digest(authorization.encode(), expected):
                raise Unauthorized
        return User(LOCAL_USER)

    def delete_user(self, user_id: str) -> None:
        pass


class DevAuth:
    """Accounts without an identity provider, for local development: the token names the user."""

    def authenticate(self, authorization: str | None) -> User:
        token = _bearer(authorization)
        email = token.removeprefix(DEV_PREFIX).lower()
        if not token.startswith(DEV_PREFIX) or not EMAIL.fullmatch(email):
            raise Unauthorized
        return User(f"dev-{hashlib.sha256(email.encode()).hexdigest()[:16]}", email)

    def delete_user(self, user_id: str) -> None:
        pass


class Send(Protocol):
    def __call__(self, method: str, url: str, headers: dict[str, str],
                 body: dict[str, Any] | None = None) -> tuple[int, Any]: ...


def send_json(method: str, url: str, headers: dict[str, str], body: dict[str, Any] | None = None) -> tuple[int, Any]:
    data = None if body is None else json.dumps(body).encode()
    if data is not None:
        headers = {**headers, "Content-Type": "application/json"}
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SEC) as response:
            status, raw = response.status, response.read()
    except urllib.error.HTTPError as err:
        status, raw = err.code, err.read()
    try:
        return status, json.loads(raw) if raw else None
    except ValueError:
        return status, None


class SupabaseAuth:
    """Asks Supabase who a token belongs to, and remembers the answer for a minute.

    Asking instead of checking the signature needs no signing key here, and a token Supabase stops
    accepting stops working here once the cached answer expires.
    """

    def __init__(self, url: str, anon_key: str, service_key: str | None = None, *,
                 send: Send = send_json, ttl_sec: float = 60, clock: Callable[[], float] = time.monotonic,
                 max_cached: int = 10_000):
        self._url = url.rstrip("/")
        self._anon_key = anon_key
        self._service_key = service_key
        self._send = send
        self._ttl = ttl_sec
        self._clock = clock
        self._max_cached = max_cached
        self._cache: dict[str, tuple[float, User]] = {}
        self._lock = threading.Lock()

    def authenticate(self, authorization: str | None) -> User:
        token = _bearer(authorization)
        key = hashlib.sha256(token.encode()).hexdigest()
        now = self._clock()
        with self._lock:
            cached = self._cache.get(key)
        if cached is not None and cached[0] > now:
            return cached[1]
        user = self._ask(token)
        with self._lock:
            if len(self._cache) >= self._max_cached:
                self._cache = {k: v for k, v in self._cache.items() if v[0] > now}
            if len(self._cache) < self._max_cached:
                self._cache[key] = (now + self._ttl, user)
        return user

    def _ask(self, token: str) -> User:
        try:
            status, body = self._send("GET", f"{self._url}/auth/v1/user",
                                      {"Authorization": f"Bearer {token}", "apikey": self._anon_key})
        except OSError as err:
            raise AuthUnavailable from err
        if status in (401, 403):
            raise Unauthorized
        if status != 200 or not isinstance(body, dict) or not isinstance(body.get("id"), str):
            raise AuthUnavailable(f"unexpected answer from the identity provider: {status}")
        email = body.get("email")
        return User(body["id"], email if isinstance(email, str) and email else None)

    def delete_user(self, user_id: str) -> None:
        if self._service_key is None:
            raise AuthUnavailable("SUPABASE_SERVICE_KEY is needed to delete a user")
        try:
            status, _ = self._send("DELETE", f"{self._url}/auth/v1/admin/users/{user_id}",
                                   {"Authorization": f"Bearer {self._service_key}", "apikey": self._service_key})
        except OSError as err:
            raise AuthUnavailable from err
        if status not in (200, 204, 404):
            raise AuthUnavailable(f"could not delete the user: {status}")
        with self._lock:
            self._cache = {k: v for k, v in self._cache.items() if v[1].id != user_id}
