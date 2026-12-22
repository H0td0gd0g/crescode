import pytest

from app import backup
from conftest import PASSWORD


def names(client):
    return [p["name"] for p in client.get("/api/projects").json()]


def test_restore_brings_back_the_backup(client):
    client.post("/api/projects", json={"name": "残す"})
    data = backup.dump()
    client.post("/api/projects", json={"name": "後から追加"})
    backup.restore(data)
    client.post("/api/auth/login", json={"password": PASSWORD})  # restoring signs everyone out
    assert names(client) == ["残す"]


@pytest.mark.parametrize("data", [b"", b"not a database", b"SQLite format 3\x00" + b"x" * 500])
def test_a_bad_backup_changes_nothing(client, data):
    client.post("/api/projects", json={"name": "残す"})
    with pytest.raises(SystemExit):
        backup.restore(data)
    client.post("/api/auth/login", json={"password": PASSWORD})  # restoring signs everyone out
    assert names(client) == ["残す"]
