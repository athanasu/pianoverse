import hashlib
import hmac
from datetime import UTC, datetime

import pytest

from pianoverse_engine.server.auth import User
from pianoverse_engine.server.billing import (
    Billing, BillingUnavailable, NoCustomer, PaddleApi, plans_from, verify_signature,
)
from pianoverse_engine.server.ledger import Ledger
from pianoverse_engine.server.store import Store
from server_helpers import make_settings

SECRET = "pdl_ntfset_test"
PADDLE = dict(auth="supabase", billing="paddle", supabase_url="https://x.supabase.co", supabase_anon_key="anon",
              paddle_api_key="key", paddle_webhook_secret=SECRET, paddle_client_token="test_token",
              paddle_price_pack="pri_pack", paddle_price_monthly="pri_month", paddle_price_yearly="pri_year")
STARTS, ENDS = "2027-03-01T09:00:00.000Z", "2027-04-01T09:00:00.000Z"
IN_MARCH = datetime(2027, 3, 10, tzinfo=UTC)


def signature(body: bytes, timestamp: int, secret: str = SECRET) -> str:
    return hmac.new(secret.encode(), f"{timestamp}:".encode() + body, hashlib.sha256).hexdigest()


class Paddle:
    """Stands in for Paddle's API and records what it was asked. Every customer has `email`."""

    def __init__(self, status: int = 201, data=None, email: str | None = "ann@example.com"):
        self.status = status
        self.data = data
        self.email = email
        self.calls: list[tuple[str, str, dict[str, str], dict]] = []

    def __call__(self, method, url, headers, body=None):
        if method == "GET":
            return 200, {"data": {"email": self.email}}
        self.calls.append((method, url, headers, body))
        return self.status, {"data": self.data}


@pytest.fixture
def ledger(tmp_path) -> Ledger:
    ledger = Ledger(Store(f"sqlite:///{tmp_path / 'test.db'}").engine, free_songs=2, monthly_songs=30)
    ledger.ensure_account("u1", "ann@example.com")
    return ledger


@pytest.fixture
def billing(tmp_path, ledger) -> Billing:
    return Billing(make_settings(tmp_path, **PADDLE), ledger, paddle=PaddleApi("key", "sandbox", send=Paddle()))


def transaction(transaction_id: str = "txn_1", *, price: str = "pri_pack", quantity: int = 1,
                user_id: str | None = "u1", customer: str = "ctm_1") -> dict:
    return {"event_id": f"evt_{transaction_id}", "event_type": "transaction.completed",
            "occurred_at": "2027-03-01T09:00:00Z",
            "data": {"id": transaction_id, "status": "completed", "customer_id": customer, "origin": "web",
                     "custom_data": {"user_id": user_id} if user_id else None,
                     "items": [{"price": {"id": price}, "quantity": quantity}]}}


def subscription(kind: str = "subscription.created", *, status: str = "active", price: str = "pri_month",
                 occurred_at: str = STARTS, period: bool = True, scheduled_change: dict | None = None,
                 user_id: str | None = "u1", subscription_id: str = "sub_1") -> dict:
    return {"event_id": "evt_s", "event_type": kind, "occurred_at": occurred_at,
            "data": {"id": subscription_id, "status": status, "customer_id": "ctm_1",
                     "custom_data": {"user_id": user_id} if user_id else None,
                     "items": [{"price": {"id": price}, "quantity": 1, "status": "active"}],
                     "current_billing_period": {"starts_at": STARTS, "ends_at": ENDS} if period else None,
                     "next_billed_at": ENDS if period else None, "scheduled_change": scheduled_change}}


def test_a_signature_made_with_the_secret_is_accepted():
    body = b'{"event_type":"transaction.completed"}'
    assert verify_signature(body, f"ts=1000;h1={signature(body, 1000)}", SECRET, now=1003)


def test_any_of_several_signatures_may_match():
    body = b"{}"
    header = f"ts=1000;h1={signature(body, 1000, 'old-secret')};h1={signature(body, 1000)}"
    assert verify_signature(body, header, SECRET, now=1000)


