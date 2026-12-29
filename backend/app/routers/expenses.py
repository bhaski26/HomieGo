from datetime import date
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..core.storage import read_private_file, save_private_receipt
from ..database import get_db, utcnow
from ..models import Expense, ExpenseSplit, HouseholdMember, Settlement, User
from ..schemas import ExpenseIn, SettlementIn
from ..services.expenses import (
    calculate_household_balances,
    compute_splits,
    export_expenses_csv,
    summarize_expenses,
)
from ..services.notifications import create_notification
from .households import require_household_member

router = APIRouter(prefix="/households/{household_id}", tags=["Expenses & Settlements"])


def _member_name_map(db: Session, user_ids: set[str]) -> dict[str, str]:
    names: dict[str, str] = {}
    for uid in user_ids:
        u = db.get(User, uid)
        if u and u.profile:
            names[uid] = u.profile.first_name
        else:
            names[uid] = "Member"
    return names


def _serialize_expense(exp: Expense, names: dict[str, str]) -> dict:
    return {
        "id": exp.id,
        "household_id": exp.household_id,
        "label": exp.label,
        "amount": str(exp.amount),
        "currency": exp.currency,
        "category": exp.category,
        "split_type": exp.split_type,
        "paid_by": exp.paid_by,
        "paid_by_name": names.get(exp.paid_by, "Member"),
        "expense_date": exp.expense_date.isoformat() if exp.expense_date else None,
        "notes": exp.notes,
        "has_receipt": bool(exp.receipt_key),
        "bill_id": exp.bill_id,
        "is_reversed": exp.is_reversed,
        "splits": [
            {
                "id": sp.id,
                "user_id": sp.user_id,
                "user_name": names.get(sp.user_id, "Member"),
                "amount": str(sp.amount),
                "percentage": str(sp.percentage) if sp.percentage is not None else None,
                "shares": str(sp.shares) if sp.shares is not None else None,
            }
            for sp in exp.splits
        ],
        "created_at": exp.created_at,
        "updated_at": exp.updated_at,
    }


