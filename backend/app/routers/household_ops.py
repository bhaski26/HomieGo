from collections import defaultdict
from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..database import get_db, utcnow
from ..models import (
    Announcement,
    Bill,
    Chore,
    Expense,
    ExpenseSplit,
    HouseholdMember,
    RecurringTask,
    ShoppingList,
    ShoppingListItem,
    User,
)
from ..schemas import (
    AnnouncementCreateIn,
    AnnouncementUpdateIn,
    BillCreateIn,
    BillPayIn,
    ChoreCreateIn,
    ChoreUpdateIn,
    ShoppingItemCreateIn,
    ShoppingItemUpdateIn,
)
from ..services.chores import advance_due_date, generate_due_recurring_chores
from ..services.expenses import compute_splits
from ..services.notifications import create_notification
from .households import require_household_member

router = APIRouter(prefix="/households/{household_id}", tags=["Chores, Bills & Shared Lists"])


def _user_name(db: Session, user_id: str | None) -> str | None:
    if not user_id:
        return None
    u = db.get(User, user_id)
    return u.profile.first_name if u and u.profile else "Member"


# ==================================================
# CHORES & RECURRING TASKS
# ==================================================


@router.get("/chores")
def list_chores(
    household_id: str,
    status: str | None = None,
    assigned_to: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    # Idempotently materialize any due recurring chores
    if generate_due_recurring_chores(db, household_id):
        db.commit()

    stmt = select(Chore).where(Chore.household_id == household_id)
    if assigned_to:
        stmt = stmt.where(Chore.assigned_to == assigned_to)
    rows = db.scalars(stmt.order_by(Chore.due_date.asc().nullslast(), desc(Chore.created_at))).all()

    today = date.today()
    items = []
    participation: dict[str, int] = defaultdict(int)
    for c in rows:
        is_overdue = bool(c.due_date and c.due_date < today and c.status != "completed")
        if status == "overdue" and not is_overdue:
            continue
        if status in ("pending", "in_progress", "completed") and c.status != status:
            continue
        if c.status == "completed" and c.completed_by:
            participation[c.completed_by] += 1
        items.append(
            {
                "id": c.id,
                "title": c.title,
                "description": c.description,
                "assigned_to": c.assigned_to,
                "assigned_to_name": _user_name(db, c.assigned_to),
                "due_date": c.due_date.isoformat() if c.due_date else None,
                "priority": c.priority,
                "status": c.status,
                "is_overdue": is_overdue,
                "recurrence": c.recurrence,
                "recurring_task_id": c.recurring_task_id,
                "completed_at": c.completed_at,
                "completed_by": c.completed_by,
                "created_at": c.created_at,
            }
        )

    recurring = db.scalars(
        select(RecurringTask).where(
            RecurringTask.household_id == household_id, RecurringTask.is_active.is_(True)
        )
    ).all()

    return {
        "items": items,
        "recurring_tasks": [
            {
                "id": rt.id,
                "title": rt.title,
                "recurrence": rt.recurrence,
                "next_due_date": rt.next_due_date.isoformat(),
                "assigned_to": rt.assigned_to,
                "assigned_to_name": _user_name(db, rt.assigned_to),
                "priority": rt.priority,
            }
            for rt in recurring
        ],
        "participation": [
            {"user_id": uid, "name": _user_name(db, uid), "completed_count": cnt}
            for uid, cnt in participation.items()
        ],
    }


@router.post("/chores", status_code=201)
def create_chore(
    household_id: str,
    data: ChoreCreateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id)
    if data.assigned_to:
        active = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id == data.assigned_to,
                HouseholdMember.left_at.is_(None),
            )
        )
        if not active:
            raise HTTPException(status_code=400, detail="Assignee must be an active household member")

    recurring_id = None
    due = data.due_date or date.today()
    occ_key = None
    if data.recurrence:
        rt = RecurringTask(
            household_id=hh.id,
            title=data.title.strip(),
            description=data.description,
            assigned_to=data.assigned_to,
            priority=data.priority,
            recurrence=data.recurrence,
            next_due_date=advance_due_date(due, data.recurrence),
            last_generated_date=due,
            created_by=user.id,
        )
        db.add(rt)
        db.flush()
        recurring_id = rt.id
        occ_key = due.isoformat()

    chore = Chore(
        household_id=hh.id,
        recurring_task_id=recurring_id,
        title=data.title.strip(),
        description=data.description,
        assigned_to=data.assigned_to,
        due_date=due if data.due_date or data.recurrence else None,
        priority=data.priority,
        status="pending",
        recurrence=data.recurrence,
        occurrence_key=occ_key,
        created_by=user.id,
    )
    db.add(chore)
    if data.assigned_to and data.assigned_to != user.id:
        create_notification(
            db,
            data.assigned_to,
            "chore_assigned",
            f"Chore assigned: {chore.title}",
            f"You were assigned '{chore.title}' in {hh.name}.",
            link="/household",
        )
    db.commit()
    db.refresh(chore)
    return {
        "id": chore.id,
        "title": chore.title,
        "description": chore.description,
        "assigned_to": chore.assigned_to,
        "assigned_to_name": _user_name(db, chore.assigned_to),
        "due_date": chore.due_date.isoformat() if chore.due_date else None,
        "priority": chore.priority,
        "status": chore.status,
        "recurrence": chore.recurrence,
    }


