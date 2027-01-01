from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from fake_pipeline import fake_run
from pianoverse_engine.server.api import build_ledger, create_app, credit_ref
from pianoverse_engine.server.blobs import LocalBlobs
from pianoverse_engine.server.runner import LocalRunner
from pianoverse_engine.server.store import Store
from server_helpers import Server, make_settings, thirty_seconds


@pytest.fixture
def make_server(tmp_path) -> Iterator[Callable[..., Server]]:
    """Build an app on a temp folder with a started LocalRunner; stops every runner afterwards."""
    runners: list[LocalRunner] = []

    def make(*, run: Any = fake_run, probe: Any = thirty_seconds, parts: dict[str, Any] | None = None,
             **settings: Any) -> Server:
        """`parts` replaces the app's auth or billing objects; everything else is a Settings field."""
        config = make_settings(tmp_path, **settings)
        store = Store(config.database_url)
        blobs = LocalBlobs(tmp_path / "blobs")
        ledger = build_ledger(config, store)
        runner = LocalRunner(store, blobs, run=run, on_failed=lambda job_id: ledger.refund(credit_ref(job_id)))
        runner.start()
        runners.append(runner)
        app = create_app(config, store, blobs, runner, probe=probe, ledger=ledger, **(parts or {}))
        return Server(client=TestClient(app), store=store, blobs=blobs, runner=runner, ledger=ledger)

    yield make
    for runner in runners:
        runner.stop()
