from datetime import date, datetime
from decimal import Decimal
from typing import Any
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ==================================================
# AUTH SCHEMAS
# ==================================================


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str | None = Field(default=None, max_length=80)
    accepted_terms: bool = True
    accepted_privacy: bool = True


class LoginIn(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = False


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = 1800
    csrf_token: str | None = None
    user: dict[str, Any] | None = None


class VerifyEmailIn(BaseModel):
    token: str = Field(min_length=10, max_length=256)


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=10, max_length=256)
    new_password: str = Field(min_length=10, max_length=128)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10, max_length=128)


class AccountActionConfirmIn(BaseModel):
    password: str
    reason: str | None = Field(default=None, max_length=500)


# ==================================================
# PROFILE & SETTINGS SCHEMAS
# ==================================================


class ProfileIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str | None = Field(default=None, max_length=80)
    age: int | None = Field(default=None, ge=18, le=100)
    date_of_birth: date | None = None
    occupation: str | None = Field(default=None, max_length=120)
    employment_status: str | None = Field(default=None, max_length=60)
    city: str = Field(default="Bengaluru", max_length=80)
    neighbourhood: str | None = Field(default=None, max_length=100)
    preferred_neighbourhoods: list[str] = Field(default_factory=list)
    budget_min: Decimal | None = Field(default=None, ge=0)
    budget: Decimal | None = Field(default=None, ge=0)
    move_in_date: date | None = None
    accommodation_type: str | None = Field(default=None, max_length=60)
    looking_for: str | None = Field(default="both", max_length=40)
    furnishing_preference: str | None = Field(default=None, max_length=40)
    length_of_stay: str | None = Field(default=None, max_length=40)
    preferred_household_size: int | None = Field(default=None, ge=1, le=20)
    bio: str | None = Field(default=None, max_length=1500)
    preferences: dict[str, Any] = Field(default_factory=dict)
    onboarding_step: int | None = Field(default=None, ge=0, le=5)
    onboarding_completed: bool | None = None


class ProfilePatchIn(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=80)
    last_name: str | None = Field(default=None, max_length=80)
    age: int | None = Field(default=None, ge=18, le=100)
    date_of_birth: date | None = None
    occupation: str | None = Field(default=None, max_length=120)
    employment_status: str | None = Field(default=None, max_length=60)
    city: str | None = Field(default=None, max_length=80)
    neighbourhood: str | None = Field(default=None, max_length=100)
    preferred_neighbourhoods: list[str] | None = None
    budget_min: Decimal | None = Field(default=None, ge=0)
    budget: Decimal | None = Field(default=None, ge=0)
    move_in_date: date | None = None
    accommodation_type: str | None = Field(default=None, max_length=60)
    looking_for: str | None = Field(default=None, max_length=40)
    furnishing_preference: str | None = Field(default=None, max_length=40)
    length_of_stay: str | None = Field(default=None, max_length=40)
    preferred_household_size: int | None = Field(default=None, ge=1, le=20)
    bio: str | None = Field(default=None, max_length=1500)
    preferences: dict[str, Any] | None = None
    onboarding_step: int | None = Field(default=None, ge=0, le=5)
    onboarding_completed: bool | None = None


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    first_name: str
    last_name: str | None = None
    avatar_url: str | None = None
    age: int | None = None
    date_of_birth: date | None = None
    occupation: str | None = None
    employment_status: str | None = None
    city: str = "Bengaluru"
    neighbourhood: str | None = None
    preferred_neighbourhoods: list[str] = Field(default_factory=list)
    budget_min: Decimal | None = None
    budget: Decimal | None = None
    move_in_date: date | None = None
    accommodation_type: str | None = None
    looking_for: str | None = None
    furnishing_preference: str | None = None
    length_of_stay: str | None = None
    preferred_household_size: int | None = None
    bio: str | None = None
    preferences: dict[str, Any] = Field(default_factory=dict)
    onboarding_step: int = 0
    onboarding_completed: bool = False
    is_demo: bool = False


