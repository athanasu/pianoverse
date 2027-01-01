"""Selling songs: the plans, and what each Paddle event does to a user's credits and subscription."""
import hashlib
import hmac
import logging
import uuid
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Any, Literal

from .auth import Send, User, send_json
from .config import Settings
from .ledger import AccountRecord, Ledger, SubscriptionRecord, add_months
from .store import utcnow

log = logging.getLogger(__name__)

PADDLE_API = {"sandbox": "https://sandbox-api.paddle.com", "live": "https://api.paddle.com"}
# Wider than the 5 seconds Paddle's SDKs use (developer.paddle.com/webhooks/signature-verification): a clock
# a few seconds off would otherwise reject every payment. Handlers are idempotent, so a replay changes nothing.
SIGNATURE_TOLERANCE_SEC = 300
MONEY_RETURNED = ("refund", "chargeback")
FAKE_PRICES = {"pack": "€9", "monthly": "€7", "yearly": "€59"}


class BillingUnavailable(Exception):
    pass


class NoCustomer(Exception):
    pass


@dataclass(frozen=True)
class Plan:
    id: str
    kind: Literal["pack", "subscription"]
    songs: int   # in the pack, or per month of a subscription
    billed_every: Literal["month", "year"] | None
    price_id: str
    display_price: str | None = None   # only the fake provider knows its prices; Paddle's come from Paddle.js

    def as_json(self) -> dict[str, Any]:
        out: dict[str, Any] = {"id": self.id, "kind": self.kind, "songs": self.songs, "interval": self.billed_every,
                               "priceId": self.price_id}
        if self.display_price is not None:
            out["displayPrice"] = self.display_price
        return out


def plans_from(settings: Settings) -> list[Plan]:
    plans = [(Plan("pack", "pack", settings.pack_songs, None, ""), settings.paddle_price_pack),
             (Plan("monthly", "subscription", settings.monthly_songs, "month", ""), settings.paddle_price_monthly),
             (Plan("yearly", "subscription", settings.monthly_songs, "year", ""), settings.paddle_price_yearly)]
    if settings.billing == "fake":
        return [replace(plan, price_id=f"fake_{plan.id}", display_price=FAKE_PRICES[plan.id]) for plan, _ in plans]
    if settings.billing == "paddle":
        return [replace(plan, price_id=price_id) for plan, price_id in plans if price_id]
    return []


def verify_signature(raw_body: bytes, header: str | None, secret: str, now: float,
                     tolerance_sec: float = SIGNATURE_TOLERANCE_SEC) -> bool:
    """Check a `Paddle-Signature: ts=…;h1=…` header against the exact bytes Paddle sent."""
    timestamp, signatures = None, []
    for part in (header or "").split(";"):
        name, _, value = part.strip().partition("=")
        if name == "ts":
            timestamp = value
        elif name == "h1":
            signatures.append(value)   # Paddle sends more than one while a secret is being rotated
    if timestamp is None or not timestamp.isdigit() or abs(now - int(timestamp)) > tolerance_sec:
        return False
    expected = hmac.new(secret.encode(), timestamp.encode() + b":" + raw_body, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected.encode(), signature.encode()) for signature in signatures)


