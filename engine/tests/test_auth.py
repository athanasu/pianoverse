import pytest

from pianoverse_engine.server.auth import AuthUnavailable, DevAuth, KeyAuth, SupabaseAuth, Unauthorized, User


def test_key_auth_is_the_local_user_when_the_key_matches():
    assert KeyAuth("secret").authenticate("Bearer secret") == User("local")
    assert KeyAuth(None).authenticate(None) == User("local")


@pytest.mark.parametrize("header", [None, "Bearer wrong", "secret", "Basic secret"])
def test_key_auth_refuses_anything_else(header):
    with pytest.raises(Unauthorized):
        KeyAuth("secret").authenticate(header)


def test_dev_auth_names_the_user_in_the_token():
    user = DevAuth().authenticate("Bearer dev:Ann@Example.com")
    assert user.email == "ann@example.com"
    assert user == DevAuth().authenticate("Bearer dev:ann@example.com")
    assert user.id != DevAuth().authenticate("Bearer dev:bob@example.com").id


@pytest.mark.parametrize("header", [None, "Bearer", "Bearer ann@example.com", "Bearer dev:", "Bearer dev:not-an-email",
                                    "Bearer dev:a@b@c", "dev:ann@example.com"])
def test_dev_auth_refuses_malformed_tokens(header):
    with pytest.raises(Unauthorized):
        DevAuth().authenticate(header)


class Supabase:
    """Stands in for the Supabase auth server and counts the questions it gets."""

    def __init__(self, status: int = 200, body=None):
        self.status = status
        self.body = {"id": "user-1", "email": "ann@example.com"} if body is None else body
        self.calls: list[tuple[str, str, dict[str, str]]] = []

    def __call__(self, method, url, headers, body=None):
        self.calls.append((method, url, headers))
        return self.status, self.body


def test_supabase_auth_asks_who_the_token_belongs_to():
    server = Supabase()
    auth = SupabaseAuth("https://x.supabase.co/", "anon", send=server)
    assert auth.authenticate("Bearer token-1") == User("user-1", "ann@example.com")
    assert server.calls == [("GET", "https://x.supabase.co/auth/v1/user",
                             {"Authorization": "Bearer token-1", "apikey": "anon"})]


def test_supabase_auth_remembers_a_token_for_a_while():
    server, now = Supabase(), [100.0]
    auth = SupabaseAuth("https://x.supabase.co", "anon", send=server, ttl_sec=60, clock=lambda: now[0])
    auth.authenticate("Bearer token-1")
    now[0] += 59
    auth.authenticate("Bearer token-1")
    assert len(server.calls) == 1
    now[0] += 2
    auth.authenticate("Bearer token-1")
    auth.authenticate("Bearer token-2")
    assert len(server.calls) == 3


@pytest.mark.parametrize("status", [401, 403])
def test_supabase_auth_refuses_what_supabase_refuses(status):
    with pytest.raises(Unauthorized):
        SupabaseAuth("https://x.supabase.co", "anon", send=Supabase(status, {})).authenticate("Bearer bad")


@pytest.mark.parametrize(("status", "body"), [(500, None), (200, {"email": "no-id@example.com"}), (200, [])])
def test_supabase_auth_reports_an_outage_instead_of_signing_people_out(status, body):
    with pytest.raises(AuthUnavailable):
        SupabaseAuth("https://x.supabase.co", "anon", send=Supabase(status, body)).authenticate("Bearer token")


def test_supabase_auth_reports_a_network_failure_as_an_outage():
    def down(method, url, headers, body=None):
        raise OSError("no route")

    with pytest.raises(AuthUnavailable):
        SupabaseAuth("https://x.supabase.co", "anon", send=down).authenticate("Bearer token")


def test_supabase_auth_needs_a_bearer_token():
    server = Supabase()
    with pytest.raises(Unauthorized):
        SupabaseAuth("https://x.supabase.co", "anon", send=server).authenticate(None)
    assert server.calls == []


def test_deleting_a_user_uses_the_service_key_and_forgets_their_tokens():
    server = Supabase()
    auth = SupabaseAuth("https://x.supabase.co", "anon", "service", send=server)
    auth.authenticate("Bearer token-1")
    auth.delete_user("user-1")
    assert server.calls[-1] == ("DELETE", "https://x.supabase.co/auth/v1/admin/users/user-1",
                                {"Authorization": "Bearer service", "apikey": "service"})
    auth.authenticate("Bearer token-1")
    assert len(server.calls) == 3


def test_deleting_a_user_without_the_service_key_fails_loudly():
    with pytest.raises(AuthUnavailable):
        SupabaseAuth("https://x.supabase.co", "anon", send=Supabase()).delete_user("user-1")
