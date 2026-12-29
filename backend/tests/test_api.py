def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_readiness(client):
    response = client.get("/ready")
    assert response.status_code == 200
    assert response.json()["status"] == "ready"


def test_registration_and_login(client):
    email = "test@homiego.example.com"
    password = "LongPass123!"

    register_response = client.post(
        "/auth/register",
        json={
            "email": email,
            "password": password,
            "first_name": "Test",
            "accepted_terms": True,
            "accepted_privacy": True,
        },
    )
    assert register_response.status_code == 201
    assert "access_token" in register_response.json()

    login_response = client.post(
        "/auth/login",
        json={"email": email, "password": password},
    )
    assert login_response.status_code == 200
    assert "access_token" in login_response.json()