def _time(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


class PaddleApi:
    def __init__(self, api_key: str, environment: str, *, send: Send = send_json):
        self._base = PADDLE_API[environment]
        self._headers = {"Authorization": f"Bearer {api_key}"}
        self._send = send

    def _call(self, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
        try:
            status, answer = self._send(method, f"{self._base}{path}", self._headers, body)
        except OSError as err:
            raise BillingUnavailable from err
        if status not in (200, 201) or not isinstance(answer, dict):
            raise BillingUnavailable(f"Paddle answered {status} to {path}")
        return answer.get("data")

    def customer_email(self, customer_id: str) -> str | None:
        data = self._call("GET", f"/customers/{customer_id}")
        email = data.get("email") if isinstance(data, dict) else None
        return email if isinstance(email, str) else None

    def portal_url(self, customer_id: str) -> str:
        data = self._call("POST", f"/customers/{customer_id}/portal-sessions", {})
        try:
            return str(data["urls"]["general"]["overview"])
        except (KeyError, TypeError):
            raise BillingUnavailable("Paddle sent no portal link") from None

    def cancel_subscription(self, subscription_id: str) -> None:
        self._call("POST", f"/subscriptions/{subscription_id}/cancel", {"effective_from": "immediately"})


class Billing:
    def __init__(self, settings: Settings, ledger: Ledger, *, paddle: PaddleApi | None = None):
        self.provider = settings.billing
        self.plans = plans_from(settings)
        self._settings = settings
        self._ledger = ledger
        self._paddle = paddle
        if paddle is None and settings.billing == "paddle":
            assert settings.paddle_api_key is not None
            self._paddle = PaddleApi(settings.paddle_api_key, settings.paddle_environment)

    def plans_json(self) -> dict[str, Any]:
        paddle = self.provider == "paddle"
        return {
            "provider": self.provider,
            "environment": self._settings.paddle_environment if paddle else None,
            "clientToken": self._settings.paddle_client_token if paddle else None,
            "freeSongs": self._settings.free_songs,
            "plans": [plan.as_json() for plan in self.plans],
        }

    def _plan_for_price(self, price_id: Any, kind: str) -> Plan | None:
        return next((plan for plan in self.plans if plan.price_id == price_id and plan.kind == kind), None)

    def handle_event(self, event: dict[str, Any]) -> None:
        """Apply one event in Paddle's webhook shape. Safe to call twice with the same event."""
        kind, data = event.get("event_type"), event.get("data")
        if not isinstance(kind, str) or not isinstance(data, dict):
            return
        if kind == "transaction.completed":
            self._on_transaction(data)
        elif kind.startswith("subscription."):
            self._on_subscription(data, _time(event.get("occurred_at")) or utcnow())
        elif kind in ("adjustment.created", "adjustment.updated"):
            self._on_adjustment(data)

    def _user_id(self, data: dict[str, Any]) -> str | None:
        """Who an event is about: the user id we attached at checkout, else the customer we already know."""
        custom, customer_id = data.get("custom_data"), data.get("customer_id")
        wanted = custom.get("user_id") if isinstance(custom, dict) else None
        account = self._ledger.get_account(wanted) if isinstance(wanted, str) else None
        if account is None and isinstance(customer_id, str):
            account = self._ledger.account_for_customer(customer_id)
        if account is None:
            log.warning("billing event for an unknown user (customer %s)", customer_id)
            return None
        if isinstance(customer_id, str) and account.billing_customer_id != customer_id:
            self._link(account, customer_id)
        return account.user_id

    def _link(self, account: AccountRecord, customer_id: str) -> None:
        """Remember the user's Paddle customer, which is what the portal opens.

        The checkout runs in the buyer's browser, so they choose its email and may pick one that belongs to
        someone else's customer. Only a customer with the account's own, verified email is linked.
        """
        if self._paddle is not None:
            try:
                email = self._paddle.customer_email(customer_id)
            except BillingUnavailable as err:
                log.warning("could not check customer %s, not linking it: %s", customer_id, err)
                return
            if email is None or account.email is None or email.strip().lower() != account.email.strip().lower():
                log.warning("customer %s does not have the email of user %s, not linking it",
                            customer_id, account.user_id)
                return
        self._ledger.link_customer(account.user_id, customer_id)

    @staticmethod
    def _items(data: dict[str, Any]) -> list[tuple[Any, int]]:
        out = []
        for item in data.get("items") or []:
            price = item.get("price") if isinstance(item, dict) else None
            quantity = item.get("quantity", 1) if isinstance(item, dict) else 1
            if isinstance(price, dict):
                out.append((price.get("id"), quantity if isinstance(quantity, int) and quantity > 0 else 1))
        return out

    def _on_transaction(self, data: dict[str, Any]) -> None:
        user_id, transaction_id = self._user_id(data), data.get("id")
        if user_id is None or not isinstance(transaction_id, str):
            return
        songs = sum(plan.songs * quantity for price_id, quantity in self._items(data)
                    if (plan := self._plan_for_price(price_id, "pack")) is not None)
        if songs and self._ledger.grant(user_id, songs, "pack", f"txn:{transaction_id}"):
            log.info("granted %d songs to %s for %s", songs, user_id, transaction_id)

    def _on_subscription(self, data: dict[str, Any], occurred_at: datetime) -> None:
        plan = next((plan for price_id, _ in self._items(data)
                     if (plan := self._plan_for_price(price_id, "subscription")) is not None), None)
        subscription_id, status = data.get("id"), data.get("status")
        if plan is None or not isinstance(subscription_id, str) or not isinstance(status, str):
            return
        user_id = self._user_id(data)
        if user_id is None:
            return
        period, change = data.get("current_billing_period") or {}, data.get("scheduled_change") or {}
        self._ledger.save_subscription(SubscriptionRecord(
            user_id=user_id, provider_id=subscription_id, plan=plan.id, status=status,
            period_start=_time(period.get("starts_at")), period_end=_time(period.get("ends_at")),
            next_billed_at=_time(data.get("next_billed_at")),
            cancel_at=_time(change.get("effective_at")) if change.get("action") == "cancel" else None,
            event_at=occurred_at,
        ))

    def _on_adjustment(self, data: dict[str, Any]) -> None:
        transaction_id = data.get("transaction_id")
        if data.get("action") not in MONEY_RETURNED or data.get("status") != "approved":
            return
        if isinstance(transaction_id, str):
            # Any approved refund of a pack, full or partial, takes back whatever of that pack is unused.
            taken = self._ledger.revoke_unspent(f"txn:{transaction_id}")
            if taken:
                log.info("took back %d songs after a refund of %s", taken, transaction_id)

    def portal_url(self, user_id: str) -> str:
        account = self._ledger.get_account(user_id)
        if self._paddle is None or account is None or account.billing_customer_id is None:
            raise NoCustomer
        return self._paddle.portal_url(account.billing_customer_id)

    def cancel_now(self, user_id: str) -> None:
        """End every subscription of the user at once, so a deleted account is never charged again."""
        for subscription in self._ledger.list_subscriptions(user_id):
            if subscription.status != "canceled" and self._paddle is not None:
                self._paddle.cancel_subscription(subscription.provider_id)

    def fake_purchase(self, user: User, plan_id: str) -> bool:
        """Buy a plan without Paddle, by handling the event Paddle would have sent; False for an unknown plan."""
        plan = next((plan for plan in self.plans if plan.id == plan_id), None)
        if plan is None:
            return False
        now = utcnow()
        data: dict[str, Any] = {
            "customer_id": f"ctm_fake_{user.id}", "custom_data": {"user_id": user.id},
            "items": [{"price": {"id": plan.price_id}, "quantity": 1}],
        }
        if plan.kind == "pack":
            data |= {"id": f"txn_fake_{uuid.uuid4().hex}", "status": "completed"}
            event_type = "transaction.completed"
        else:
            ends = add_months(now, 12 if plan.billed_every == "year" else 1)
            data |= {"id": f"sub_fake_{user.id}", "status": "active", "next_billed_at": ends.isoformat(),
                     "current_billing_period": {"starts_at": now.isoformat(), "ends_at": ends.isoformat()}}
            event_type = "subscription.created"
        self.handle_event({"event_type": event_type, "occurred_at": now.isoformat(), "data": data})
        return True

    def fake_cancel(self, user: User) -> None:
        """Schedule the cancellation for the end of the paid period, as a `subscription.updated` event."""
        subscription = self._ledger.get_subscription(user.id)
        plan = next((plan for plan in self.plans if subscription and plan.id == subscription.plan), None)
        if subscription is None or plan is None or subscription.period_start is None:
            return
        ends = subscription.period_end or subscription.period_start
        self.handle_event({"event_type": "subscription.updated", "occurred_at": utcnow().isoformat(), "data": {
            "id": subscription.provider_id, "status": subscription.status, "customer_id": f"ctm_fake_{user.id}",
            "custom_data": {"user_id": user.id}, "items": [{"price": {"id": plan.price_id}, "quantity": 1}],
            "current_billing_period": {"starts_at": subscription.period_start.isoformat(),
                                       "ends_at": ends.isoformat()},
            "next_billed_at": None, "scheduled_change": {"action": "cancel", "effective_at": ends.isoformat()},
        }})