@router.patch("/chores/{chore_id}")
def update_chore(
    household_id: str,
    chore_id: str,
    data: ChoreUpdateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id)
    chore = db.get(Chore, chore_id)
    if not chore or chore.household_id != household_id:
        raise HTTPException(status_code=404, detail="Chore not found")
    if data.assigned_to:
        active = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id == data.assigned_to,
                HouseholdMember.left_at.is_(None),
            )
        )
        if not active:
            raise HTTPException(status_code=400, detail="Assignee must be an active household member")

    prev_assignee = chore.assigned_to
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(chore, key, value)

    if data.status == "completed":
        chore.completed_at = utcnow()
        chore.completed_by = user.id
    elif data.status in ("pending", "in_progress"):
        chore.completed_at = None
        chore.completed_by = None

    if data.assigned_to and data.assigned_to != prev_assignee and data.assigned_to != user.id:
        create_notification(
            db,
            data.assigned_to,
            "chore_assigned",
            f"Chore reassigned: {chore.title}",
            f"'{chore.title}' in {hh.name} was assigned to you.",
            link="/household",
        )
    db.commit()
    db.refresh(chore)
    return {
        "id": chore.id,
        "title": chore.title,
        "assigned_to": chore.assigned_to,
        "assigned_to_name": _user_name(db, chore.assigned_to),
        "due_date": chore.due_date.isoformat() if chore.due_date else None,
        "priority": chore.priority,
        "status": chore.status,
        "completed_at": chore.completed_at,
    }


@router.delete("/chores/{chore_id}")
def delete_chore(
    household_id: str,
    chore_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    chore = db.get(Chore, chore_id)
    if not chore or chore.household_id != household_id:
        raise HTTPException(status_code=404, detail="Chore not found")
    db.delete(chore)
    db.commit()
    return {"message": "Chore deleted"}


# ==================================================
# SHARED BILLS & REMINDERS
# ==================================================


@router.get("/bills")
def list_bills(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    rows = db.scalars(
        select(Bill).where(Bill.household_id == household_id).order_by(Bill.due_date.asc())
    ).all()
    today = date.today()
    items = []
    for b in rows:
        effective_status = b.status
        if b.status == "upcoming" and b.due_date < today:
            effective_status = "overdue"
        items.append(
            {
                "id": b.id,
                "title": b.title,
                "category": b.category,
                "amount": str(b.amount),
                "currency": b.currency,
                "due_date": b.due_date.isoformat(),
                "recurrence": b.recurrence,
                "responsible_user_id": b.responsible_user_id,
                "responsible_name": _user_name(db, b.responsible_user_id),
                "status": effective_status,
                "paid_at": b.paid_at,
                "linked_expense_id": b.linked_expense_id,
                "notes": b.notes,
            }
        )
    return items


@router.post("/bills", status_code=201)
def create_bill(
    household_id: str,
    data: BillCreateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id)
    if data.responsible_user_id:
        active = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id == data.responsible_user_id,
                HouseholdMember.left_at.is_(None),
            )
        )
        if not active:
            raise HTTPException(status_code=400, detail="Responsible member must be an active household member")
    bill = Bill(
        household_id=hh.id,
        title=data.title.strip(),
        category=data.category,
        amount=data.amount,
        currency=hh.currency,
        due_date=data.due_date,
        recurrence=data.recurrence,
        responsible_user_id=data.responsible_user_id or user.id,
        notes=data.notes,
        created_by=user.id,
    )
    db.add(bill)
    if bill.responsible_user_id and bill.responsible_user_id != user.id:
        create_notification(
            db,
            bill.responsible_user_id,
            "bill_due",
            f"Upcoming bill: {bill.title}",
            f"{bill.title} ({hh.currency} {bill.amount}) is due on {bill.due_date.isoformat()}.",
            link="/household",
        )
    db.commit()
    db.refresh(bill)
    return {
        "id": bill.id,
        "title": bill.title,
        "amount": str(bill.amount),
        "due_date": bill.due_date.isoformat(),
        "status": bill.status,
    }


