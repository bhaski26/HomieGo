# HomieGo — Demo Walkthrough & Seeding Guide

## Seeding Fictional Bengaluru Demonstration Data

The seed script is deterministic and idempotent (safe to run repeatedly):

```bash
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m app.seed
```

This creates:
- **24 fictional roommate profiles** across 10 Bengaluru neighbourhoods (Koramangala, HSR Layout, Indiranagar, Whitefield, Bellandur, Marathahalli, Electronic City, BTM Layout, JP Nagar, Jayanagar) with diverse budgets, routines, priorities, and dealbreakers.
- **18 fictional property listings** spanning shared apartments, private rooms, shared rooms, flatmate vacancies, PGs, and studios.
- **Sample connections, live conversation, and household** (`Koramangala 4th Block Loft`) with 3 members, 5 shared expenses, a recorded manual settlement, recurring & one-off chores, monthly bills, shopping list items, announcements, and notifications.

> **Demo account credentials (local / staging only):**
> Email: `aanya@demo.homiego.example.com` (or `arjun@demo.homiego.example.com`, `meera@demo.homiego.example.com`)  
> Password: `DemoPass123!` (configurable via `DEMO_USER_PASSWORD`)  
> No publicly known administrator credentials are ever seeded.

## 15-Step Product Demonstration Walkthrough

1. **Landing page (`/`)**: Show the Indigo/Teal SaaS design, illustrative preview card, 6 core modules, and FAQ.
2. **Signup (`/signup`)**: Register a new account with live password strength checks and Terms/Privacy acceptance.
3. **Onboarding (`/onboarding`)**: Walk through all 5 steps including flexible vs. dealbreaker priorities.
4. **Personalized dashboard (`/dashboard`)**: Highlight real completeness progress, top matches, pending requests, household summary, and net balance.
5. **Roommate discovery (`/discover`)**: Filter by Koramangala, budget, vegetarian food, and sort by compatibility.
6. **Compatibility breakdown (`/profiles/:id`)**: Inspect all 8 weighted categories, confidence badge, shared highlights, and dealbreaker alerts.
7. **Connection requests (`/connections`)**: Send an intro request and accept incoming requests across tabs.
8. **Real-time messaging (`/messages`)**: Exchange messages over live WebSockets with read receipts and typing status.
9. **Property marketplace (`/properties`)**: Filter Bengaluru listings, open property details, save a listing, and send an owner inquiry.
10. **Household management (`/household`)**: View `Koramangala 4th Block Loft`, generate a revocable invite code, and inspect members/timeline.
11. **Expense splitting (`/expenses`)**: Add a shared expense using equal, exact, percentage, or share-based splits and inspect the category chart.
12. **Manual settlements (`/expenses`)**: Use a suggested simplified settlement to settle balances and export CSV.
13. **Chores, bills & lists (`/household`)**: Toggle chores, mark a monthly bill paid (auto-logging a single linked expense), and check off shopping items.
14. **Account settings (`/settings`)**: Toggle Dark mode, adjust privacy visibility, inspect active sessions, and export personal JSON data.
15. **Responsive mobile view**: Switch to `390px` mobile width to verify bottom navigation bar, stacked layouts, and zero horizontal scrolling.
