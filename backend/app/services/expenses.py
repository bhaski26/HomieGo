import csv
import io
from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP
from fastapi import HTTPException

TWO_PLACES = Decimal("0.01")


def to_minor(amount: Decimal | str | int) -> int:
    dec = Decimal(str(amount)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    return int((dec * 100).to_integral_value(rounding=ROUND_HALF_UP))


def from_minor(minor: int) -> Decimal:
    return (Decimal(minor) / Decimal(100)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def compute_splits(
    total_amount: Decimal,
    split_type: str,
    participants: list[dict],
) -> list[dict]:
    """
    Compute exact, deterministic expense splits using integer minor currency units.
    Guarantees sum(split.amount) == total_amount with zero floating-point drift.

    participants: list of {"user_id": str, "amount": Decimal|None, "percentage": Decimal|None, "shares": Decimal|None}
    """
    if not participants:
        raise HTTPException(status_code=400, detail="At least one participant is required.")

    seen = set()
    ordered = []
    for p in participants:
        uid = p["user_id"]
        if uid in seen:
            raise HTTPException(status_code=400, detail="Duplicate participant in expense split.")
        seen.add(uid)
        ordered.append(p)

    # Sort deterministically by user_id for reproducible remainder allocation
    ordered.sort(key=lambda item: item["user_id"])
    total_minor = to_minor(total_amount)
    if total_minor <= 0:
        raise HTTPException(status_code=400, detail="Expense amount must be positive.")

    n = len(ordered)
    result: list[dict] = []

    if split_type == "equal":
        base = total_minor // n
        remainder = total_minor - (base * n)
        for idx, p in enumerate(ordered):
            share_minor = base + (1 if idx < remainder else 0)
            result.append(
                {
                    "user_id": p["user_id"],
                    "amount": from_minor(share_minor),
                    "percentage": None,
                    "shares": Decimal("1"),
                }
            )
        return result

    if split_type == "exact":
        assigned_total = 0
        for p in ordered:
            if p.get("amount") is None:
                raise HTTPException(status_code=400, detail="Exact split requires an amount for each participant.")
            m = to_minor(p["amount"])
            if m < 0:
                raise HTTPException(status_code=400, detail="Split amounts cannot be negative.")
            assigned_total += m
            result.append(
                {
                    "user_id": p["user_id"],
                    "amount": from_minor(m),
                    "percentage": None,
                    "shares": None,
                }
            )
        if assigned_total != total_minor:
            raise HTTPException(
                status_code=400,
                detail=f"Exact split amounts ({from_minor(assigned_total)}) must equal total ({from_minor(total_minor)}).",
            )
        return result

    if split_type == "percentage":
        pct_sum = Decimal("0")
        pcts = []
        for p in ordered:
            if p.get("percentage") is None:
                raise HTTPException(status_code=400, detail="Percentage split requires a percentage for each participant.")
            pct = Decimal(str(p["percentage"])).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
            if pct < 0:
                raise HTTPException(status_code=400, detail="Percentages cannot be negative.")
            pct_sum += pct
            pcts.append((p["user_id"], pct))
        if pct_sum != Decimal("100.00"):
            raise HTTPException(
                status_code=400,
                detail=f"Percentages must sum to 100.00% (got {pct_sum}%).",
            )
        raw_minors = []
        allocated = 0
        for uid, pct in pcts:
            exact_val = (Decimal(total_minor) * pct) / Decimal("100")
            floor_val = int(exact_val)
            frac = exact_val - Decimal(floor_val)
            raw_minors.append([uid, pct, floor_val, frac])
            allocated += floor_val
        remainder = total_minor - allocated
        # Distribute remainder by largest fractional part, tie-breaking by user_id
        for item in sorted(raw_minors, key=lambda x: (-x[3], x[0]))[:remainder]:
            item[2] += 1
        for uid, pct, minor_val, _ in raw_minors:
            result.append(
                {
                    "user_id": uid,
                    "amount": from_minor(minor_val),
                    "percentage": pct,
                    "shares": None,
                }
            )
        return result

    if split_type == "shares":
        total_shares = Decimal("0")
        share_list = []
        for p in ordered:
            raw_s = p.get("shares")
            if raw_s is None:
                raise HTTPException(status_code=400, detail="Share-based split requires shares for each participant.")
            s = Decimal(str(raw_s))
            if s <= 0:
                raise HTTPException(status_code=400, detail="Share values must be positive.")
            total_shares += s
            share_list.append((p["user_id"], s))
        raw_minors = []
        allocated = 0
        for uid, s in share_list:
            exact_val = (Decimal(total_minor) * s) / total_shares
            floor_val = int(exact_val)
            frac = exact_val - Decimal(floor_val)
            raw_minors.append([uid, s, floor_val, frac])
            allocated += floor_val
        remainder = total_minor - allocated
        for item in sorted(raw_minors, key=lambda x: (-x[3], x[0]))[:remainder]:
            item[2] += 1
        for uid, s, minor_val, _ in raw_minors:
            result.append(
                {
                    "user_id": uid,
                    "amount": from_minor(minor_val),
                    "percentage": None,
                    "shares": s.quantize(TWO_PLACES, rounding=ROUND_HALF_UP),
                }
            )
        return result

    raise HTTPException(status_code=400, detail=f"Unsupported split type: {split_type}")


def calculate_household_balances(
    member_ids: list[str],
    expenses: list,
    settlements: list,
) -> dict:
    """
    Calculate per-member totals, net balances, pairwise balances, and simplified settlement suggestions.
    All arithmetic is performed in integer minor units.
    """
    paid_minor: dict[str, int] = defaultdict(int)
    owed_minor: dict[str, int] = defaultdict(int)
    settled_out_minor: dict[str, int] = defaultdict(int)
    settled_in_minor: dict[str, int] = defaultdict(int)
    # pairwise[debtor][creditor] = minor amount debtor owes creditor
    pairwise: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))

    all_ids = set(member_ids)
    total_spend_minor = 0

    for exp in expenses:
        if getattr(exp, "is_reversed", False):
            continue
        exp_minor = to_minor(exp.amount)
        total_spend_minor += exp_minor
        payer = exp.paid_by
        all_ids.add(payer)
        paid_minor[payer] += exp_minor
        for sp in exp.splits:
            all_ids.add(sp.user_id)
            s_minor = to_minor(sp.amount)
            owed_minor[sp.user_id] += s_minor
            if sp.user_id != payer and s_minor > 0:
                pairwise[sp.user_id][payer] += s_minor

    for st in settlements:
        st_minor = to_minor(st.amount)
        all_ids.add(st.payer_id)
        all_ids.add(st.payee_id)
        settled_out_minor[st.payer_id] += st_minor
        settled_in_minor[st.payee_id] += st_minor
        # Settlement from payer -> payee reduces what payer owes payee
        pairwise[st.payer_id][st.payee_id] -= st_minor

    members_summary = []
    net_map: dict[str, int] = {}
    for uid in sorted(all_ids):
        # Net > 0 means member is owed money (receivable); Net < 0 means member owes money (payable)
        net = (paid_minor[uid] - owed_minor[uid]) + (settled_out_minor[uid] - settled_in_minor[uid])
        net_map[uid] = net
        members_summary.append(
            {
                "user_id": uid,
                "total_paid": str(from_minor(paid_minor[uid])),
                "total_share": str(from_minor(owed_minor[uid])),
                "settled_paid": str(from_minor(settled_out_minor[uid])),
                "settled_received": str(from_minor(settled_in_minor[uid])),
                "net_balance": str(from_minor(net)),
                "amount_receivable": str(from_minor(max(net, 0))),
                "amount_owed": str(from_minor(max(-net, 0))),
            }
        )

    # Collapse pairwise balances
    member_to_member = []
    id_list = sorted(all_ids)
    for i, u1 in enumerate(id_list):
        for u2 in id_list[i + 1 :]:
            diff = pairwise[u1][u2] - pairwise[u2][u1]
            if diff > 0:
                member_to_member.append(
                    {"from_user_id": u1, "to_user_id": u2, "amount": str(from_minor(diff))}
                )
            elif diff < 0:
                member_to_member.append(
                    {"from_user_id": u2, "to_user_id": u1, "amount": str(from_minor(-diff))}
                )

    simplified = simplify_debts(net_map)

    return {
        "total_expenses": str(from_minor(total_spend_minor)),
        "members": members_summary,
        "member_to_member": member_to_member,
        "suggested_settlements": simplified,
    }