@pytest.mark.parametrize("header", [
    None, "", "ts=1000", "h1=abc", "ts=abc;h1=abc", "ts=1000;h1=é", f"ts=1000;h1={signature(b'{}', 1000, 'other')}",
    f"ts=1001;h1={signature(b'{}', 1000)}",
])
def test_a_wrong_or_malformed_signature_is_refused(header):
    assert not verify_signature(b"{}", header, SECRET, now=1000)


def test_a_changed_body_or_an_old_timestamp_is_refused():
    body = b'{"amount":1}'
    header = f"ts=1000;h1={signature(body, 1000)}"
    assert not verify_signature(b'{"amount":2}', header, SECRET, now=1000)
    assert not verify_signature(body, header, SECRET, now=1000 + 301)


def test_paddle_plans_are_the_ones_with_a_price(tmp_path):
    settings = make_settings(tmp_path, **{**PADDLE, "paddle_price_yearly": None, "pack_songs": 12})
    assert [(p.id, p.kind, p.songs, p.billed_every, p.price_id, p.display_price) for p in plans_from(settings)] == [
        ("pack", "pack", 12, None, "pri_pack", None), ("monthly", "subscription", 30, "month", "pri_month", None)]


def test_fake_plans_carry_their_own_prices_and_no_plans_without_billing(tmp_path):
    fake = plans_from(make_settings(tmp_path, auth="dev", billing="fake"))
    assert [(p.id, p.price_id, p.display_price) for p in fake] == [
        ("pack", "fake_pack", "€9"), ("monthly", "fake_monthly", "€7"), ("yearly", "fake_yearly", "€59")]
    assert plans_from(make_settings(tmp_path)) == []


def test_the_plans_answer_tells_the_app_how_to_open_the_checkout(billing):
    answer = billing.plans_json()
    assert (answer["provider"], answer["environment"], answer["clientToken"], answer["freeSongs"]) == (
        "paddle", "sandbox", "test_token", 2)
    assert answer["plans"][0] == {"id": "pack", "kind": "pack", "songs": 10, "interval": None, "priceId": "pri_pack"}


def test_a_completed_pack_purchase_adds_its_songs_once(billing, ledger):
    billing.handle_event(transaction(quantity=2))
    billing.handle_event(transaction(quantity=2))
    assert ledger.balance("u1").permanent == 22
    assert ledger.get_account("u1").billing_customer_id == "ctm_1"


def test_a_subscription_payment_adds_no_permanent_songs(billing, ledger):
    billing.handle_event(transaction(price="pri_month"))
    assert ledger.balance("u1").permanent == 2


def test_a_customer_with_someone_elses_email_is_never_linked(tmp_path, ledger):
    paddle = Paddle(email="victim@example.com",
                    data={"urls": {"general": {"overview": "https://portal.example/victim"}}})
    billing = Billing(make_settings(tmp_path, **PADDLE), ledger, paddle=PaddleApi("key", "sandbox", send=paddle))
    billing.handle_event(transaction(customer="ctm_victim"))
    assert ledger.balance("u1").permanent == 12
    assert ledger.get_account("u1").billing_customer_id is None
    with pytest.raises(NoCustomer):
        billing.portal_url("u1")


def test_a_customer_is_not_linked_while_paddle_cannot_confirm_the_email(tmp_path, ledger):
    def down(method, url, headers, body=None):
        raise OSError("no route")

    billing = Billing(make_settings(tmp_path, **PADDLE), ledger, paddle=PaddleApi("key", "sandbox", send=down))
    billing.handle_event(transaction())
    assert ledger.balance("u1").permanent == 12
    assert ledger.get_account("u1").billing_customer_id is None


def test_a_purchase_without_our_user_id_is_matched_by_customer(billing, ledger):
    billing.handle_event(transaction("txn_1"))
    billing.handle_event(transaction("txn_2", user_id=None))
    assert ledger.balance("u1").permanent == 22


