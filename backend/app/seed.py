"""
Deterministic, idempotent demonstration data seeder for HomieGo.
Seeds fictional Bengaluru roommate profiles, properties, connections, messages,
a sample household, expenses, settlements, chores, bills, shopping items,
announcements, and notifications.

Never seeds publicly known administrator credentials.
"""
from datetime import date, timedelta
from decimal import Decimal
import os
from sqlalchemy import select

from .core.security import hash_password
from .database import SessionLocal, utcnow
from .models import (
    Announcement,
    Bill,
    Chore,
    Connection,
    Conversation,
    ConversationParticipant,
    Expense,
    ExpenseSplit,
    Household,
    HouseholdMember,
    Message,
    Notification,
    Profile,
    Property,
    RecurringTask,
    Settlement,
    ShoppingList,
    ShoppingListItem,
    User,
    UserSettings,
)
from .services.expenses import compute_splits

DEMO_PASSWORD = os.getenv("DEMO_USER_PASSWORD", "DemoPass123!")

DEMO_PROFILES = [
    ("Aanya", "Rao", 26, "Product Designer", "Koramangala", 18000, 28000, "vegetarian", "very_tidy", "early", "quiet", "hybrid", "split_equal", "high_respect", "non_smoker", "occasional", "no_pets"),
    ("Arjun", "Menon", 28, "Software Engineer", "HSR Layout", 20000, 30000, "non-vegetarian", "tidy", "flexible", "balanced", "hybrid", "split_equal", "balanced", "non_smoker", "social", "pet_friendly"),
    ("Meera", "Nair", 24, "Data Scientist", "Indiranagar", 16000, 25000, "vegetarian", "very_tidy", "early", "quiet", "remote", "split_equal", "high_respect", "non_smoker", "none", "no_pets"),
    ("Kabir", "Sharma", 29, "Growth Marketing Lead", "Bellandur", 22000, 34000, "eggetarian", "relaxed", "late", "social", "hybrid", "flexible", "relaxed", "outdoor_only", "social", "pet_friendly"),
    ("Nisha", "Kulkarni", 27, "UX Researcher", "Whitefield", 18000, 26000, "vegan", "tidy", "early", "balanced", "remote", "split_equal", "high_respect", "non_smoker", "occasional", "has_pet"),
    ("Dev", "Verma", 25, "Frontend Engineer", "BTM Layout", 14000, 22000, "non-vegetarian", "tidy", "flexible", "balanced", "office", "split_equal", "balanced", "non_smoker", "occasional", "no_pets"),
    ("Riya", "Deshmukh", 30, "Architect", "Koramangala", 24000, 36000, "vegetarian", "very_tidy", "late", "quiet", "hybrid", "split_equal", "high_respect", "non_smoker", "occasional", "pet_friendly"),
    ("Vikram", "Iyer", 26, "Business Analyst", "Marathahalli", 14000, 21000, "eggetarian", "relaxed", "early", "balanced", "office", "split_equal", "balanced", "non_smoker", "none", "no_pets"),
    ("Ishita", "Banerjee", 28, "Management Consultant", "HSR Layout", 22000, 33000, "vegetarian", "tidy", "flexible", "balanced", "hybrid", "split_equal", "high_respect", "non_smoker", "occasional", "no_pets"),
    ("Samar", "Kapoor", 31, "Startup Founder", "Indiranagar", 28000, 42000, "non-vegetarian", "tidy", "late", "social", "hybrid", "flexible", "balanced", "non_smoker", "social", "pet_friendly"),
    ("Tara", "Joshi", 25, "Technical Writer", "Jayanagar", 15000, 24000, "vegetarian", "tidy", "early", "quiet", "remote", "split_equal", "high_respect", "non_smoker", "none", "pet_friendly"),
    ("Neil", "D'Souza", 27, "Visual Designer", "Electronic City", 13000, 20000, "eggetarian", "relaxed", "late", "social", "remote", "flexible", "relaxed", "outdoor_only", "social", "has_pet"),
    ("Pooja", "Hegde", 24, "Educator", "JP Nagar", 12000, 19000, "vegetarian", "very_tidy", "early", "quiet", "office", "split_equal", "high_respect", "non_smoker", "none", "no_pets"),
    ("Aditya", "Bhat", 29, "Backend Engineer", "Whitefield", 19000, 29000, "non-vegetarian", "tidy", "flexible", "balanced", "hybrid", "split_equal", "balanced", "non_smoker", "occasional", "pet_friendly"),
    ("Zoya", "Khan", 26, "Brand Strategist", "Koramangala", 21000, 31000, "vegan", "tidy", "late", "balanced", "hybrid", "split_equal", "high_respect", "non_smoker", "occasional", "pet_friendly"),
    ("Rohan", "Patil", 27, "DevOps Engineer", "Bellandur", 18000, 27000, "non-vegetarian", "tidy", "late", "quiet", "remote", "split_equal", "high_respect", "non_smoker", "occasional", "no_pets"),
    ("Sneha", "Pillai", 25, "Clinical Psychologist", "Jayanagar", 16000, 25000, "vegetarian", "very_tidy", "early", "quiet", "office", "split_equal", "high_respect", "non_smoker", "none", "pet_friendly"),
    ("Karan", "Malhotra", 30, "Product Manager", "Indiranagar", 25000, 38000, "eggetarian", "tidy", "flexible", "social", "hybrid", "split_equal", "balanced", "non_smoker", "social", "no_pets"),
    ("Ananya", "Sen", 23, "Graduate Student", "BTM Layout", 12000, 18000, "vegetarian", "tidy", "early", "balanced", "office", "split_equal", "balanced", "non_smoker", "none", "no_pets"),
    ("Siddharth", "Gowda", 28, "Hardware Engineer", "Electronic City", 15000, 23000, "non-vegetarian", "tidy", "early", "quiet", "office", "split_equal", "high_respect", "non_smoker", "occasional", "no_pets"),
    ("Kavya", "Reddy", 26, "Financial Analyst", "HSR Layout", 19000, 28000, "vegetarian", "very_tidy", "early", "balanced", "hybrid", "split_equal", "high_respect", "non_smoker", "occasional", "no_pets"),
    ("Pranav", "Chatterjee", 27, "ML Engineer", "Marathahalli", 17000, 26000, "non-vegetarian", "relaxed", "late", "quiet", "remote", "split_equal", "high_respect", "non_smoker", "occasional", "pet_friendly"),
    ("Divya", "Subramanian", 29, "Operations Lead", "JP Nagar", 16000, 24000, "vegetarian", "tidy", "early", "balanced", "hybrid", "split_equal", "high_respect", "non_smoker", "none", "no_pets"),
    ("Manav", "Bansal", 25, "QA Automation Engineer", "Whitefield", 15000, 22000, "eggetarian", "tidy", "flexible", "balanced", "hybrid", "split_equal", "balanced", "non_smoker", "occasional", "no_pets"),
]

