"""Accounts and song credits.

A song costs one credit. Credits come from two places: permanent ones (the sign-up gift and packs) and a
subscription's monthly allowance, which is spent first because it does not carry over.
"""
import calendar
import hashlib
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import Connection, Engine, delete, func, insert, select, update
from sqlalchemy.exc import IntegrityError

from .store import utcnow
from .tables import accounts, credit_entries, gift_claims, subscriptions

PERMANENT = "permanent"
SUBSCRIPTION = "subscription"
GRANT_REASONS = ("free", "pack")
JOB_REASONS = ("job", "job_refund")
ENTITLED_STATUSES = ("active", "trialing")


class NoCredits(Exception):
    pass


@dataclass(frozen=True)
class AccountRecord:
    user_id: str
    email: str | None
    billing_customer_id: str | None
    created_at: datetime
    updated_at: datetime


@dataclass(frozen=True)
class SubscriptionRecord:
    user_id: str
    provider_id: str
    plan: str
    status: str
    period_start: datetime | None
    period_end: datetime | None
    next_billed_at: datetime | None
    cancel_at: datetime | None
    event_at: datetime

    @property
    def entitled(self) -> bool:
        return self.status in ENTITLED_STATUSES and self.period_start is not None


@dataclass(frozen=True)
class Allowance:
    remaining: int
    allowance: int
    started_at: datetime
    resets_at: datetime


@dataclass(frozen=True)
class Balance:
    permanent: int
    subscription: Allowance | None

    @property
    def total(self) -> int:
        return max(self.permanent, 0) + (self.subscription.remaining if self.subscription else 0)


def add_months(start: datetime, months: int) -> datetime:
    """The same day and time `months` later, or the month's last day when it has no such day."""
    index = start.year * 12 + start.month - 1 + months
    year, month = divmod(index, 12)
    return start.replace(year=year, month=month + 1, day=min(start.day, calendar.monthrange(year, month + 1)[1]))


def usage_window(period_start: datetime, now: datetime) -> tuple[datetime, datetime]:
    """The month of the billing period that contains `now`, so a yearly plan also gets a monthly allowance."""
    months = max((now.year - period_start.year) * 12 + now.month - period_start.month, 0)
    if months and add_months(period_start, months) > now:
        months -= 1
    return add_months(period_start, months), add_months(period_start, months + 1)


def gift_claimant(user_id: str, email: str | None) -> str:
    """Who a sign-up gift is recorded against: a fingerprint of the email, which outlives the account."""
    if email is None:
        return hashlib.sha256(f"user:{user_id}".encode()).hexdigest()
    return hashlib.sha256(email.strip().lower().encode()).hexdigest()


def _aware(value: datetime | None) -> datetime | None:
    # SQLite hands back naive datetimes; everything stored here is UTC.
    if value is None or value.tzinfo is not None:
        return value
    return value.replace(tzinfo=UTC)


def _account(row) -> AccountRecord:
    return AccountRecord(**{**row, "created_at": _aware(row["created_at"]), "updated_at": _aware(row["updated_at"])})


def _subscription(row) -> SubscriptionRecord:
    times = ("period_start", "period_end", "next_billed_at", "cancel_at", "event_at")
    return SubscriptionRecord(**{**row, **{name: _aware(row[name]) for name in times}})


