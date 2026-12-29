from datetime import date, timedelta
from decimal import Decimal
import pytest
from starlette.websockets import WebSocketDisconnect

from app.core import config as app_config


def _register(client, email, first_name="User", password="StrongPassword123!"):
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
    return res.json()


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_cross_origin_csrf_bootstrap_and_origin_enforcement(client):
    reg = _register(client, "cors_user@example.com", "CorsUser")
    csrf = reg["csrf_token"]

    # Allowed origin can bootstrap CSRF token from cookie
    ok = client.get("/auth/csrf", headers={"Origin": "http://localhost:5173"})
    assert ok.status_code == 200
    assert ok.json()["csrf_token"] == csrf

    # Disallowed origin is rejected
    bad_origin = client.get("/auth/csrf", headers={"Origin": "https://evil.example.com"})
    assert bad_origin.status_code == 403

    # Refresh with disallowed Origin rejected even with valid CSRF token
    bad_refresh = client.post(
        "/auth/refresh",
        headers={"Origin": "https://evil.example.com", "X-CSRF-Token": csrf},
    )
    assert bad_refresh.status_code == 403


def test_refresh_token_reuse_detection_revokes_family(client):
    reg = _register(client, "reuse@example.com", "Reuse")
    old_csrf = reg["csrf_token"]
    old_refresh = client.cookies.get("homiego_refresh")
    assert old_refresh

    # Legitimate rotation
    r1 = client.post("/auth/refresh", headers={"X-CSRF-Token": old_csrf})
    assert r1.status_code == 200
    new_token = r1.json()["access_token"]

    # Replay the old refresh cookie -> triggers reuse detection & revokes entire family
    client.cookies.set("homiego_refresh", old_refresh)
    client.cookies.set("homiego_csrf", old_csrf)
    replay = client.post("/auth/refresh", headers={"X-CSRF-Token": old_csrf})
    assert replay.status_code == 401
    assert "compromised" in replay.json()["detail"].lower()

    # The rotated access token from the compromised family is also revoked immediately
    me = client.get("/auth/me", headers=_auth(new_token))
    assert me.status_code == 401


def test_websocket_first_frame_auth_and_rejection(client):
    # Invalid auth frame closes with 4401
    with client.websocket_connect("/ws/messages") as ws:
        ws.send_json({"type": "auth", "token": "invalid.jwt.token"})
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4401

    # Valid auth frame succeeds and supports ping/pong
    reg = _register(client, "ws_user@example.com", "WSUser")
    with client.websocket_connect("/ws/messages") as ws:
        ws.send_json({"type": "auth", "token": reg["access_token"]})
        ack = ws.receive_json()
        assert ack["type"] == "auth_ok"
        assert ack["user_id"] == reg["user"]["id"]
        ws.send_json({"type": "ping"})
        assert ws.receive_json() == {"type": "pong"}


