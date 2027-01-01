import threading
from datetime import UTC, datetime, timedelta

import pytest

from pianoverse_engine.server.ledger import (
    Ledger, NoCredits, SubscriptionRecord, add_months, gift_claimant, usage_window,
)
from pianoverse_engine.server.store import Store

NOW = datetime(2027, 3, 10, 12, tzinfo=UTC)
STARTED = datetime(2027, 3, 1, 9, tzinfo=UTC)


@pytest.fixture
def ledger(tmp_path) -> Ledger:
    return Ledger(Store(f"sqlite:///{tmp_path / 'test.db'}").engine, free_songs=2, monthly_songs=3)


def _subscribe(ledger: Ledger, user_id: str = "u1", *, status: str = "active", plan: str = "monthly",
               provider_id: str = "sub_1", started: datetime | None = STARTED, event_at: datetime = STARTED,
               cancel_at: datetime | None = None) -> bool:
    return ledger.save_subscription(SubscriptionRecord(
        user_id=user_id, provider_id=provider_id, plan=plan, status=status, period_start=started,
        period_end=started and add_months(started, 1), next_billed_at=started and add_months(started, 1),
        cancel_at=cancel_at, event_at=event_at))


def test_add_months_keeps_the_day_or_falls_back_to_the_last_one():
    assert add_months(datetime(2027, 1, 31, 10, tzinfo=UTC), 1) == datetime(2027, 2, 28, 10, tzinfo=UTC)
    assert add_months(datetime(2027, 1, 31, 10, tzinfo=UTC), 13) == datetime(2028, 2, 29, 10, tzinfo=UTC)
    assert add_months(datetime(2027, 11, 15, tzinfo=UTC), 2) == datetime(2028, 1, 15, tzinfo=UTC)


@pytest.mark.parametrize(("now", "start", "end"), [
    (datetime(2027, 1, 31, 10, tzinfo=UTC), datetime(2027, 1, 31, 10, tzinfo=UTC), datetime(2027, 2, 28, 10, tzinfo=UTC)),
    (datetime(2027, 2, 28, 9, tzinfo=UTC), datetime(2027, 1, 31, 10, tzinfo=UTC), datetime(2027, 2, 28, 10, tzinfo=UTC)),
    (datetime(2027, 3, 1, tzinfo=UTC), datetime(2027, 2, 28, 10, tzinfo=UTC), datetime(2027, 3, 31, 10, tzinfo=UTC)),
    (datetime(2027, 12, 31, 11, tzinfo=UTC), datetime(2027, 12, 31, 10, tzinfo=UTC), datetime(2028, 1, 31, 10, tzinfo=UTC)),
    (datetime(2026, 12, 1, tzinfo=UTC), datetime(2027, 1, 31, 10, tzinfo=UTC), datetime(2027, 2, 28, 10, tzinfo=UTC)),
])
def test_usage_window_is_the_month_of_the_period_around_now(now, start, end):
    assert usage_window(datetime(2027, 1, 31, 10, tzinfo=UTC), now) == (start, end)


def test_a_new_account_gets_the_free_songs_once(ledger):
    account = ledger.ensure_account("u1", "a@example.com")
    assert (account.user_id, account.email, account.billing_customer_id) == ("u1", "a@example.com", None)
    ledger.ensure_account("u1", "a@example.com")
    balance = ledger.balance("u1")
    assert (balance.permanent, balance.subscription, balance.total) == (2, None, 2)


def test_a_changed_email_is_stored_without_another_gift(ledger):
    ledger.ensure_account("u1", "old@example.com")
    assert ledger.ensure_account("u1", "new@example.com").email == "new@example.com"
    assert ledger.balance("u1").total == 2


def test_the_gift_is_not_given_again_after_deleting_the_account(ledger):
    ledger.ensure_account("u1", "Ann@Example.com")
    ledger.spend("u1", "job:a")
    ledger.delete_user("u1")
    ledger.ensure_account("u1", "ann@example.com")
    ledger.ensure_account("u2", " ann@example.com ")
    assert (ledger.balance("u1").total, ledger.balance("u2").total) == (0, 0)
    ledger.ensure_account("u3", "bob@example.com")
    assert ledger.balance("u3").total == 2


def test_the_gift_is_remembered_by_a_fingerprint_not_the_email():
    assert gift_claimant("u1", "Ann@Example.com") == gift_claimant("u2", "ann@example.com")
    assert "ann" not in gift_claimant("u1", "ann@example.com")
    assert gift_claimant("u1", None) != gift_claimant("u2", None)


