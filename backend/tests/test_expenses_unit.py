from datetime import date
from decimal import Decimal
import pytest
from fastapi import HTTPException

from app.services.expenses import calculate_household_balances, compute_splits, simplify_debts
from app.services.chores import advance_due_date


def test_equal_split_exact_sum_with_repeating_decimal():
    splits = compute_splits(
        Decimal("100.00"),
        "equal",
        [{"user_id": "u3"}, {"user_id": "u1"}, {"user_id": "u2"}],
    )
    assert sum(s["amount"] for s in splits) == Decimal("100.00")
    # Deterministic remainder allocation sorted by user_id -> u1 gets 33.34, u2/u3 get 33.33
    amounts = {s["user_id"]: s["amount"] for s in splits}
    assert amounts == {"u1": Decimal("33.34"), "u2": Decimal("33.33"), "u3": Decimal("33.33")}


def test_exact_split_validation():
    splits = compute_splits(
        Decimal("1500.00"),
        "exact",
        [{"user_id": "u1", "amount": Decimal("1000.00")}, {"user_id": "u2", "amount": Decimal("500.00")}],
    )
    assert sum(s["amount"] for s in splits) == Decimal("1500.00")

    with pytest.raises(HTTPException) as exc:
        compute_splits(
            Decimal("1500.00"),
            "exact",
            [{"user_id": "u1", "amount": Decimal("900.00")}, {"user_id": "u2", "amount": Decimal("500.00")}],
        )
    assert exc.value.status_code == 400


def test_percentage_split_rounding_and_validation():
    splits = compute_splits(
        Decimal("1000.01"),
        "percentage",
        [
            {"user_id": "u1", "percentage": Decimal("33.34")},
            {"user_id": "u2", "percentage": Decimal("33.33")},
            {"user_id": "u3", "percentage": Decimal("33.33")},
        ],
    )
    assert sum(s["amount"] for s in splits) == Decimal("1000.01")

    with pytest.raises(HTTPException):
        compute_splits(
            Decimal("100.00"),
            "percentage",
            [{"user_id": "u1", "percentage": Decimal("60")}, {"user_id": "u2", "percentage": Decimal("30")}],
        )


def test_shares_split_deterministic():
    splits = compute_splits(
        Decimal("250.00"),
        "shares",
        [
            {"user_id": "u1", "shares": Decimal("2")},
            {"user_id": "u2", "shares": Decimal("1")},
            {"user_id": "u3", "shares": Decimal("1")},
        ],
    )
    amounts = {s["user_id"]: s["amount"] for s in splits}
    assert amounts == {"u1": Decimal("125.00"), "u2": Decimal("62.50"), "u3": Decimal("62.50")}


def test_debt_simplification_minimizes_transfers():
    # u1 is owed 500, u2 owes 200, u3 owes 300
    transfers = simplify_debts({"u1": 50000, "u2": -20000, "u3": -30000})
    assert len(transfers) == 2
    assert transfers[0] == {"from_user_id": "u3", "to_user_id": "u1", "amount": "300.00"}
    assert transfers[1] == {"from_user_id": "u2", "to_user_id": "u1", "amount": "200.00"}


def test_balances_with_settlements():
    class FakeSplit:
        def __init__(self, user_id, amount):
            self.user_id = user_id
            self.amount = Decimal(amount)

    class FakeExpense:
        def __init__(self, paid_by, amount, splits):
            self.paid_by = paid_by
            self.amount = Decimal(amount)
            self.splits = splits
            self.is_reversed = False

    class FakeSettlement:
        def __init__(self, payer_id, payee_id, amount):
            self.payer_id = payer_id
            self.payee_id = payee_id
            self.amount = Decimal(amount)

    exp = FakeExpense("u1", "300.00", [FakeSplit("u1", "100.00"), FakeSplit("u2", "100.00"), FakeSplit("u3", "100.00")])
    sett = FakeSettlement("u2", "u1", "100.00")

    res = calculate_household_balances(["u1", "u2", "u3"], [exp], [sett])
    by_user = {m["user_id"]: m for m in res["members"]}
    assert by_user["u1"]["net_balance"] == "100.00"
    assert by_user["u2"]["net_balance"] == "0.00"
    assert by_user["u3"]["net_balance"] == "-100.00"
    assert res["suggested_settlements"] == [{"from_user_id": "u3", "to_user_id": "u1", "amount": "100.00"}]


def test_advance_due_date_month_end_safe():
    assert advance_due_date(date(2026, 1, 31), "monthly") == date(2026, 2, 28)
    assert advance_due_date(date(2026, 3, 1), "weekly") == date(2026, 3, 8)
    assert advance_due_date(date(2026, 3, 1), "biweekly") == date(2026, 3, 15)