DEMO_PROPERTIES = [
    ("Sunlit 2BHK Corner Flat near 80ft Road", "shared_apartment", "Koramangala", "Near 4th Block Park, Koramangala", 26000, 75000, 2500, 2, 1, "single", "furnished", ["Wi-Fi", "Power Backup", "Washing Machine", "Balcony", "Modular Kitchen"]),
    ("Quiet Private Room in HSR Sector 2", "private_room", "HSR Layout", "Sector 2 Residential Lane, HSR Layout", 18500, 50000, 1500, 3, 1, "single", "semi_furnished", ["Wi-Fi", "Parking", "RO Water", "Geyser"]),
    ("Creative 3BHK Flatmate Vacancy off 100ft Road", "flatmate_vacancy", "Indiranagar", "HAL 2nd Stage, Indiranagar", 31000, 90000, 3000, 3, 1, "single", "furnished", ["Wi-Fi", "AC", "Power Backup", "Gym", "Balcony"]),
    ("WFH-Friendly 3BHK near ITPL Main Road", "shared_apartment", "Whitefield", "Brookefield / ITPL Corridor, Whitefield", 21000, 60000, 2000, 3, 2, "single", "furnished", ["Fiber Wi-Fi", "Work Desk", "Security", "Parking", "Lift"]),
    ("Lake-View 3BHK Apartment in Bellandur", "shared_apartment", "Bellandur", "Green Glen Layout, Bellandur", 28000, 80000, 3000, 3, 1, "single", "furnished", ["Wi-Fi", "Swimming Pool", "Gym", "Power Backup", "Security"]),
    ("Terrace Room in Calm BTM 2nd Stage Home", "private_room", "BTM Layout", "2nd Stage 16th Main, BTM Layout", 15500, 40000, 1000, 2, 1, "single", "semi_furnished", ["Wi-Fi", "Terrace Access", "Washing Machine", "RO Water"]),
    ("Metro-Accessible Shared Room in Marathahalli", "shared_room", "Marathahalli", "Spice Garden Area, Marathahalli", 11500, 25000, 1000, 2, 2, "twin", "furnished", ["Wi-Fi", "Housekeeping", "Power Backup", "Geyser"]),
    ("Modern Studio near Electronic City Phase 1", "studio", "Electronic City", "Neeladri Nagar, Electronic City Phase 1", 17000, 45000, 1200, 1, 1, "single", "furnished", ["Wi-Fi", "Lift", "Security", "Parking"]),
    ("Tree-Lined 2BHK in Jayanagar 4th Block", "shared_apartment", "Jayanagar", "4th Block East, Jayanagar", 22000, 60000, 1800, 2, 1, "single", "semi_furnished", ["Balcony", "Parking", "RO Water", "Metro Nearby"]),
    ("Peaceful Flatmate Room in JP Nagar 7th Phase", "flatmate_vacancy", "JP Nagar", "Brigade Millennium Road, JP Nagar", 16500, 45000, 1500, 3, 1, "single", "semi_furnished", ["Wi-Fi", "Power Backup", "Gym", "Lift"]),
    ("Bright Master Bedroom in Koramangala 6th Block", "private_room", "Koramangala", "6th Block Club Road, Koramangala", 29000, 85000, 2500, 3, 1, "single", "furnished", ["Attached Bath", "AC", "Wi-Fi", "Balcony", "Washing Machine"]),
    ("Co-living PG with Meals in HSR Sector 1", "pg", "HSR Layout", "Sector 1 Outer Ring Road, HSR Layout", 14500, 15000, 0, 1, 3, "twin", "furnished", ["Wi-Fi", "Housekeeping", "Laundry", "Power Backup", "Security"]),
    ("Garden-Facing 2BHK in Indiranagar Defence Colony", "shared_apartment", "Indiranagar", "Defence Colony Perimeter, Indiranagar", 34000, 100000, 3200, 2, 1, "single", "furnished", ["Wi-Fi", "AC", "Modular Kitchen", "Security", "Parking"]),
    ("Spacious Room in Whitefield Gated Community", "private_room", "Whitefield", "Varthur Main Road, Whitefield", 19500, 55000, 2200, 3, 1, "single", "furnished", ["Gym", "Swimming Pool", "Lift", "Power Backup", "Fiber Wi-Fi"]),
    ("Budget Flatmate Vacancy near Ecospace Bellandur", "flatmate_vacancy", "Bellandur", "Devarabeesanahalli, Bellandur", 19000, 50000, 2000, 3, 1, "single", "semi_furnished", ["Wi-Fi", "Parking", "RO Water", "Washing Machine"]),
    ("Clean Executive PG in Electronic City Phase 2", "pg", "Electronic City", "Shanthipura Main Road, Electronic City", 12500, 15000, 0, 1, 4, "single", "furnished", ["Wi-Fi", "Power Backup", "CCTV", "Laundry"]),
    ("Minimalist 2BHK Flat near JP Nagar Metro", "shared_apartment", "JP Nagar", "2nd Phase, JP Nagar", 21500, 60000, 1800, 2, 1, "single", "furnished", ["Metro Nearby", "Wi-Fi", "Balcony", "Modular Kitchen"]),
    ("Walk-to-Work Room in Marathahalli ORR", "private_room", "Marathahalli", "Kundalahalli Gate, Marathahalli", 16000, 40000, 1500, 3, 1, "single", "semi_furnished", ["Wi-Fi", "Power Backup", "Parking", "Geyser"]),
]