def test_no_free_songs_when_the_gift_is_zero(tmp_path):
    ledger = Ledger(Store(f"sqlite:///{tmp_path / 'test.db'}").engine, free_songs=0, monthly_songs=3)
    ledger.ensure_account("u1", None)
    assert ledger.balance("u1").total == 0


def test_spending_takes_one_credit_until_none_are_left(ledger):
    ledger.ensure_account("u1", None)
    ledger.spend("u1", "job:a")
    ledger.spend("u1", "job:b")
    assert ledger.balance("u1").total == 0
    with pytest.raises(NoCredits):
        ledger.spend("u1", "job:c")


def test_spending_without_an_account_is_refused(ledger):
    with pytest.raises(NoCredits):
        ledger.spend("nobody", "job:a")


def test_a_refund_returns_the_credit_only_once(ledger):
    ledger.ensure_account("u1", None)
    ledger.spend("u1", "job:a")
    ledger.refund("job:a")
    ledger.refund("job:a")
    ledger.refund("job:never-spent")
    assert ledger.balance("u1").total == 2


def test_a_grant_is_applied_once_per_reference(ledger):
    ledger.ensure_account("u1", None)
    assert ledger.grant("u1", 10, "pack", "txn:1") is True
    assert ledger.grant("u1", 10, "pack", "txn:1") is False
    assert ledger.balance("u1").permanent == 12


def test_the_subscription_allowance_is_spent_before_permanent_credits(ledger):
    ledger.ensure_account("u1", None)
    _subscribe(ledger)
    balance = ledger.balance("u1", NOW)
    assert (balance.subscription.remaining, balance.subscription.allowance, balance.total) == (3, 3, 5)
    assert balance.subscription.resets_at == datetime(2027, 4, 1, 9, tzinfo=UTC)
    for job in "abc":
        ledger.spend("u1", f"job:{job}", NOW)
    assert (ledger.balance("u1", NOW).subscription.remaining, ledger.balance("u1", NOW).permanent) == (0, 2)
    ledger.spend("u1", "job:d", NOW)
    assert ledger.balance("u1", NOW).permanent == 1


def test_the_allowance_comes_back_the_next_month_without_carrying_over(ledger):
    ledger.ensure_account("u1", None)
    _subscribe(ledger)
    ledger.spend("u1", "job:a", NOW)
    assert ledger.balance("u1", NOW).subscription.remaining == 2
    assert ledger.balance("u1", NOW + timedelta(days=31)).subscription.remaining == 3


def test_a_yearly_plan_gets_the_allowance_every_month(ledger):
    ledger.ensure_account("u1", None)
    _subscribe(ledger, plan="yearly")
    in_june = datetime(2027, 6, 20, tzinfo=UTC)
    ledger.spend("u1", "job:a", in_june)
    allowance = ledger.balance("u1", in_june).subscription
    assert (allowance.remaining, allowance.resets_at) == (2, datetime(2027, 7, 1, 9, tzinfo=UTC))
    assert ledger.balance("u1", datetime(2027, 7, 2, tzinfo=UTC)).subscription.remaining == 3


def test_a_subscription_refund_returns_to_the_month_it_was_spent_in(ledger):
    ledger.ensure_account("u1", None)
    _subscribe(ledger)
    ledger.spend("u1", "job:a", NOW)
    ledger.refund("job:a")
    assert ledger.balance("u1", NOW).subscription.remaining == 3
    assert ledger.balance("u1", NOW + timedelta(days=31)).subscription.remaining == 3


@pytest.mark.parametrize("status", ["past_due", "paused", "canceled"])
def test_only_a_running_subscription_gives_songs(ledger, status):
    ledger.ensure_account("u1", None)
    _subscribe(ledger, status=status)
    assert ledger.balance("u1", NOW).subscription is None


def test_older_news_about_the_same_subscription_is_ignored(ledger):
    assert _subscribe(ledger, event_at=NOW) is True
    assert _subscribe(ledger, status="canceled", event_at=NOW - timedelta(minutes=1)) is False
    assert ledger.get_subscription("u1").status == "active"
    assert _subscribe(ledger, status="canceled", started=None, event_at=NOW + timedelta(minutes=1)) is True
    stored = ledger.get_subscription("u1")
    assert (stored.status, stored.period_start, stored.entitled) == ("canceled", None, False)


