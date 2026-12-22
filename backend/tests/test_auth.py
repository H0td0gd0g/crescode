import re
import sqlite3
import time

import pytest
from conftest import PASSWORD
from fastapi.testclient import TestClient


def state(client):
    return client.get("/api/auth").json()["state"]


def post(client, path, **body):
    response = client.post(f"/api/auth/{path}", json=body)
    data = response.json()
    return response.status_code, data.get("state") or data["error"]["code"]


@pytest.fixture
def other(client):
    """A second browser, not signed in."""
    return TestClient(client.app, base_url="http://localhost")


def test_everything_but_signing_in_is_closed(other):
    def is_open(response):
        return response.status_code != 401 or response.json()["error"]["code"] != "NOT_SIGNED_IN"

    paths = other.app.openapi()["paths"]
    found = {
        f"{method.upper()} {path}"
        for path, methods in paths.items()
        for method in methods
        if is_open(other.request(method, re.sub(r"{\w+}", "x", path)))
    }
    assert len(paths) > 12
    assert found == {
        "GET /api/health", "GET /api/auth", "POST /api/auth/enable", "POST /api/auth/skip",
        "POST /api/auth/login", "POST /api/auth/logout",
    }


def test_password_is_on_from_the_start(visitor):
    assert state(visitor) == "setup"
    assert visitor.get("/api/projects").status_code == 401
    assert post(visitor, "enable", password="short") == (422, "VALIDATION_FAILED")
    assert post(visitor, "enable", password=PASSWORD) == (200, "signedIn")
    assert visitor.get("/api/projects").status_code == 200


def test_no_password_can_be_the_first_choice(visitor):
    assert post(visitor, "skip") == (200, "off")
    assert visitor.get("/api/projects").status_code == 200
    assert post(visitor, "enable", password=PASSWORD) == (200, "signedIn")


def test_skipping_never_removes_a_password(client, other):
    assert post(other, "skip") == (409, "PASSWORD_ALREADY_SET")
    assert state(other) == "signedOut"
    assert state(client) == "signedIn"


def test_sign_in_and_out(client, other):
    assert post(other, "enable", password="another one") == (409, "PASSWORD_ALREADY_SET")
    assert state(other) == "signedOut"
    assert post(other, "login", password="wrong") == (403, "WRONG_PASSWORD")
    response = other.post("/api/auth/login", json={"password": PASSWORD})
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert "token" not in response.json()
    assert other.get("/api/projects").status_code == 200
    stolen = other.cookies["crescode_session"]
    assert post(other, "logout") == (200, "signedOut")
    other.cookies.set("crescode_session", stolen)
    assert other.get("/api/projects").status_code == 401
    assert state(client) == "signedIn"


def test_editor_uses_a_token(client, other):
    token = other.post("/api/auth/login", json={"password": PASSWORD, "token": True}).json()["token"]
    assert not other.cookies
    assert other.get("/api/projects", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    assert other.get("/api/projects", headers={"Authorization": "Bearer x"}).status_code == 401


def test_change_and_switch_off_need_the_current_password(client, other):
    post(other, "login", password=PASSWORD)
    assert post(client, "change", current="wrong", password="new password") == (403, "WRONG_PASSWORD")
    assert post(client, "change", current=PASSWORD, password="new password") == (200, "signedIn")
    assert (state(client), state(other)) == ("signedIn", "signedOut")
    assert post(other, "disable", current="new password") == (401, "NOT_SIGNED_IN")
    assert post(client, "disable", current=PASSWORD) == (403, "WRONG_PASSWORD")
    assert post(client, "disable", current="new password") == (200, "off")
    assert other.get("/api/projects").status_code == 200
    assert post(other, "enable", password=PASSWORD) == (200, "signedIn")
    assert state(client) == "signedOut"


def test_guessing_is_slowed_down(client, other, monkeypatch):
    for _ in range(5):
        assert post(other, "login", password="guess") == (403, "WRONG_PASSWORD")
    assert post(other, "login", password=PASSWORD) == (429, "TOO_MANY_ATTEMPTS")
    now = time.monotonic()
    monkeypatch.setattr(time, "monotonic", lambda: now + 31)
    assert post(other, "login", password=PASSWORD) == (200, "signedIn")


def test_nothing_secret_is_stored(client, tmp_path):
    db = sqlite3.connect(tmp_path / "test.db")
    assert db.execute("SELECT password_hash FROM auth").fetchone()[0].startswith("$2b$")
    dump = "\n".join(db.iterdump())
    assert PASSWORD not in dump and client.cookies["crescode_session"] not in dump


def test_long_passwords_count_in_full(visitor):
    assert post(visitor, "enable", password="あ" * 100 + "x") == (200, "signedIn")
    assert post(visitor, "login", password="あ" * 100 + "y") == (403, "WRONG_PASSWORD")


def test_unused_sessions_end(client, monkeypatch):
    now = time.time()
    monkeypatch.setattr(time, "time", lambda: now + 29 * 86400)
    assert state(client) == "signedIn"
    monkeypatch.setattr(time, "time", lambda: now + 58 * 86400)
    assert state(client) == "signedIn"
    monkeypatch.setattr(time, "time", lambda: now + 89 * 86400)
    assert state(client) == "signedOut"


def test_reset_keeps_designs(client):
    from app import auth

    client.post("/api/projects", json={"name": "Kept"})
    auth.reset()
    assert state(client) == "setup"
    post(client, "enable", password="new password")
    assert [p["name"] for p in client.get("/api/projects").json()] == ["Kept"]


def test_restoring_a_backup_signs_everyone_out(client):
    from app import backup

    backup.restore(backup.dump())
    assert state(client) == "signedOut"
    assert post(client, "login", password=PASSWORD) == (200, "signedIn")