@router.post("/bills/{bill_id}/pay")
def mark_bill_paid(
    household_id: str,
    bill_id: str,
    data: BillPayIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mark a bill paid, optionally recording a single linked household expense without duplication."""
    hh, _ = require_household_member(db, household_id, user.id)
    bill = db.get(Bill, bill_id)
    if not bill or bill.household_id != household_id:
        raise HTTPException(status_code=404, detail="Bill not found")
    if bill.status == "paid":
        raise HTTPException(status_code=409, detail="Bill is already marked as paid")

    bill.status = "paid"
    bill.paid_at = utcnow()

    expense_id = bill.linked_expense_id
    if data.record_as_expense and not expense_id:
        # Guard against duplicate linked expense
        existing_exp = db.scalar(select(Expense).where(Expense.bill_id == bill.id))
        if existing_exp:
            expense_id = existing_exp.id
        else:
            active_members = db.scalars(
                select(HouseholdMember).where(
                    HouseholdMember.household_id == household_id,
                    HouseholdMember.left_at.is_(None),
                )
            ).all()
            participants = [{"user_id": m.user_id} for m in active_members]
            computed = compute_splits(bill.amount, "equal", participants)
            exp = Expense(
                household_id=hh.id,
                label=f"Bill: {bill.title}",
                amount=bill.amount,
                currency=bill.currency,
                category=bill.category,
                split_type="equal",
                paid_by=data.paid_by or user.id,
                expense_date=date.today(),
                notes=f"Auto-recorded from bill due {bill.due_date.isoformat()}",
                bill_id=bill.id,
            )
            db.add(exp)
            db.flush()
            for sp in computed:
                db.add(ExpenseSplit(expense_id=exp.id, user_id=sp["user_id"], amount=sp["amount"]))
            expense_id = exp.id
        bill.linked_expense_id = expense_id

    next_bill_id = None
    if data.create_next_cycle and bill.recurrence in ("monthly", "quarterly", "yearly"):
        step = "monthly" if bill.recurrence == "monthly" else None
        if step:
            next_due = advance_due_date(bill.due_date, "monthly")
        elif bill.recurrence == "quarterly":
            next_due = advance_due_date(advance_due_date(advance_due_date(bill.due_date, "monthly"), "monthly"), "monthly")
        else:
            next_due = date(bill.due_date.year + 1, bill.due_date.month, min(bill.due_date.day, 28))
        next_bill = Bill(
            household_id=hh.id,
            title=bill.title,
            category=bill.category,
            amount=bill.amount,
            currency=bill.currency,
            due_date=next_due,
            recurrence=bill.recurrence,
            responsible_user_id=bill.responsible_user_id,
            notes=bill.notes,
            created_by=user.id,
        )
        db.add(next_bill)
        db.flush()
        next_bill_id = next_bill.id

    db.commit()
    return {
        "id": bill.id,
        "status": bill.status,
        "linked_expense_id": expense_id,
        "next_bill_id": next_bill_id,
    }


@router.delete("/bills/{bill_id}")
def delete_bill(
    household_id: str,
    bill_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    bill = db.get(Bill, bill_id)
    if not bill or bill.household_id != household_id:
        raise HTTPException(status_code=404, detail="Bill not found")
    db.delete(bill)
    db.commit()
    return {"message": "Bill deleted"}


# ==================================================
# SHARED SHOPPING LISTS
# ==================================================


def _get_or_create_shopping_list(db: Session, household_id: str, user_id: str) -> ShoppingList:
    sl = db.scalar(select(ShoppingList).where(ShoppingList.household_id == household_id))
    if not sl:
        sl = ShoppingList(household_id=household_id, name="Shared Shopping List", created_by=user_id)
        db.add(sl)
        db.flush()
    return sl


@router.get("/shopping-list")
def get_shopping_list(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    sl = _get_or_create_shopping_list(db, household_id, user.id)
    db.commit()
    items = db.scalars(
        select(ShoppingListItem)
        .where(ShoppingListItem.shopping_list_id == sl.id)
        .order_by(ShoppingListItem.is_purchased.asc(), desc(ShoppingListItem.created_at))
    ).all()
    return {
        "id": sl.id,
        "name": sl.name,
        "items": [
            {
                "id": it.id,
                "name": it.name,
                "quantity": it.quantity,
                "assigned_to": it.assigned_to,
                "assigned_to_name": _user_name(db, it.assigned_to),
                "is_purchased": it.is_purchased,
                "purchased_by": it.purchased_by,
                "purchased_at": it.purchased_at,
                "created_at": it.created_at,
            }
            for it in items
        ],
    }


@router.post("/shopping-list/items", status_code=201)
def add_shopping_item(
    household_id: str,
    data: ShoppingItemCreateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    sl = _get_or_create_shopping_list(db, household_id, user.id)
    item = ShoppingListItem(
        shopping_list_id=sl.id,
        name=data.name.strip(),
        quantity=data.quantity,
        assigned_to=data.assigned_to,
        created_by=user.id,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {
        "id": item.id,
        "name": item.name,
        "quantity": item.quantity,
        "assigned_to": item.assigned_to,
        "is_purchased": item.is_purchased,
    }


@router.patch("/shopping-list/items/{item_id}")
def update_shopping_item(
    household_id: str,
    item_id: str,
    data: ShoppingItemUpdateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    item = db.get(ShoppingListItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    sl = db.get(ShoppingList, item.shopping_list_id)
    if not sl or sl.household_id != household_id:
        raise HTTPException(status_code=404, detail="Item not found")

    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    if data.is_purchased is True:
        item.purchased_by = user.id
        item.purchased_at = utcnow()
    elif data.is_purchased is False:
        item.purchased_by = None
        item.purchased_at = None

    db.commit()
    db.refresh(item)
    return {
        "id": item.id,
        "name": item.name,
        "quantity": item.quantity,
        "assigned_to": item.assigned_to,
        "is_purchased": item.is_purchased,
    }


@router.delete("/shopping-list/items/{item_id}")
def delete_shopping_item(
    household_id: str,
    item_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    item = db.get(ShoppingListItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    sl = db.get(ShoppingList, item.shopping_list_id)
    if not sl or sl.household_id != household_id:
        raise HTTPException(status_code=404, detail="Item not found")
    db.delete(item)
    db.commit()
    return {"message": "Item removed"}


# ==================================================
# ANNOUNCEMENTS & SHARED HOUSEHOLD NOTES
# ==================================================


@router.get("/announcements")
def list_announcements(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    rows = db.scalars(
        select(Announcement)
        .where(Announcement.household_id == household_id)
        .order_by(Announcement.is_pinned.desc(), desc(Announcement.created_at))
    ).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "body": a.body,
            "is_pinned": a.is_pinned,
            "is_note": a.is_note,
            "author_id": a.author_id,
            "author_name": _user_name(db, a.author_id),
            "created_at": a.created_at,
        }
        for a in rows
    ]


@router.post("/announcements", status_code=201)
def create_announcement(
    household_id: str,
    data: AnnouncementCreateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id)
    ann = Announcement(
        household_id=household_id,
        author_id=user.id,
        title=data.title.strip(),
        body=data.body.strip(),
        is_pinned=data.is_pinned,
        is_note=data.is_note,
    )
    db.add(ann)
    db.commit()
    db.refresh(ann)
    return {
        "id": ann.id,
        "title": ann.title,
        "body": ann.body,
        "is_pinned": ann.is_pinned,
        "is_note": ann.is_note,
        "author_id": ann.author_id,
        "author_name": _user_name(db, ann.author_id),
        "created_at": ann.created_at,
    }


@router.patch("/announcements/{announcement_id}")
def update_announcement(
    household_id: str,
    announcement_id: str,
    data: AnnouncementUpdateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _, member = require_household_member(db, household_id, user.id)
    ann = db.get(Announcement, announcement_id)
    if not ann or ann.household_id != household_id:
        raise HTTPException(status_code=404, detail="Announcement not found")
    if ann.author_id != user.id and member.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Not permitted to edit this notice")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(ann, key, value)
    db.commit()
    db.refresh(ann)
    return {"id": ann.id, "title": ann.title, "body": ann.body, "is_pinned": ann.is_pinned}


@router.delete("/announcements/{announcement_id}")
def delete_announcement(
    household_id: str,
    announcement_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _, member = require_household_member(db, household_id, user.id)
    ann = db.get(Announcement, announcement_id)
    if not ann or ann.household_id != household_id:
        raise HTTPException(status_code=404, detail="Announcement not found")
    if ann.author_id != user.id and member.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Not permitted to delete this notice")
    db.delete(ann)
    db.commit()
    return {"message": "Announcement removed"}