class Ledger:
    def __init__(self, engine: Engine, *, free_songs: int, monthly_songs: int):
        self._engine = engine
        self._free_songs = free_songs
        self._monthly_songs = monthly_songs

    def ensure_account(self, user_id: str, email: str | None) -> AccountRecord:
        """The user's account, created with the free songs the first time they are seen."""
        existing = self.get_account(user_id)
        if existing is not None and existing.email == email:
            return existing
        now = utcnow()
        try:
            with self._engine.begin() as conn:
                if existing is None:
                    conn.execute(insert(accounts).values(user_id=user_id, email=email, billing_customer_id=None,
                                                         created_at=now, updated_at=now))
                    claimant = gift_claimant(user_id, email)
                    claimed = conn.execute(select(gift_claims).where(gift_claims.c.claimant == claimant)).first()
                    if self._free_songs > 0 and claimed is None:
                        conn.execute(insert(gift_claims).values(claimant=claimant, claimed_at=now))
                        self._add(conn, user_id, self._free_songs, PERMANENT, "free", f"free:{user_id}", now)
                else:
                    conn.execute(update(accounts).where(accounts.c.user_id == user_id)
                                 .values(email=email, updated_at=now))
        except IntegrityError:
            pass   # a parallel request created it first
        account = self.get_account(user_id)
        assert account is not None
        return account

    def get_account(self, user_id: str) -> AccountRecord | None:
        return self._find_account(accounts.c.user_id == user_id)

    def account_for_customer(self, customer_id: str) -> AccountRecord | None:
        return self._find_account(accounts.c.billing_customer_id == customer_id)

    def _find_account(self, condition) -> AccountRecord | None:
        with self._engine.connect() as conn:
            row = conn.execute(select(accounts).where(condition)).mappings().first()
        return _account(row) if row else None

    def link_customer(self, user_id: str, customer_id: str) -> None:
        with self._engine.begin() as conn:
            conn.execute(update(accounts).where(accounts.c.user_id == user_id)
                         .values(billing_customer_id=customer_id, updated_at=utcnow()))

    def delete_user(self, user_id: str) -> None:
        with self._engine.begin() as conn:
            for table in (credit_entries, subscriptions, accounts):
                conn.execute(delete(table).where(table.c.user_id == user_id))

    def balance(self, user_id: str, now: datetime | None = None) -> Balance:
        with self._engine.connect() as conn:
            return self._balance(conn, user_id, now or utcnow())

    def _balance(self, conn: Connection, user_id: str, now: datetime) -> Balance:
        entries = credit_entries.c
        total = func.coalesce(func.sum(entries.amount), 0)
        permanent = conn.execute(
            select(total).where((entries.user_id == user_id) & (entries.bucket == PERMANENT))).scalar_one()
        subscription = self._current_subscription(conn, user_id)
        if subscription is None or not subscription.entitled:
            return Balance(permanent=permanent, subscription=None)
        assert subscription.period_start is not None
        start, end = usage_window(subscription.period_start, now)
        spent = -conn.execute(select(total).where(
            (entries.user_id == user_id) & (entries.bucket == SUBSCRIPTION)
            & (entries.created_at >= start) & (entries.created_at < end))).scalar_one()
        remaining = max(self._monthly_songs - max(spent, 0), 0)
        return Balance(permanent=permanent,
                       subscription=Allowance(remaining=remaining, allowance=self._monthly_songs,
                                              started_at=start, resets_at=end))

    def spend(self, user_id: str, ref: str, now: datetime | None = None) -> None:
        """Take one credit for `ref`; raises NoCredits when there is none."""
        now = now or utcnow()
        with self._engine.begin() as conn:
            self._lock(conn, user_id, now)
            balance = self._balance(conn, user_id, now)
            allowance = balance.subscription
            if allowance is not None and allowance.remaining > 0:
                # A period can start a moment after our clock; dated inside it, the spend still counts.
                self._add(conn, user_id, -1, SUBSCRIPTION, "job", ref, max(now, allowance.started_at))
            elif balance.permanent > 0:
                self._add(conn, user_id, -1, PERMANENT, "job", ref, now)
            else:
                raise NoCredits(user_id)

    def refund(self, ref: str) -> None:
        """Give back the credit spent for `ref`, once. Does nothing when nothing was spent."""
        try:
            with self._engine.begin() as conn:
                spent = conn.execute(select(credit_entries).where(credit_entries.c.ref == ref)).mappings().first()
                if spent is not None:
                    # Dated like the spend, so a subscription credit returns to the month it was taken from.
                    self._add(conn, spent["user_id"], -spent["amount"], spent["bucket"], "job_refund",
                              f"refund:{ref}", spent["created_at"])
        except IntegrityError:
            pass   # already refunded

    def grant(self, user_id: str, amount: int, reason: str, ref: str) -> bool:
        """Add permanent credits; False when this `ref` was granted before."""
        try:
            with self._engine.begin() as conn:
                self._add(conn, user_id, amount, PERMANENT, reason, ref, utcnow())
        except IntegrityError:
            return False
        return True

    def revoke_unspent(self, granted_ref: str) -> int:
        """Take back what is left of an earlier grant (a refunded pack), once; returns how many credits went."""
        now = utcnow()
        try:
            with self._engine.begin() as conn:
                granted = conn.execute(
                    select(credit_entries).where(credit_entries.c.ref == granted_ref)).mappings().first()
                if granted is None:
                    return 0
                self._lock(conn, granted["user_id"], now)
                left = self._unspent(conn, granted["user_id"]).get(granted_ref, 0)
                self._add(conn, granted["user_id"], -left, PERMANENT, "pack_refund", f"revoke:{granted_ref}", now)
                return left
        except IntegrityError:
            return 0

    @staticmethod
    def _unspent(conn: Connection, user_id: str) -> dict[str, int]:
        """How much of each permanent grant is left, when songs use up the oldest grant first."""
        rows = conn.execute(select(credit_entries).where(
            (credit_entries.c.user_id == user_id) & (credit_entries.c.bucket == PERMANENT)
        ).order_by(credit_entries.c.id)).mappings().all()
        revoked = {row["ref"].removeprefix("revoke:"): -row["amount"] for row in rows if row["reason"] == "pack_refund"}
        used = -sum(row["amount"] for row in rows if row["reason"] in JOB_REASONS)
        left: dict[str, int] = {}
        for row in rows:
            if row["reason"] in GRANT_REASONS:
                available = row["amount"] - revoked.get(row["ref"], 0)
                left[row["ref"]] = available - min(used, available)
                used -= min(used, available)
        return left

    @staticmethod
    def _lock(conn: Connection, user_id: str, now: datetime) -> None:
        # Writing the account row first makes parallel spends queue up (a row lock on Postgres, the write
        # lock on SQLite), so two uploads cannot both take the last credit.
        conn.execute(update(accounts).where(accounts.c.user_id == user_id).values(updated_at=now))

    @staticmethod
    def _add(conn: Connection, user_id: str, amount: int, bucket: str, reason: str, ref: str, now: datetime) -> None:
        conn.execute(insert(credit_entries).values(user_id=user_id, amount=amount, bucket=bucket, reason=reason,
                                                   ref=ref, created_at=now))

    def get_subscription(self, user_id: str) -> SubscriptionRecord | None:
        """The subscription that counts for this user: the one giving songs now, else the latest one."""
        with self._engine.connect() as conn:
            return self._current_subscription(conn, user_id)

    def list_subscriptions(self, user_id: str) -> list[SubscriptionRecord]:
        with self._engine.connect() as conn:
            return self._subscriptions(conn, user_id)

    @staticmethod
    def _subscriptions(conn: Connection, user_id: str) -> list[SubscriptionRecord]:
        rows = conn.execute(select(subscriptions).where(subscriptions.c.user_id == user_id)).mappings()
        return [_subscription(row) for row in rows]

    def _current_subscription(self, conn: Connection, user_id: str) -> SubscriptionRecord | None:
        owned = self._subscriptions(conn, user_id)
        return max(owned, key=lambda sub: (sub.entitled, sub.event_at, sub.provider_id), default=None)

    def save_subscription(self, record: SubscriptionRecord) -> bool:
        """Store a subscription's latest state; False when a newer event about it was already stored."""
        same = subscriptions.c.provider_id == record.provider_id
        with self._engine.begin() as conn:
            row = conn.execute(select(subscriptions).where(same)).mappings().first()
            if row is not None and _subscription(row).event_at > record.event_at:
                return False
            conn.execute(delete(subscriptions).where(same))
            conn.execute(insert(subscriptions).values(**vars(record)))
        return True