class UserSettingsIn(BaseModel):
    profile_visibility: str | None = Field(default=None, pattern="^(public|connections|hidden)$")
    discovery_visible: bool | None = None
    show_online_status: bool | None = None
    show_last_active: bool | None = None
    show_age: bool | None = None
    show_contact_info: bool | None = None
    notify_connections: bool | None = None
    notify_messages: bool | None = None
    notify_households: bool | None = None
    notify_expenses: bool | None = None
    notify_chores: bool | None = None
    notify_bills: bool | None = None
    notify_email: bool | None = None
    theme: str | None = Field(default=None, pattern="^(system|light|dark)$")
    currency: str | None = Field(default=None, min_length=3, max_length=10)
    timezone: str | None = Field(default=None, min_length=2, max_length=60)
    date_format: str | None = Field(default=None, max_length=20)


class UserSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    profile_visibility: str
    discovery_visible: bool
    show_online_status: bool
    show_last_active: bool
    show_age: bool
    show_contact_info: bool
    notify_connections: bool
    notify_messages: bool
    notify_households: bool
    notify_expenses: bool
    notify_chores: bool
    notify_bills: bool
    notify_email: bool
    theme: str
    currency: str
    timezone: str
    date_format: str


# ==================================================
# PROPERTIES SCHEMAS
# ==================================================


class PropertyIn(BaseModel):
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=10, max_length=5000)
    property_type: str = Field(default="shared_apartment", max_length=40)
    city: str = Field(default="Bengaluru", max_length=80)
    neighbourhood: str = Field(min_length=2, max_length=100)
    general_address: str | None = Field(default=None, max_length=240)
    rent: Decimal = Field(gt=0)
    deposit: Decimal | None = Field(default=None, ge=0)
    maintenance: Decimal | None = Field(default=None, ge=0)
    currency: str = Field(default="INR", max_length=10)
    bedrooms: int = Field(default=1, ge=1, le=20)
    available_rooms: int = Field(default=1, ge=0, le=20)
    occupancy: str = Field(default="single", max_length=40)
    furnishing: str = Field(default="semi_furnished", max_length=40)
    availability_date: date | None = None
    amenities: list[str] = Field(default_factory=list)
    house_rules: list[str] = Field(default_factory=list)
    contact_preference: str = Field(default="in_app", max_length=40)
    status: str = Field(default="published", pattern="^(draft|published|unpublished|occupied|archived)$")


class PropertyPatchIn(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=180)
    description: str | None = Field(default=None, min_length=10, max_length=5000)
    property_type: str | None = Field(default=None, max_length=40)
    city: str | None = Field(default=None, max_length=80)
    neighbourhood: str | None = Field(default=None, min_length=2, max_length=100)
    general_address: str | None = Field(default=None, max_length=240)
    rent: Decimal | None = Field(default=None, gt=0)
    deposit: Decimal | None = Field(default=None, ge=0)
    maintenance: Decimal | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, max_length=10)
    bedrooms: int | None = Field(default=None, ge=1, le=20)
    available_rooms: int | None = Field(default=None, ge=0, le=20)
    occupancy: str | None = Field(default=None, max_length=40)
    furnishing: str | None = Field(default=None, max_length=40)
    availability_date: date | None = None
    amenities: list[str] | None = None
    house_rules: list[str] | None = None
    contact_preference: str | None = Field(default=None, max_length=40)
    status: str | None = Field(default=None, pattern="^(draft|published|unpublished|occupied|archived)$")


class PropertyInquiryIn(BaseModel):
    message: str = Field(min_length=5, max_length=2000)


# ==================================================
# CONNECTIONS & MESSAGING SCHEMAS
# ==================================================


class ConnectionRequestIn(BaseModel):
    message: str | None = Field(default=None, max_length=600)


class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=3000)


# ==================================================
# HOUSEHOLD, EXPENSES, CHORES, BILLS, LISTS SCHEMAS
# ==================================================


class HouseholdCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    currency: str = Field(default="INR", max_length=10)
    default_split_type: str = Field(default="equal", pattern="^(equal|exact|percentage|shares)$")


class HouseholdUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    currency: str | None = Field(default=None, max_length=10)
    default_split_type: str | None = Field(default=None, pattern="^(equal|exact|percentage|shares)$")


class HouseholdInviteIn(BaseModel):
    invited_email: EmailStr | None = None
    role: str = Field(default="member", pattern="^(member|admin)$")
    expires_in_hours: int = Field(default=72, ge=1, le=720)


class HouseholdJoinIn(BaseModel):
    invite_code: str = Field(min_length=4, max_length=128)


class TransferOwnershipIn(BaseModel):
    new_owner_id: str


class MemberRoleUpdateIn(BaseModel):
    role: str = Field(pattern="^(admin|member)$")


class ExpenseSplitItemIn(BaseModel):
    user_id: str
    amount: Decimal | None = Field(default=None, ge=0)
    percentage: Decimal | None = Field(default=None, ge=0, le=100)
    shares: Decimal | None = Field(default=None, gt=0)


class ExpenseIn(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    amount: Decimal = Field(gt=0)
    category: str = Field(default="other", max_length=40)
    split_type: str = Field(default="equal", pattern="^(equal|exact|percentage|shares)$")
    paid_by: str | None = None
    expense_date: date | None = None
    notes: str | None = Field(default=None, max_length=1000)
    participants: list[ExpenseSplitItemIn] | None = None


class SettlementIn(BaseModel):
    payer_id: str
    payee_id: str
    amount: Decimal = Field(gt=0)
    notes: str | None = Field(default=None, max_length=500)
    settled_at: datetime | None = None


class ChoreCreateIn(BaseModel):
    title: str = Field(min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=1000)
    assigned_to: str | None = None
    due_date: date | None = None
    priority: str = Field(default="medium", pattern="^(low|medium|high)$")
    recurrence: str | None = Field(default=None, pattern="^(daily|weekly|biweekly|monthly)$")


class ChoreUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=1000)
    assigned_to: str | None = None
    due_date: date | None = None
    priority: str | None = Field(default=None, pattern="^(low|medium|high)$")
    status: str | None = Field(default=None, pattern="^(pending|in_progress|completed)$")


class BillCreateIn(BaseModel):
    title: str = Field(min_length=2, max_length=140)
    category: str = Field(default="other", max_length=40)
    amount: Decimal = Field(gt=0)
    due_date: date
    recurrence: str = Field(default="monthly", pattern="^(once|monthly|quarterly|yearly)$")
    responsible_user_id: str | None = None
    notes: str | None = Field(default=None, max_length=1000)


class BillPayIn(BaseModel):
    record_as_expense: bool = True
    paid_by: str | None = None
    create_next_cycle: bool = True


class ShoppingItemCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    quantity: str | None = Field(default=None, max_length=60)
    assigned_to: str | None = None


class ShoppingItemUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    quantity: str | None = Field(default=None, max_length=60)
    assigned_to: str | None = None
    is_purchased: bool | None = None


class AnnouncementCreateIn(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    body: str = Field(min_length=2, max_length=3000)
    is_pinned: bool = False
    is_note: bool = False


class AnnouncementUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    body: str | None = Field(default=None, min_length=2, max_length=3000)
    is_pinned: bool | None = None


# ==================================================
# SAFETY, CONTACT & ADMIN SCHEMAS
# ==================================================


class BlockUserIn(BaseModel):
    blocked_id: str
    reason: str | None = Field(default=None, max_length=240)


class ReportCreateIn(BaseModel):
    target_type: str = Field(pattern="^(user|property|message)$")
    target_id: str
    category: str = Field(
        pattern="^(fake_profile|harassment|suspicious_behavior|misleading_listing|inappropriate_message|spam|other)$"
    )
    description: str | None = Field(default=None, max_length=2000)


class ReportReviewIn(BaseModel):
    status: str = Field(pattern="^(under_review|resolved|dismissed)$")
    resolution_notes: str | None = Field(default=None, max_length=2000)


class AdminSuspendIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    subject: str = Field(min_length=3, max_length=180)
    message: str = Field(min_length=10, max_length=4000)