def test_a_purchase_for_nobody_we_know_changes_nothing(billing, ledger):
    billing.handle_event(transaction(user_id="someone-else", customer="ctm_9"))
    billing.handle_event(transaction("txn_2", user_id=None, customer="ctm_9"))
    assert ledger.balance("u1").permanent == 2
    assert ledger.get_account("someone-else") is None


def test_a_new_subscription_gives_the_monthly_songs(billing, ledger):
    billing.handle_event(subscription())
    stored = ledger.get_subscription("u1")
    assert (stored.plan, stored.status, stored.provider_id) == ("monthly", "active", "sub_1")
    assert stored.period_start == datetime(2027, 3, 1, 9, tzinfo=UTC)
    assert stored.next_billed_at == datetime(2027, 4, 1, 9, tzinfo=UTC)
    assert ledger.balance("u1", IN_MARCH).subscription.remaining == 30


def test_a_scheduled_cancellation_is_remembered(billing, ledger):
    billing.handle_event(subscription())
    billing.handle_event(subscription("subscription.updated", occurred_at="2027-03-05T00:00:00Z",
                                      scheduled_change={"action": "cancel", "effective_at": ENDS}))
    assert ledger.get_subscription("u1").cancel_at == datetime(2027, 4, 1, 9, tzinfo=UTC)
    billing.handle_event(subscription("subscription.updated", occurred_at="2027-03-06T00:00:00Z",
                                      scheduled_change={"action": "pause", "effective_at": ENDS}))
    assert ledger.get_subscription("u1").cancel_at is None


def test_a_cancelled_subscription_stops_giving_songs(billing, ledger):
    billing.handle_event(subscription())
    billing.handle_event(subscription("subscription.canceled", status="canceled", period=False,
                                      occurred_at="2027-03-20T00:00:00Z"))
    assert ledger.get_subscription("u1").status == "canceled"
    assert ledger.balance("u1", IN_MARCH).subscription is None


def test_events_that_arrive_late_do_not_undo_newer_ones(billing, ledger):
    billing.handle_event(subscription("subscription.canceled", status="canceled", period=False,
                                      occurred_at="2027-03-20T00:00:00Z"))
    billing.handle_event(subscription("subscription.updated", occurred_at="2027-03-05T00:00:00Z"))
    assert ledger.get_subscription("u1").status == "canceled"


def test_a_subscription_to_something_else_is_ignored(billing, ledger):
    billing.handle_event(subscription(price="pri_other"))
    billing.handle_event(subscription(price="pri_pack"))
    assert ledger.get_subscription("u1") is None


def test_an_approved_refund_takes_back_the_unused_songs(billing, ledger):
    billing.handle_event(transaction())
    ledger.spend("u1", "job:a")
    refund = {"event_type": "adjustment.updated",
              "data": {"id": "adj_1", "action": "refund", "status": "approved", "transaction_id": "txn_1"}}
    billing.handle_event(refund)
    billing.handle_event({**refund, "event_type": "adjustment.created"})
    assert ledger.balance("u1").permanent == 1


def test_several_refunds_of_one_pack_never_eat_another_pack(billing, ledger):
    billing.handle_event(transaction("txn_1"))
    billing.handle_event(transaction("txn_2"))
    for adjustment in ("adj_1", "adj_2"):
        billing.handle_event({"event_type": "adjustment.created", "data": {
            "id": adjustment, "action": "refund", "status": "approved", "transaction_id": "txn_1"}})
    assert ledger.balance("u1").permanent == 12


def test_a_chargeback_takes_the_songs_back_too(billing, ledger):
    billing.handle_event(transaction())
    billing.handle_event({"event_type": "adjustment.created", "data": {
        "id": "adj_2", "action": "chargeback", "status": "approved", "transaction_id": "txn_1"}})
    assert ledger.balance("u1").permanent == 2


@pytest.mark.parametrize("change", [{"status": "pending_approval"}, {"status": "rejected"}, {"action": "credit"},
                                    {"action": "chargeback_warning"}])
def test_other_adjustments_leave_the_songs_alone(billing, ledger, change):
    billing.handle_event(transaction())
    billing.handle_event({"event_type": "adjustment.created", "data": {
        "id": "adj_1", "action": "refund", "status": "approved", "transaction_id": "txn_1", **change}})
    assert ledger.balance("u1").permanent == 12


