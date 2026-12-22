"""Backs up and restores the whole database through stdin and stdout.

python -m app.backup dump > crescode-backup.db
python -m app.backup restore < crescode-backup.db    (with the app stopped)
"""

import os
import sqlite3
import sys
import tempfile
from pathlib import Path

from .db import db_path


def dump() -> bytes:
    # The backup API gives a consistent copy even while the app is writing.
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder) / "copy.db"
        source, copy = sqlite3.connect(db_path()), sqlite3.connect(target)
        try:
            source.backup(copy)
            copy.execute("PRAGMA journal_mode = DELETE")  # one self-contained file
        finally:
            copy.close()
            source.close()
        return target.read_bytes()


def check(path: Path) -> None:
    conn = sqlite3.connect(path)
    try:
        if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise sqlite3.DatabaseError
        for table in ("projects", "files", "functions", "calls"):
            conn.execute(f"SELECT count(*) FROM {table}")
        # Whoever was signed in when the backup was made should not be again.
        if conn.execute("SELECT 1 FROM sqlite_master WHERE name = 'sessions'").fetchone():
            conn.execute("DELETE FROM sessions")
            conn.commit()
    except sqlite3.DatabaseError:
        raise SystemExit("Not a valid backup. Nothing was changed.") from None
    finally:
        conn.close()


def restore(data: bytes) -> None:
    target = db_path()
    incoming = target.with_name("incoming.db")
    try:
        incoming.write_bytes(data)
        check(incoming)
        for suffix in ("-wal", "-shm"):
            target.with_name(target.name + suffix).unlink(missing_ok=True)
        os.replace(incoming, target)
    finally:
        incoming.unlink(missing_ok=True)


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["dump"]:
            sys.stdout.buffer.write(dump())
        case ["restore"]:
            restore(sys.stdin.buffer.read())
        case _:
            raise SystemExit(__doc__)
