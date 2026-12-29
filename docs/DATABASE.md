# HomieGo — Database Schema & Migrations

HomieGo uses SQLAlchemy 2.x with SQLite for zero-friction local development and PostgreSQL 16+ for production.

## Core Entity Relationships

```mermaid
erDiagram
    USERS ||--|| PROFILES : has
    USERS ||--|| USER_SETTINGS : configures
    USERS ||--o{ AUTH_SESSIONS : owns
    USERS ||--o{ PROPERTIES : lists
    PROPERTIES ||--o{ PROPERTY_IMAGES : contains
    USERS ||--o{ CONNECTIONS : requests
    CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : includes
    CONVERSATIONS ||--o{ MESSAGES : stores
    HOUSEHOLDS ||--o{ HOUSEHOLD_MEMBERS : has
    HOUSEHOLDS ||--o{ HOUSEHOLD_INVITATIONS : issues
    HOUSEHOLDS ||--o{ EXPENSES : tracks
    EXPENSES ||--o{ EXPENSE_SPLITS : divides
    HOUSEHOLDS ||--o{ SETTLEMENTS : records
    HOUSEHOLDS ||--o{ CHORES : schedules
    HOUSEHOLDS ||--o{ BILLS : reminds
    HOUSEHOLDS ||--o{ SHOPPING_LISTS : shares
    HOUSEHOLDS ||--o{ ANNOUNCEMENTS : posts
```

## Tables (33 Domain Tables + `alembic_version`)

- **Identity & Auth**: `users`, `profiles`, `user_settings`, `auth_sessions`, `email_verification_tokens`, `password_reset_tokens`.
- **Marketplace & Discovery**: `properties`, `property_images`, `property_inquiries`, `saved_properties`, `recently_viewed_properties`, `saved_profiles`.
- **Social & Messaging**: `connections`, `conversations`, `conversation_participants`, `messages`.
- **Households & Finances**: `households`, `household_members`, `household_invitations`, `expenses`, `expense_splits`, `settlements`.
- **Household Operations**: `recurring_tasks`, `chores`, `bills`, `shopping_lists`, `shopping_list_items`, `announcements`.
- **Notifications, Safety & Audit**: `notifications`, `blocked_users`, `reports`, `contact_messages`, `audit_logs`.

## Safe Migration Strategy

1. `0001_initial` is preserved unchanged so existing stamped databases remain compatible.
2. `0002_full_platform_schema` inspects existing schema metadata and applies explicit Alembic `op.create_table` and `op.batch_alter_table` DDL changes, ensuring zero data loss on existing SQLite databases and clean execution on fresh SQLite and PostgreSQL databases.
3. Production startup disables `Base.metadata.create_all` (`AUTO_CREATE_TABLES=false`) and executes `alembic upgrade head` before launching Uvicorn.

```bash
cd backend
alembic upgrade head
```