@pytest.mark.parametrize("event", [{}, {"event_type": "transaction.completed"}, {"event_type": 5, "data": {}},
                                   {"event_type": "transaction.completed", "data": {"items": "nope"}},
                                   {"event_type": "customer.created", "data": {"id": "ctm_1"}}])
def test_events_we_do_not_understand_are_ignored(billing, ledger, event):
    billing.handle_event(event)
    assert ledger.balance("u1").permanent == 2


def test_the_portal_link_comes_from_paddle_for_the_linked_customer(tmp_path, ledger):
    paddle = Paddle(data={"urls": {"general": {"overview": "https://portal.example/overview"}}})
    billing = Billing(make_settings(tmp_path, **PADDLE), ledger, paddle=PaddleApi("key", "sandbox", send=paddle))
    with pytest.raises(NoCustomer):
        billing.portal_url("u1")
    ledger.link_customer("u1", "ctm_1")
    assert billing.portal_url("u1") == "https://portal.example/overview"
    assert paddle.calls == [("POST", "https://sandbox-api.paddle.com/customers/ctm_1/portal-sessions",
                             {"Authorization": "Bearer key"}, {})]


@pytest.mark.parametrize("paddle", [Paddle(500), Paddle(201, {"urls": {}})])
def test_a_portal_failure_is_reported_as_billing_being_down(tmp_path, ledger, paddle):
    billing = Billing(make_settings(tmp_path, **PADDLE), ledger, paddle=PaddleApi("key", "live", send=paddle))
    ledger.link_customer("u1", "ctm_1")
    with pytest.raises(BillingUnavailable):
        billing.portal_url("u1")
    assert paddle.calls[0][1].startswith("https://api.paddle.com/")


def test_deleting_an_account_cancels_its_subscription_at_once(tmp_path, ledger):
    paddle = Paddle(200, {})
    billing = Billing(make_settings(tmp_path, **PADDLE), ledger, paddle=PaddleApi("key", "sandbox", send=paddle))
    billing.cancel_now("u1")
    assert paddle.calls == []
    billing.handle_event(subscription())
    billing.handle_event(subscription(subscription_id="sub_2", price="pri_year"))
    billing.handle_event(subscription("subscription.canceled", subscription_id="sub_3", status="canceled",
                                      period=False))
    billing.cancel_now("u1")
    assert sorted(call[1] for call in paddle.calls) == [
        "https://sandbox-api.paddle.com/subscriptions/sub_1/cancel",
        "https://sandbox-api.paddle.com/subscriptions/sub_2/cancel"]
    assert paddle.calls[0][2:] == ({"Authorization": "Bearer key"}, {"effective_from": "immediately"})


def test_an_already_cancelled_subscription_is_not_cancelled_again(tmp_path, ledger):
    paddle = Paddle(200, {})
    billing = Billing(make_settings(tmp_path, **PADDLE), ledger, paddle=PaddleApi("key", "sandbox", send=paddle))
    billing.handle_event(subscription("subscription.canceled", status="canceled", period=False))
    billing.cancel_now("u1")
    assert paddle.calls == []


def test_the_fake_provider_sells_through_the_same_events(tmp_path, ledger):
    billing = Billing(make_settings(tmp_path, auth="dev", billing="fake"), ledger)
    ann = User("u1", "ann@example.com")
    assert billing.fake_purchase(ann, "pack") is True
    assert billing.fake_purchase(ann, "pack") is True
    assert billing.fake_purchase(ann, "nope") is False
    assert ledger.balance("u1").permanent == 22
    assert billing.fake_purchase(ann, "yearly") is True
    stored = ledger.get_subscription("u1")
    assert (stored.plan, stored.status, stored.cancel_at) == ("yearly", "active", None)
    assert ledger.balance("u1").subscription.remaining == 30
    billing.fake_cancel(ann)
    stored = ledger.get_subscription("u1")
    assert (stored.status, stored.cancel_at) == ("active", stored.period_end)
    assert stored.next_billed_at is None