def test_each_subscription_is_tracked_on_its_own(ledger):
    ledger.ensure_account("u1", None)
    _subscribe(ledger, provider_id="sub_month", event_at=NOW)
    _subscribe(ledger, provider_id="sub_year", plan="yearly", event_at=NOW + timedelta(hours=1))
    assert {sub.provider_id for sub in ledger.list_subscriptions("u1")} == {"sub_month", "sub_year"}
    _subscribe(ledger, provider_id="sub_month", status="canceled", started=None, event_at=NOW + timedelta(hours=2))
    current = ledger.get_subscription("u1")
    assert (current.provider_id, current.plan, current.entitled) == ("sub_year", "yearly", True)
    assert ledger.balance("u1", NOW).subscription.remaining == 3


def test_the_subscription_shown_is_the_latest_when_none_gives_songs(ledger):
    _subscribe(ledger, provider_id="sub_a", status="canceled", started=None, event_at=NOW)
    _subscribe(ledger, provider_id="sub_b", status="past_due", event_at=NOW + timedelta(hours=1))
    assert ledger.get_subscription("u1").provider_id == "sub_b"
    assert ledger.get_subscription("nobody") is None


def test_a_refunded_pack_loses_only_the_songs_not_yet_used(ledger):
    ledger.ensure_account("u1", None)
    ledger.grant("u1", 10, "pack", "txn:1")
    for n in range(5):
        ledger.spend("u1", f"job:{n}")
    assert ledger.revoke_unspent("txn:1") == 7
    assert ledger.revoke_unspent("txn:1") == 0
    assert ledger.revoke_unspent("txn:unknown") == 0
    assert ledger.balance("u1").permanent == 0


def test_refunding_a_used_up_pack_leaves_a_later_pack_alone(ledger):
    ledger.ensure_account("u1", None)
    ledger.grant("u1", 10, "pack", "txn:1")
    for n in range(12):
        ledger.spend("u1", f"job:{n}")
    ledger.grant("u1", 10, "pack", "txn:2")
    assert ledger.revoke_unspent("txn:1") == 0
    assert ledger.balance("u1").permanent == 10
    ledger.spend("u1", "job:x")
    ledger.refund("job:x")
    assert ledger.revoke_unspent("txn:2") == 10
    assert ledger.balance("u1").permanent == 0


def test_songs_use_up_the_oldest_grant_first(ledger):
    ledger.ensure_account("u1", None)
    ledger.grant("u1", 10, "pack", "txn:1")
    ledger.grant("u1", 10, "pack", "txn:2")
    for n in range(5):
        ledger.spend("u1", f"job:{n}")
    assert ledger.revoke_unspent("txn:2") == 10
    assert ledger.revoke_unspent("txn:1") == 7
    assert ledger.balance("u1").permanent == 0


def test_a_period_that_starts_slightly_in_the_future_still_counts_spending(ledger):
    ledger.ensure_account("u1", None)
    _subscribe(ledger, started=NOW + timedelta(minutes=5))
    for job in "abc":
        ledger.spend("u1", f"job:{job}", NOW)
    assert ledger.balance("u1", NOW).subscription.remaining == 0
    assert ledger.balance("u1", NOW + timedelta(minutes=10)).subscription.remaining == 0


def test_customers_are_linked_and_found(ledger):
    ledger.ensure_account("u1", None)
    ledger.link_customer("u1", "ctm_1")
    assert ledger.account_for_customer("ctm_1").user_id == "u1"
    assert ledger.account_for_customer("ctm_2") is None


def test_deleting_a_user_removes_everything_about_them(ledger):
    for user in ("u1", "u2"):
        ledger.ensure_account(user, None)
        _subscribe(ledger, user)
    ledger.delete_user("u1")
    assert (ledger.get_account("u1"), ledger.get_subscription("u1"), ledger.balance("u1").total) == (None, None, 0)
    assert ledger.balance("u2", NOW).total == 5


def test_parallel_uploads_cannot_both_take_the_last_credit(tmp_path):
    ledger = Ledger(Store(f"sqlite:///{tmp_path / 'test.db'}").engine, free_songs=1, monthly_songs=3)
    ledger.ensure_account("u1", None)
    outcomes: list[str] = []
    start = threading.Barrier(8)

    def spend(n: int) -> None:
        start.wait()
        try:
            ledger.spend("u1", f"job:{n}")
            outcomes.append("spent")
        except NoCredits:
            outcomes.append("refused")

    threads = [threading.Thread(target=spend, args=(n,)) for n in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert sorted(outcomes) == ["refused"] * 7 + ["spent"]
    assert ledger.balance("u1").permanent == 0
