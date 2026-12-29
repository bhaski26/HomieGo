import calendar
from datetime import date, timedelta
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Chore, RecurringTask


def advance_due_date(current: date, recurrence: str) -> date:
    if recurrence == "daily":
        return current + timedelta(days=1)
    if recurrence == "weekly":
        return current + timedelta(days=7)
    if recurrence == "biweekly":
        return current + timedelta(days=14)
    if recurrence == "monthly":
        year = current.year + (1 if current.month == 12 else 0)
        month = 1 if current.month == 12 else current.month + 1
        last_day = calendar.monthrange(year, month)[1]
        return date(year, month, min(current.day, last_day))
    return current + timedelta(days=7)


def generate_due_recurring_chores(
    db: Session,
    household_id: str,
    up_to: date | None = None,
) -> list[Chore]:
    """
    Idempotently generate chore instances for all active recurring tasks up to `up_to`.
    Uses (recurring_task_id, occurrence_key) so repeated runs never create duplicates.
    """
    target_date = up_to or date.today()
    tasks = db.scalars(
        select(RecurringTask).where(
            RecurringTask.household_id == household_id,
            RecurringTask.is_active.is_(True),
            RecurringTask.next_due_date <= target_date,
        )
    ).all()

    created: list[Chore] = []
    for task in tasks:
        safety_counter = 0
        while task.next_due_date <= target_date and safety_counter < 12:
            safety_counter += 1
            occ_key = task.next_due_date.isoformat()
            exists = db.scalar(
                select(Chore).where(
                    Chore.recurring_task_id == task.id,
                    Chore.occurrence_key == occ_key,
                )
            )
            if not exists:
                chore = Chore(
                    household_id=household_id,
                    recurring_task_id=task.id,
                    title=task.title,
                    description=task.description,
                    assigned_to=task.assigned_to,
                    due_date=task.next_due_date,
                    priority=task.priority,
                    status="pending",
                    recurrence=task.recurrence,
                    occurrence_key=occ_key,
                    created_by=task.created_by,
                )
                db.add(chore)
                created.append(chore)
            task.last_generated_date = task.next_due_date
            task.next_due_date = advance_due_date(task.next_due_date, task.recurrence)

    if created:
        db.flush()
    return created
