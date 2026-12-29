import re
from datetime import date, timedelta
from app.core.email import DEV_EMAIL_OUTBOX
from app.database import SessionLocal
from app.models import User


def _register(client, email, first_name="Alice", password="StrongPassword123!"):
    res = client.post(
        "/auth/register",
        json={
            "email": email,
            "password": password,
            "first_name": first_name,
            "accepted_terms": True,
            "accepted_privacy": True,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["access_token"], data["user"]["id"], data["csrf_token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_auth_full_lifecycle_refresh_verify_reset_logout(client):
    # Weak password rejected
    bad = client.post(
        "/auth/register",
        json={"email": "weak@example.com", "password": "weakpassword", "first_name": "Weak"},
    )
    assert bad.status_code == 422

    token, uid, csrf = _register(client, "alice@example.com", "Alice")

    # Duplicate email rejected
    dup = client.post(
        "/auth/register",
        json={"email": "ALICE@example.com", "password": "StrongPassword123!", "first_name": "Alice"},
    )
    assert dup.status_code == 409

    # Email verification token captured in dev outbox
    assert len(DEV_EMAIL_OUTBOX) == 1
    match = re.search(r"token=([A-Za-z0-9_\-]+)", DEV_EMAIL_OUTBOX[0].body_text)
    assert match
    verify_res = client.post("/auth/verify-email", json={"token": match.group(1)})
    assert verify_res.status_code == 200
    assert client.get("/auth/me", headers=_auth(token)).json()["email_verified"] is True

    # Refresh token rotation requires CSRF header
    no_csrf = client.post("/auth/refresh")
    assert no_csrf.status_code == 403

    refreshed = client.post("/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert refreshed.status_code == 200
    new_token = refreshed.json()["access_token"]
    assert new_token
    assert refreshed.json()["csrf_token"]

    # Password reset flow
    forgot = client.post("/auth/forgot-password", json={"email": "alice@example.com"})
    assert forgot.status_code == 200
    reset_mail = DEV_EMAIL_OUTBOX[-1]
    rmatch = re.search(r"token=([A-Za-z0-9_\-]+)", reset_mail.body_text)
    assert rmatch
    reset_res = client.post(
        "/auth/reset-password",
        json={"token": rmatch.group(1), "new_password": "NewStrongPassword456!"},
    )
    assert reset_res.status_code == 200

    # Old password fails, new password succeeds
    old_login = client.post("/auth/login", json={"email": "alice@example.com", "password": "StrongPassword123!"})
    assert old_login.status_code == 401
    new_login = client.post("/auth/login", json={"email": "alice@example.com", "password": "NewStrongPassword456!"})
    assert new_login.status_code == 200
    fresh_csrf = new_login.json()["csrf_token"]

    # Logout clears session
    out = client.post("/auth/logout", headers={"X-CSRF-Token": fresh_csrf})
    assert out.status_code == 200
    after_out = client.post("/auth/refresh", headers={"X-CSRF-Token": fresh_csrf})
    assert after_out.status_code in (401, 403)


def test_profiles_privacy_discovery_and_blocking(client):
    tok_a, id_a, _ = _register(client, "a@example.com", "Aanya")
    tok_b, id_b, _ = _register(client, "b@example.com", "Bharat")

    # Unauthenticated profile access fails
    assert client.get("/profiles/me").status_code == 401

    # Update profiles
    res = client.put(
        "/profiles/me",
        headers=_auth(tok_a),
        json={
            "first_name": "Aanya",
            "age": 26,
            "occupation": "Designer",
            "city": "Bengaluru",
            "neighbourhood": "Koramangala",
            "budget": 28000,
            "bio": "Friendly designer looking for a calm home.",
            "preferences": {"food": "vegetarian", "cleanliness": "tidy", "sleeping": "early", "lifestyle": "balanced"},
            "onboarding_completed": True,
        },
    )
    assert res.status_code == 200

    client.patch(
        "/profiles/me",
        headers=_auth(tok_b),
        json={
            "age": 27,
            "occupation": "Engineer",
            "neighbourhood": "Koramangala",
            "budget": 25000,
            "preferences": {"food": "vegetarian", "cleanliness": "tidy", "sleeping": "early", "lifestyle": "balanced"},
        },
    )

    # Discovery returns B with high compatibility and no email leaked
    disc = client.get("/discover?neighbourhood=Koramangala", headers=_auth(tok_a))
    assert disc.status_code == 200
    items = disc.json()["items"]
    assert len(items) == 1
    assert items[0]["user_id"] == id_b
    assert "email" not in items[0]
    assert items[0]["compatibility"]["overall"] == 100

    # Privacy setting hides age
    client.put("/settings", headers=_auth(tok_b), json={"show_age": False})
    prof_b = client.get(f"/profiles/{id_b}", headers=_auth(tok_a)).json()
    assert prof_b["age"] is None

    # Save & unsave profile
    assert client.post(f"/saved/profiles/{id_b}", headers=_auth(tok_a)).status_code == 201
    assert len(client.get("/saved/profiles", headers=_auth(tok_a)).json()) == 1
    assert client.delete(f"/saved/profiles/{id_b}", headers=_auth(tok_a)).status_code == 200

    # Blocking excludes B from discovery and profile viewing
    assert client.post("/blocks", headers=_auth(tok_a), json={"blocked_id": id_b}).status_code == 201
    assert len(client.get("/discover", headers=_auth(tok_a)).json()["items"]) == 0
    assert client.get(f"/profiles/{id_b}", headers=_auth(tok_a)).status_code == 404


def test_connections_messaging_and_authorization(client):
    tok_a, id_a, _ = _register(client, "conn_a@example.com", "Aanya")
    tok_b, id_b, _ = _register(client, "conn_b@example.com", "Meera")
    tok_c, id_c, _ = _register(client, "conn_c@example.com", "Intruder")

    # Cannot self-connect
    assert client.post(f"/connections/{id_a}", headers=_auth(tok_a)).status_code == 400

    # Send request A -> B
    req = client.post(f"/connections/{id_b}", headers=_auth(tok_a), json={"message": "Hi Meera!"})
    assert req.status_code == 201
    conn_id = req.json()["id"]

    # Sender cannot accept their own request
    assert client.post(f"/connections/{conn_id}/accept", headers=_auth(tok_a)).status_code == 403

    # Cannot message before acceptance
    assert client.post(f"/conversations/with/{id_b}", headers=_auth(tok_a)).status_code == 403

    # B accepts -> creates conversation & notification
    acc = client.post(f"/connections/{conn_id}/accept", headers=_auth(tok_b))
    assert acc.status_code == 200
    conv_id = acc.json()["conversation_id"]

    # A sends message to B
    msg = client.post(f"/conversations/{conv_id}/messages", headers=_auth(tok_a), json={"body": "Hello Meera!"})
    assert msg.status_code == 201

    # C cannot read or send in A-B conversation
    assert client.get(f"/conversations/{conv_id}/messages", headers=_auth(tok_c)).status_code == 403
    assert client.post(f"/conversations/{conv_id}/messages", headers=_auth(tok_c), json={"body": "Hack"}).status_code == 403

    # B reads messages and checks notifications
    msgs = client.get(f"/conversations/{conv_id}/messages", headers=_auth(tok_b)).json()
    assert len(msgs) == 1 and msgs[0]["body"] == "Hello Meera!"
    notifs = client.get("/notifications", headers=_auth(tok_b)).json()
    assert notifs["unread_count"] >= 1


def test_properties_crud_ownership_save_inquire(client):
    tok_a, id_a, _ = _register(client, "host@example.com", "Host")
    tok_b, id_b, _ = _register(client, "seeker@example.com", "Seeker")

    prop = client.post(
        "/properties",
        headers=_auth(tok_a),
        json={
            "title": "Sunlit 2BHK Koramangala",
            "description": "Great ventilation, close to cafés and parks.",
            "property_type": "shared_apartment",
            "neighbourhood": "Koramangala",
            "rent": 24000,
            "deposit": 60000,
            "bedrooms": 2,
            "amenities": ["Wi-Fi", "Balcony"],
        },
    )
    assert prop.status_code == 201
    pid = prop.json()["id"]

    # B cannot edit or delete A's listing
    assert client.patch(f"/properties/{pid}", headers=_auth(tok_b), json={"rent": 1000}).status_code == 403
    assert client.delete(f"/properties/{pid}", headers=_auth(tok_b)).status_code == 403

    # B can browse, save, and inquire
    listing = client.get("/properties?neighbourhood=Koramangala&max_rent=25000", headers=_auth(tok_b)).json()
    assert listing["total"] == 1
    assert client.post(f"/properties/{pid}/save", headers=_auth(tok_b)).status_code == 201
    assert client.post(f"/properties/{pid}/inquire", headers=_auth(tok_b), json={"message": "Is this still open for next month?"}).status_code == 201

    # Host received inquiry notification
    notifs = client.get("/notifications", headers=_auth(tok_a)).json()
    assert any(n["type"] == "property_inquiry" for n in notifs["items"])


def test_household_expenses_settlements_chores_bills_and_isolation(client):
    tok_a, id_a, _ = _register(client, "hh_a@example.com", "Aanya")
    tok_b, id_b, _ = _register(client, "hh_b@example.com", "Arjun")
    tok_out, _, _ = _register(client, "hh_out@example.com", "Outsider")

    hh = client.post("/households", headers=_auth(tok_a), json={"name": "Indiranagar Home", "currency": "INR"})
    assert hh.status_code == 201
    hid = hh.json()["id"]

    # Create invite & B joins
    inv = client.post(f"/households/{hid}/invitations", headers=_auth(tok_a), json={"role": "member"})
    assert inv.status_code == 201
    code = inv.json()["invite_code"]
    assert client.post("/households/join", headers=_auth(tok_b), json={"invite_code": code}).status_code == 200

    # Outsider cannot access household resources
    assert client.get(f"/households/{hid}", headers=_auth(tok_out)).status_code == 403
    assert client.get(f"/households/{hid}/expenses", headers=_auth(tok_out)).status_code == 403

    # Add equal expense paid by A
    exp = client.post(
        f"/households/{hid}/expenses",
        headers=_auth(tok_a),
        json={"label": "Groceries", "amount": "1001.00", "category": "groceries", "split_type": "equal"},
    )
    assert exp.status_code == 201
    splits = exp.json()["splits"]
    assert len(splits) == 2

    # Balances show B owes A half
    bal = client.get(f"/households/{hid}/balances", headers=_auth(tok_a)).json()
    assert len(bal["suggested_settlements"]) == 1
    owed_amt = bal["suggested_settlements"][0]["amount"]

    # Record manual settlement
    sett = client.post(
        f"/households/{hid}/settlements",
        headers=_auth(tok_b),
        json={"payer_id": id_b, "payee_id": id_a, "amount": owed_amt, "notes": "Paid via UPI"},
    )
    assert sett.status_code == 201
    bal_after = client.get(f"/households/{hid}/balances", headers=_auth(tok_a)).json()
    assert bal_after["suggested_settlements"] == []

    # CSV export works
    csv_res = client.get(f"/households/{hid}/expenses/export.csv", headers=_auth(tok_a))
    assert csv_res.status_code == 200
    assert "Groceries" in csv_res.text

    # Chore creation & completion
    chore = client.post(
        f"/households/{hid}/chores",
        headers=_auth(tok_a),
        json={"title": "Clean kitchen", "assigned_to": id_b, "priority": "high", "recurrence": "weekly"},
    )
    assert chore.status_code == 201
    cid = chore.json()["id"]
    assert client.patch(f"/households/{hid}/chores/{cid}", headers=_auth(tok_b), json={"status": "completed"}).status_code == 200

    # Bill payment creates single linked expense without duplication
    bill = client.post(
        f"/households/{hid}/bills",
        headers=_auth(tok_a),
        json={"title": "Internet", "category": "internet", "amount": "1200.00", "due_date": str(date.today() + timedelta(days=3))},
    )
    assert bill.status_code == 201
    bid = bill.json()["id"]
    pay1 = client.post(f"/households/{hid}/bills/{bid}/pay", headers=_auth(tok_a), json={"record_as_expense": True})
    assert pay1.status_code == 200 and pay1.json()["linked_expense_id"]
    # Second pay attempt rejected (no duplicate expense)
    assert client.post(f"/households/{hid}/bills/{bid}/pay", headers=_auth(tok_a), json={"record_as_expense": True}).status_code == 409


def test_admin_rbac_reports_contact_and_account_deletion(client):
    tok_user, id_user, _ = _register(client, "normal@example.com", "Normal")
    tok_admin, id_admin, _ = _register(client, "admin@example.com", "Admin")

    # Normal user blocked from admin routes
    assert client.get("/admin/stats", headers=_auth(tok_user)).status_code == 403

    # Promote admin in DB (simulating CLI bootstrap)
    db = SessionLocal()
    u = db.get(User, id_admin)
    u.role = "admin"
    db.commit()
    db.close()

    # Re-login to get admin role token
    adm_login = client.post("/auth/login", json={"email": "admin@example.com", "password": "StrongPassword123!"})
    tok_admin = adm_login.json()["access_token"]

    # Report creation & admin review
    rep = client.post(
        "/reports",
        headers=_auth(tok_user),
        json={"target_type": "user", "target_id": id_admin, "category": "spam", "description": "Test report"},
    )
    assert rep.status_code == 201
    rid = rep.json()["id"]

    stats = client.get("/admin/stats", headers=_auth(tok_admin))
    assert stats.status_code == 200
    assert stats.json()["open_reports"] == 1

    review = client.patch(
        f"/admin/reports/{rid}",
        headers=_auth(tok_admin),
        json={"status": "resolved", "resolution_notes": "Reviewed and closed"},
    )
    assert review.status_code == 200

    # Public contact form stored in backend
    contact = client.post(
        "/contact",
        json={"name": "Visitor", "email": "visitor@example.com", "subject": "Question", "message": "How do households work on HomieGo?"},
    )
    assert contact.status_code == 201

    # Account deletion anonymizes user
    del_res = client.post(
        "/auth/delete-account",
        headers=_auth(tok_user),
        json={"password": "StrongPassword123!", "reason": "Leaving"},
    )
    assert del_res.status_code == 200
    assert client.get("/profiles/me", headers=_auth(tok_user)).status_code == 401