def run() -> None:
    db = SessionLocal()
    try:
        pw_hash = hash_password(DEMO_PASSWORD)
        now = utcnow()
        today = date.today()

        demo_users: dict[str, User] = {}
        for idx, row in enumerate(DEMO_PROFILES):
            (
                first,
                last,
                age,
                occupation,
                area,
                b_min,
                b_max,
                food,
                cleanliness,
                sleeping,
                social,
                work,
                financial,
                boundaries,
                smoking,
                drinking,
                pets,
            ) = row
            email = f"{first.lower()}@demo.homiego.example.com"
            user = db.scalar(select(User).where(User.email == email))
            if not user:
                user = User(
                    email=email,
                    password_hash=pw_hash,
                    role="user",
                    is_active=True,
                    email_verified=True,
                    email_verified_at=now,
                    last_active_at=now - timedelta(hours=idx * 2),
                    terms_accepted_at=now,
                    privacy_accepted_at=now,
                )
                db.add(user)
                db.flush()

                prefs = {
                    "lifestyle": "balanced" if idx % 3 else "active",
                    "cleanliness": cleanliness,
                    "sleeping": sleeping,
                    "financial": financial,
                    "food": food,
                    "social": social,
                    "work": work,
                    "boundaries": boundaries,
                    "smoking": smoking,
                    "drinking": drinking,
                    "pets": pets,
                    "guests": "occasional" if social != "quiet" else "rarely",
                    "noise_tolerance": "low" if social == "quiet" else "medium",
                    "food_priority": "dealbreaker" if food == "vegan" else "preferred",
                    "cleanliness_priority": "dealbreaker" if cleanliness == "very_tidy" else "preferred",
                    "sleeping_priority": "flexible" if sleeping == "flexible" else "preferred",
                    "smoking_priority": "dealbreaker" if smoking == "non_smoker" else "flexible",
                }
                db.add(
                    Profile(
                        user_id=user.id,
                        first_name=first,
                        last_name=last,
                        age=age,
                        occupation=occupation,
                        employment_status="Employed full-time" if "Student" not in occupation else "Student",
                        city="Bengaluru",
                        neighbourhood=area,
                        preferred_neighbourhoods=[area],
                        budget_min=Decimal(b_min),
                        budget=Decimal(b_max),
                        move_in_date=today + timedelta(days=15 + (idx % 45)),
                        accommodation_type="shared_apartment" if idx % 2 == 0 else "private_room",
                        looking_for="both" if idx % 3 != 0 else "roommate",
                        furnishing_preference="furnished" if idx % 2 == 0 else "semi_furnished",
                        length_of_stay="12+ months",
                        preferred_household_size=2 + (idx % 2),
                        bio=f"Fictional demo profile: {first} is a {occupation.lower()} looking for a respectful, well-communicated shared home around {area}, Bengaluru.",
                        preferences=prefs,
                        onboarding_step=5,
                        onboarding_completed=True,
                        is_demo=True,
                    )
                )
                db.add(UserSettings(user_id=user.id))
            demo_users[first.lower()] = user

        db.flush()

        # Seed 18 demo properties idempotently by title + is_demo
        owners = [demo_users["aanya"], demo_users["arjun"], demo_users["meera"], demo_users["kabir"], demo_users["riya"]]
        for idx, p in enumerate(DEMO_PROPERTIES):
            title, ptype, area, addr, rent, deposit, maint, beds, avail, occ, furn, amenities = p
            existing = db.scalar(select(Property).where(Property.title == title, Property.is_demo.is_(True)))
            if not existing:
                db.add(
                    Property(
                        owner_id=owners[idx % len(owners)].id,
                        title=title,
                        description=(
                            f"Illustrative demonstration listing in {area}, Bengaluru. "
                            f"Well-ventilated {ptype.replace('_', ' ')} with great natural light, "
                            f"dependable connectivity, and easy access to cafés, parks, and transit."
                        ),
                        property_type=ptype,
                        city="Bengaluru",
                        neighbourhood=area,
                        general_address=addr,
                        rent=Decimal(rent),
                        deposit=Decimal(deposit),
                        maintenance=Decimal(maint),
                        currency="INR",
                        bedrooms=beds,
                        available_rooms=avail,
                        occupancy=occ,
                        furnishing=furn,
                        availability_date=today + timedelta(days=7 + idx * 2),
                        amenities=amenities,
                        house_rules=["No smoking indoors", "Keep common areas clean", "Quiet hours after 11 PM"],
                        contact_preference="in_app",
                        status="published",
                        is_demo=True,
                    )
                )

        # Seed sample connections & conversation for Aanya, Arjun, Meera, Riya
        aanya = demo_users["aanya"]
        arjun = demo_users["arjun"]
        meera = demo_users["meera"]
        riya = demo_users["riya"]
        kabir = demo_users["kabir"]

        def ensure_conn(sender: User, recipient: User, status: str, intro: str):
            existing = db.scalar(
                select(Connection).where(Connection.sender_id == sender.id, Connection.recipient_id == recipient.id)
            )
            if not existing:
                db.add(
                    Connection(
                        sender_id=sender.id,
                        recipient_id=recipient.id,
                        status=status,
                        message=intro,
                        responded_at=now if status == "accepted" else None,
                    )
                )

        ensure_conn(aanya, meera, "accepted", "Hi Meera! Loved your quiet WFH routine and tidy habits.")
        ensure_conn(aanya, arjun, "accepted", "Hey Arjun, we share similar budgets around Koramangala/HSR!")
        ensure_conn(riya, aanya, "pending", "Hi Aanya! I am also looking in Koramangala — would love to chat.")
        ensure_conn(aanya, kabir, "pending", "Hey Kabir, checking if you are exploring 3BHKs near Bellandur.")

        # Ensure conversation between Aanya and Meera
        pair = sorted([aanya.id, meera.id])
        conv = None
        for c in db.scalars(select(Conversation)).all():
            if sorted(c.member_ids or []) == pair:
                conv = c
                break
        if not conv:
            conv = Conversation(member_ids=pair, last_message_at=now)
            db.add(conv)
            db.flush()
            db.add(ConversationParticipant(conversation_id=conv.id, user_id=aanya.id))
            db.add(ConversationParticipant(conversation_id=conv.id, user_id=meera.id))
            db.add(
                Message(
                    conversation_id=conv.id,
                    sender_id=meera.id,
                    body="Hi Aanya! Thanks for connecting. Are you planning to move in next month?",
                )
            )
            db.add(
                Message(
                    conversation_id=conv.id,
                    sender_id=aanya.id,
                    body="Yes! Targeting the 1st of next month around Koramangala 4th Block or Indiranagar.",
                )
            )

        # Ensure sample household for Aanya, Meera, and Arjun
        hh = db.scalar(select(Household).where(Household.name == "Koramangala 4th Block Loft"))
        if not hh:
            hh = Household(
                name="Koramangala 4th Block Loft",
                description="Shared 3BHK household — demonstration workspace for expenses, chores, bills, and shared lists.",
                owner_id=aanya.id,
                currency="INR",
                default_split_type="equal",
            )
            db.add(hh)
            db.flush()
            db.add(HouseholdMember(household_id=hh.id, user_id=aanya.id, role="owner"))
            db.add(HouseholdMember(household_id=hh.id, user_id=meera.id, role="admin"))
            db.add(HouseholdMember(household_id=hh.id, user_id=arjun.id, role="member"))

            member_ids = [aanya.id, meera.id, arjun.id]
            demo_exps = [
                ("Monthly Apartment Rent", Decimal("66000.00"), "rent", aanya.id, today - timedelta(days=12)),
                ("BESCOM Electricity Bill", Decimal("3450.00"), "electricity", meera.id, today - timedelta(days=8)),
                ("ACT Fibernet 300Mbps", Decimal("1416.00"), "internet", arjun.id, today - timedelta(days=6)),
                ("Weekly Groceries & Produce", Decimal("2850.00"), "groceries", aanya.id, today - timedelta(days=3)),
                ("Kitchen & Cleaning Supplies", Decimal("1290.00"), "household_supplies", meera.id, today - timedelta(days=1)),
            ]
            for label, amt, cat, payer, exp_dt in demo_exps:
                exp = Expense(
                    household_id=hh.id,
                    label=label,
                    amount=amt,
                    currency="INR",
                    category=cat,
                    split_type="equal",
                    paid_by=payer,
                    expense_date=exp_dt,
                )
                db.add(exp)
                db.flush()
                for sp in compute_splits(amt, "equal", [{"user_id": u} for u in member_ids]):
                    db.add(ExpenseSplit(expense_id=exp.id, user_id=sp["user_id"], amount=sp["amount"]))

            # Sample manual settlement
            db.add(
                Settlement(
                    household_id=hh.id,
                    payer_id=arjun.id,
                    payee_id=aanya.id,
                    amount=Decimal("10000.00"),
                    currency="INR",
                    notes="Partial rent transfer (UPI manual record)",
                    recorded_by=arjun.id,
                )
            )

            # Sample chores & recurring task
            rt = RecurringTask(
                household_id=hh.id,
                title="Kitchen deep clean",
                description="Wipe counters, stove, and sink.",
                assigned_to=meera.id,
                priority="medium",
                recurrence="weekly",
                next_due_date=today + timedelta(days=7),
                last_generated_date=today,
                created_by=aanya.id,
            )
            db.add(rt)
            db.flush()
            db.add(
                Chore(
                    household_id=hh.id,
                    recurring_task_id=rt.id,
                    title="Kitchen deep clean",
                    assigned_to=meera.id,
                    due_date=today + timedelta(days=2),
                    priority="medium",
                    status="pending",
                    recurrence="weekly",
                    occurrence_key=today.isoformat(),
                    created_by=aanya.id,
                )
            )
            db.add(
                Chore(
                    household_id=hh.id,
                    title="Restock drinking water cans",
                    assigned_to=arjun.id,
                    due_date=today + timedelta(days=1),
                    priority="high",
                    status="pending",
                    created_by=aanya.id,
                )
            )
            db.add(
                Chore(
                    household_id=hh.id,
                    title="Living room tidy-up",
                    assigned_to=aanya.id,
                    due_date=today - timedelta(days=1),
                    priority="low",
                    status="completed",
                    completed_at=now,
                    completed_by=aanya.id,
                    created_by=aanya.id,
                )
            )

            # Sample recurring bills
            db.add(
                Bill(
                    household_id=hh.id,
                    title="Apartment Rent",
                    category="rent",
                    amount=Decimal("66000.00"),
                    currency="INR",
                    due_date=today + timedelta(days=10),
                    recurrence="monthly",
                    responsible_user_id=aanya.id,
                    created_by=aanya.id,
                )
            )
            db.add(
                Bill(
                    household_id=hh.id,
                    title="Broadband Internet",
                    category="internet",
                    amount=Decimal("1416.00"),
                    currency="INR",
                    due_date=today + timedelta(days=5),
                    recurrence="monthly",
                    responsible_user_id=arjun.id,
                    created_by=aanya.id,
                )
            )

            # Shopping list & items
            sl = ShoppingList(household_id=hh.id, name="Shared Shopping List", created_by=aanya.id)
            db.add(sl)
            db.flush()
            db.add(ShoppingListItem(shopping_list_id=sl.id, name="Dishwashing liquid", quantity="1 bottle", assigned_to=arjun.id, created_by=aanya.id))
            db.add(ShoppingListItem(shopping_list_id=sl.id, name="Filter coffee powder", quantity="500g", assigned_to=meera.id, created_by=meera.id))
            db.add(ShoppingListItem(shopping_list_id=sl.id, name="Garbage bags (large)", quantity="2 rolls", is_purchased=True, purchased_by=aanya.id, purchased_at=now, created_by=aanya.id))

            # Announcements & shared note
            db.add(
                Announcement(
                    household_id=hh.id,
                    author_id=aanya.id,
                    title="Wi-Fi router credentials & landlord contact",
                    body="Router SSID: Loft4B_5G. Building caretaker is available 8 AM – 8 PM for maintenance.",
                    is_pinned=True,
                    is_note=True,
                )
            )
            db.add(
                Announcement(
                    household_id=hh.id,
                    author_id=meera.id,
                    title="Water tank cleaning this Saturday",
                    body="Society maintenance scheduled Saturday 10 AM – 1 PM. Please store water the night before.",
                    is_pinned=False,
                    is_note=False,
                )
            )

            # Welcome notification for Aanya
            db.add(
                Notification(
                    user_id=aanya.id,
                    type="connection_request",
                    title="New connection request from Riya",
                    body="Riya sent you a connection request for Koramangala.",
                    link="/connections",
                )
            )

        db.commit()
        print("HomieGo demo seed completed successfully (24 profiles, 18 properties, sample household).")
    finally:
        db.close()


if __name__ == "__main__":
    run()