@router.get("/expenses")
def list_expenses(
    household_id: str,
    q: str | None = None,
    category: str | None = None,
    paid_by: str | None = None,
    include_reversed: bool = False,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    stmt = select(Expense).where(Expense.household_id == household_id)
    if not include_reversed:
        stmt = stmt.where(Expense.is_reversed.is_(False))
    if category:
        stmt = stmt.where(Expense.category == category)
    if paid_by:
        stmt = stmt.where(Expense.paid_by == paid_by)

    rows = db.scalars(stmt.order_by(desc(Expense.expense_date), desc(Expense.created_at))).all()
    if q:
        needle = q.strip().lower()
        rows = [
            e
            for e in rows
            if needle in e.label.lower()
            or needle in (e.notes or "").lower()
            or needle in (e.category or "").lower()
        ]

    total = len(rows)
    start = (page - 1) * page_size
    page_rows = rows[start : start + page_size]

    uids = {e.paid_by for e in page_rows} | {sp.user_id for e in page_rows for sp in e.splits}
    names = _member_name_map(db, uids)

    return {
        "items": [_serialize_expense(e, names) for e in page_rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.post("/expenses", status_code=201)
def create_expense(
    household_id: str,
    data: ExpenseIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id)
    if hh.is_archived:
        raise HTTPException(status_code=400, detail="Cannot add expenses to an archived household")

    active_members = db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.left_at.is_(None),
        )
    ).all()
    active_ids = {m.user_id for m in active_members}

    payer_id = data.paid_by or user.id
    if payer_id not in active_ids:
        raise HTTPException(status_code=400, detail="Payer must be an active household member")

    if data.participants:
        participants = [p.model_dump() for p in data.participants]
    else:
        participants = [{"user_id": uid} for uid in sorted(active_ids)]

    for p in participants:
        if p["user_id"] not in active_ids:
            raise HTTPException(
                status_code=400,
                detail="All split participants must be active household members",
            )

    computed = compute_splits(data.amount, data.split_type, participants)

    exp = Expense(
        household_id=hh.id,
        label=data.label.strip(),
        amount=data.amount,
        currency=hh.currency,
        category=data.category,
        split_type=data.split_type,
        paid_by=payer_id,
        expense_date=data.expense_date or date.today(),
        notes=data.notes,
    )
    db.add(exp)
    db.flush()

    for sp in computed:
        db.add(
            ExpenseSplit(
                expense_id=exp.id,
                user_id=sp["user_id"],
                amount=sp["amount"],
                percentage=sp["percentage"],
                shares=sp["shares"],
            )
        )

    actor_name = user.profile.first_name if user.profile else "A member"
    for sp in computed:
        if sp["user_id"] != user.id:
            create_notification(
                db,
                sp["user_id"],
                "expense_added",
                f"New expense: {exp.label}",
                f"{actor_name} added {hh.currency} {exp.amount} (your share: {hh.currency} {sp['amount']}).",
                link="/expenses",
            )

    db.commit()
    db.refresh(exp)
    names = _member_name_map(db, active_ids)
    return _serialize_expense(exp, names)


@router.put("/expenses/{expense_id}")
def update_expense(
    household_id: str,
    expense_id: str,
    data: ExpenseIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, member = require_household_member(db, household_id, user.id)
    if hh.is_archived:
        raise HTTPException(status_code=400, detail="Cannot edit expenses in an archived household")
    exp = db.get(Expense, expense_id)
    if not exp or exp.household_id != household_id:
        raise HTTPException(status_code=404, detail="Expense not found")
    if exp.is_reversed:
        raise HTTPException(status_code=400, detail="Cannot edit a reversed expense")
    if exp.paid_by != user.id and member.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Only the payer or household admin can edit this expense")

    active_members = db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.left_at.is_(None),
        )
    ).all()
    active_ids = {m.user_id for m in active_members}

    payer_id = data.paid_by or exp.paid_by
    if payer_id not in active_ids:
        raise HTTPException(status_code=400, detail="Payer must be an active household member")

    participants = (
        [p.model_dump() for p in data.participants]
        if data.participants
        else [{"user_id": uid} for uid in sorted(active_ids)]
    )
    for p in participants:
        if p["user_id"] not in active_ids:
            raise HTTPException(status_code=400, detail="All participants must be active household members")

    computed = compute_splits(data.amount, data.split_type, participants)

    exp.label = data.label.strip()
    exp.amount = data.amount
    exp.category = data.category
    exp.split_type = data.split_type
    exp.paid_by = payer_id
    exp.expense_date = data.expense_date or exp.expense_date
    exp.notes = data.notes

    # Replace splits atomically
    for old_split in list(exp.splits):
        db.delete(old_split)
    db.flush()

    for sp in computed:
        db.add(
            ExpenseSplit(
                expense_id=exp.id,
                user_id=sp["user_id"],
                amount=sp["amount"],
                percentage=sp["percentage"],
                shares=sp["shares"],
            )
        )

    for sp in computed:
        if sp["user_id"] != user.id:
            create_notification(
                db,
                sp["user_id"],
                "expense_updated",
                f"Expense updated: {exp.label}",
                f"{exp.label} was updated to {hh.currency} {exp.amount}.",
                link="/expenses",
            )

    db.commit()
    db.refresh(exp)
    names = _member_name_map(db, active_ids)
    return _serialize_expense(exp, names)


