import pytest
from fastapi.testclient import TestClient

PASSWORD = "correct horse"


@pytest.fixture
def visitor(tmp_path, monkeypatch):
    """A browser that opens a new installation."""
    monkeypatch.setenv("CRESCODE_DB", str(tmp_path / "test.db"))
    from app import auth
    from app.main import app

    monkeypatch.setattr(auth, "ROUNDS", 4)  # the slowness is not under test
    monkeypatch.setattr(auth, "attempts", auth._Attempts())
    with TestClient(app, base_url="http://localhost") as c:
        yield c


@pytest.fixture
def client(visitor):
    """The same browser after setting a password."""
    assert visitor.post("/api/auth/enable", json={"password": PASSWORD}).status_code == 200
    return visitor