def simplify_debts(net_minor_map: dict[str, int]) -> list[dict]:
    """Greedy debt simplification minimizing transaction count, deterministic ordering."""
    creditors = [[uid, amt] for uid, amt in sorted(net_minor_map.items()) if amt > 0]
    debtors = [[uid, -amt] for uid, amt in sorted(net_minor_map.items()) if amt < 0]

    creditors.sort(key=lambda x: (-x[1], x[0]))
    debtors.sort(key=lambda x: (-x[1], x[0]))

    transfers = []
    i = j = 0
    while i < len(debtors) and j < len(creditors):
        d_uid, d_amt = debtors[i]
        c_uid, c_amt = creditors[j]
        pay = min(d_amt, c_amt)
        if pay > 0:
            transfers.append(
                {
                    "from_user_id": d_uid,
                    "to_user_id": c_uid,
                    "amount": str(from_minor(pay)),
                }
            )
        debtors[i][1] -= pay
        creditors[j][1] -= pay
        if debtors[i][1] == 0:
            i += 1
        if creditors[j][1] == 0:
            j += 1
    return transfers


def summarize_expenses(expenses: list) -> dict:
    by_category: dict[str, int] = defaultdict(int)
    by_month: dict[str, int] = defaultdict(int)
    for exp in expenses:
        if getattr(exp, "is_reversed", False):
            continue
        m = to_minor(exp.amount)
        by_category[exp.category or "other"] += m
        month_key = exp.expense_date.strftime("%Y-%m") if exp.expense_date else "unknown"
        by_month[month_key] += m

    return {
        "by_category": [
            {"category": cat, "total": str(from_minor(val))}
            for cat, val in sorted(by_category.items(), key=lambda x: -x[1])
        ],
        "by_month": [
            {"month": month, "total": str(from_minor(val))}
            for month, val in sorted(by_month.items())
        ],
    }


def export_expenses_csv(expenses: list, user_names: dict[str, str]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Date", "Label", "Category", "Amount", "Currency", "Split Type", "Paid By", "Splits", "Notes", "Status"]
    )
    for exp in expenses:
        splits_str = "; ".join(
            f"{user_names.get(sp.user_id, sp.user_id)}: {sp.amount}" for sp in exp.splits
        )
        writer.writerow(
            [
                exp.expense_date.isoformat() if exp.expense_date else "",
                exp.label,
                exp.category,
                str(exp.amount),
                exp.currency,
                exp.split_type,
                user_names.get(exp.paid_by, exp.paid_by),
                splits_str,
                exp.notes or "",
                "Reversed" if exp.is_reversed else "Active",
            ]
        )
    return buf.getvalue()