@router.delete("/expenses/{expense_id}")
def reverse_or_delete_expense(
    household_id: str,
    expense_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, member = require_household_member(db, household_id, user.id)
    if hh.is_archived:
        raise HTTPException(status_code=400, detail="Cannot modify expenses in an archived household")
    exp = db.get(Expense, expense_id)
    if not exp or exp.household_id != household_id:
        raise HTTPException(status_code=404, detail="Expense not found")
    if exp.paid_by != user.id and member.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Only the payer or household admin can remove this expense")

    exp.is_reversed = True
    db.commit()
    return {"id": exp.id, "is_reversed": True}


@router.post("/expenses/{expense_id}/receipt")
async def upload_expense_receipt(
    household_id: str,
    expense_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, member = require_household_member(db, household_id, user.id)
    if hh.is_archived:
        raise HTTPException(status_code=400, detail="Cannot modify expenses in an archived household")
    exp = db.get(Expense, expense_id)
    if not exp or exp.household_id != household_id:
        raise HTTPException(status_code=404, detail="Expense not found")
    if exp.paid_by != user.id and member.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Not permitted to attach receipt")

    key = await save_private_receipt(file)
    exp.receipt_key = key
    db.commit()
    return {"has_receipt": True}


@router.get("/expenses/{expense_id}/receipt")
def download_expense_receipt(
    household_id: str,
    expense_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Strictly scoped to active household members
    require_household_member(db, household_id, user.id)
    exp = db.get(Expense, expense_id)
    if not exp or exp.household_id != household_id or not exp.receipt_key:
        raise HTTPException(status_code=404, detail="Receipt not found")
    path, mime = read_private_file(exp.receipt_key)
    return FileResponse(path, media_type=mime)


@router.get("/balances")
def get_balances(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id)
    members = db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.left_at.is_(None),
        )
    ).all()
    expenses = db.scalars(select(Expense).where(Expense.household_id == household_id)).all()
    settlements = db.scalars(select(Settlement).where(Settlement.household_id == household_id)).all()

    balances = calculate_household_balances([m.user_id for m in members], expenses, settlements)
    summaries = summarize_expenses(expenses)

    all_ids = {m["user_id"] for m in balances["members"]}
    names = _member_name_map(db, all_ids)
    for m in balances["members"]:
        m["user_name"] = names.get(m["user_id"], "Member")
    for p in balances["member_to_member"]:
        p["from_name"] = names.get(p["from_user_id"], "Member")
        p["to_name"] = names.get(p["to_user_id"], "Member")
    for s in balances["suggested_settlements"]:
        s["from_name"] = names.get(s["from_user_id"], "Member")
        s["to_name"] = names.get(s["to_user_id"], "Member")

    return {
        "currency": hh.currency,
        **balances,
        "summary": summaries,
    }


@router.get("/settlements")
def list_settlements(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    rows = db.scalars(
        select(Settlement)
        .where(Settlement.household_id == household_id)
        .order_by(desc(Settlement.settled_at))
    ).all()
    uids = {r.payer_id for r in rows} | {r.payee_id for r in rows}
    names = _member_name_map(db, uids)
    return [
        {
            "id": s.id,
            "payer_id": s.payer_id,
            "payer_name": names.get(s.payer_id, "Member"),
            "payee_id": s.payee_id,
            "payee_name": names.get(s.payee_id, "Member"),
            "amount": str(s.amount),
            "currency": s.currency,
            "notes": s.notes,
            "settled_at": s.settled_at,
            "recorded_by": s.recorded_by,
            "is_manual_record": True,
        }
        for s in rows
    ]


@router.post("/settlements", status_code=201)
def record_settlement(
    household_id: str,
    data: SettlementIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id)
    if hh.is_archived:
        raise HTTPException(status_code=400, detail="Cannot record settlements in an archived household")
    if data.payer_id == data.payee_id:
        raise HTTPException(status_code=400, detail="Payer and payee must be different members")

    # Allow settling with current or former household members who hold a historical balance
    ever_member_ids = set(
        db.scalars(
            select(HouseholdMember.user_id).where(
                HouseholdMember.household_id == household_id,
            )
        ).all()
    )
    if data.payer_id not in ever_member_ids or data.payee_id not in ever_member_ids:
        raise HTTPException(status_code=400, detail="Both members must belong to the household")

    settlement = Settlement(
        household_id=hh.id,
        payer_id=data.payer_id,
        payee_id=data.payee_id,
        amount=data.amount,
        currency=hh.currency,
        notes=data.notes,
        settled_at=data.settled_at or utcnow(),
        recorded_by=user.id,
    )
    db.add(settlement)

    for target_uid in {data.payer_id, data.payee_id}:
        if target_uid != user.id:
            create_notification(
                db,
                target_uid,
                "settlement_recorded",
                "Manual settlement recorded",
                f"A manual settlement of {hh.currency} {data.amount} was recorded in {hh.name}.",
                link="/expenses",
            )
    db.commit()
    db.refresh(settlement)
    names = _member_name_map(db, {data.payer_id, data.payee_id})
    return {
        "id": settlement.id,
        "payer_id": settlement.payer_id,
        "payer_name": names.get(settlement.payer_id, "Member"),
        "payee_id": settlement.payee_id,
        "payee_name": names.get(settlement.payee_id, "Member"),
        "amount": str(settlement.amount),
        "currency": settlement.currency,
        "notes": settlement.notes,
        "settled_at": settlement.settled_at,
        "is_manual_record": True,
    }


@router.get("/expenses/export.csv")
def export_csv(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id)
    expenses = db.scalars(
        select(Expense)
        .where(Expense.household_id == household_id)
        .order_by(desc(Expense.expense_date))
    ).all()
    uids = {e.paid_by for e in expenses} | {sp.user_id for e in expenses for sp in e.splits}
    names = _member_name_map(db, uids)
    csv_text = export_expenses_csv(expenses, names)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="homiego-{hh.id[:8]}-expenses.csv"'},
    )