def test_financial_all_splits_edit_reversal_archive_and_deletion_reconciliation(client):
    a = _register(client, "fin_a@example.com", "Alice")
    b = _register(client, "fin_b@example.com", "Bob")
    c = _register(client, "fin_c@example.com", "Carol")

    tok_a, id_a = a["access_token"], a["user"]["id"]
    tok_b, id_b = b["access_token"], b["user"]["id"]
    tok_c, id_c = c["access_token"], c["user"]["id"]

    hh = client.post("/households", headers=_auth(tok_a), json={"name": "Audit Flat", "currency": "INR"}).json()
    hid = hh["id"]

    for tok in (tok_b, tok_c):
        inv = client.post(f"/households/{hid}/invitations", headers=_auth(tok_a), json={"role": "member"}).json()
        assert client.post("/households/join", headers=_auth(tok), json={"invite_code": inv["invite_code"]}).status_code == 200

    # 1. Equal split (100.00 / 3 -> exact sum 100.00)
    e1 = client.post(
        f"/households/{hid}/expenses",
        headers=_auth(tok_a),
        json={"label": "Water", "amount": "100.00", "category": "water", "split_type": "equal"},
    )
    assert e1.status_code == 201
    assert sum(Decimal(s["amount"]) for s in e1.json()["splits"]) == Decimal("100.00")

    # 2. Exact split
    e2 = client.post(
        f"/households/{hid}/expenses",
        headers=_auth(tok_b),
        json={
            "label": "Rent",
            "amount": "30000.00",
            "category": "rent",
            "split_type": "exact",
            "participants": [
                {"user_id": id_a, "amount": "12000.00"},
                {"user_id": id_b, "amount": "10000.00"},
                {"user_id": id_c, "amount": "8000.00"},
            ],
        },
    )
    assert e2.status_code == 201
    assert sum(Decimal(s["amount"]) for s in e2.json()["splits"]) == Decimal("30000.00")

    # 3. Percentage split
    e3 = client.post(
        f"/households/{hid}/expenses",
        headers=_auth(tok_c),
        json={
            "label": "Internet",
            "amount": "1500.01",
            "category": "internet",
            "split_type": "percentage",
            "participants": [
                {"user_id": id_a, "percentage": "50.00"},
                {"user_id": id_b, "percentage": "30.00"},
                {"user_id": id_c, "percentage": "20.00"},
            ],
        },
    )
    assert e3.status_code == 201
    assert sum(Decimal(s["amount"]) for s in e3.json()["splits"]) == Decimal("1500.01")

    # 4. Shares split
    e4 = client.post(
        f"/households/{hid}/expenses",
        headers=_auth(tok_a),
        json={
            "label": "Groceries",
            "amount": "900.00",
            "category": "groceries",
            "split_type": "shares",
            "participants": [
                {"user_id": id_a, "shares": "2"},
                {"user_id": id_b, "shares": "1"},
            ],
        },
    )
    assert e4.status_code == 201
    assert sum(Decimal(s["amount"]) for s in e4.json()["splits"]) == Decimal("900.00")

    # Edit e4 & then reverse e4; reversed expense cannot be edited
    e4_id = e4.json()["id"]
    upd = client.put(
        f"/households/{hid}/expenses/{e4_id}",
        headers=_auth(tok_a),
        json={"label": "Groceries Updated", "amount": "600.00", "category": "groceries", "split_type": "equal"},
    )
    assert upd.status_code == 200
    assert client.delete(f"/households/{hid}/expenses/{e4_id}", headers=_auth(tok_a)).status_code == 200
    assert (
        client.put(
            f"/households/{hid}/expenses/{e4_id}",
            headers=_auth(tok_a),
            json={"label": "Should Fail", "amount": "100.00", "category": "other", "split_type": "equal"},
        ).status_code
        == 400
    )

    # Carol leaves AND deletes her account -> balances MUST still sum to exactly 0.00
    assert client.post(f"/households/{hid}/leave", headers=_auth(tok_c)).status_code == 200
    assert client.post("/auth/delete-account", headers=_auth(tok_c), json={"password": "StrongPassword123!"}).status_code == 200

    bal = client.get(f"/households/{hid}/balances", headers=_auth(tok_a)).json()
    net_sum = sum(Decimal(m["net_balance"]) for m in bal["members"])
    assert net_sum == Decimal("0.00")

    # Settlement with former member Carol still succeeds so residual balances can be reconciled
    carol_bal = next(m for m in bal["members"] if m["user_id"] == id_c)
    assert Decimal(carol_bal["amount_owed"]) > 0
    sett = client.post(
        f"/households/{hid}/settlements",
        headers=_auth(tok_a),
        json={"payer_id": id_c, "payee_id": id_b, "amount": carol_bal["amount_owed"], "notes": "Final exit settlement"},
    )
    assert sett.status_code == 201

    # Archiving household blocks further financial mutations
    assert client.post(f"/households/{hid}/archive", headers=_auth(tok_a)).status_code == 200
    assert (
        client.post(
            f"/households/{hid}/expenses",
            headers=_auth(tok_a),
            json={"label": "After Archive", "amount": "50.00", "category": "other", "split_type": "equal"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/households/{hid}/settlements",
            headers=_auth(tok_a),
            json={"payer_id": id_a, "payee_id": id_b, "amount": "10.00"},
        ).status_code
        == 400
    )


def test_idor_report_message_and_bill_non_member_blocked(client):
    a = _register(client, "idor_a@example.com", "A")
    b = _register(client, "idor_b@example.com", "B")
    c = _register(client, "idor_c@example.com", "Outsider")
    tok_a, tok_b, tok_c = a["access_token"], b["access_token"], c["access_token"]
    id_b, id_c = b["user"]["id"], c["user"]["id"]

    # Create accepted connection & message between A and B
    conn = client.post(f"/connections/{id_b}", headers=_auth(tok_a)).json()
    acc = client.post(f"/connections/{conn['id']}/accept", headers=_auth(tok_b)).json()
    msg = client.post(
        f"/conversations/{acc['conversation_id']}/messages",
        headers=_auth(tok_a),
        json={"body": "Private note"},
    ).json()

    # Outsider C cannot report a private message they cannot access
    rep = client.post(
        "/reports",
        headers=_auth(tok_c),
        json={"target_type": "message", "target_id": msg["id"], "category": "spam"},
    )
    assert rep.status_code == 403

    # Household bill cannot be assigned to non-member C
    hh = client.post("/households", headers=_auth(tok_a), json={"name": "Safe HH"}).json()
    bad_bill = client.post(
        f"/households/{hh['id']}/bills",
        headers=_auth(tok_a),
        json={
            "title": "Rent",
            "category": "rent",
            "amount": "10000",
            "due_date": str(date.today() + timedelta(days=5)),
            "responsible_user_id": id_c,
        },
    )
    assert bad_bill.status_code == 400


def test_production_config_guard_fails_safely(monkeypatch):
    monkeypatch.setattr(app_config, "ENVIRONMENT", "production")
    monkeypatch.setattr(app_config, "SECRET_KEY", "development-only-change-me")
    monkeypatch.setattr(app_config, "COOKIE_SAMESITE", "none")
    monkeypatch.setattr(app_config, "COOKIE_SECURE", False)
    with pytest.raises(RuntimeError) as exc:
        app_config.validate_production_settings()
    msg = str(exc.value)
    assert "SECRET_KEY" in msg
    assert "COOKIE_SECURE" in msg
