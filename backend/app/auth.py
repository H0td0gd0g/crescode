"""The password that guards the app, and the sessions of those who gave it.

Only a bcrypt hash of the password is stored, and only a SHA-256 of each session token, so the
database gives away neither. Forgotten password (designs are kept):

python -m app.auth reset
"""

import base64
import hashlib
import secrets
import sqlite3
import sys
import threading
import time
from typing import Annotated, Literal

import bcrypt
from fastapi import Depends, Request

from .db import connect, get_db
from .errors import ApiError

COOKIE = "crescode_session"
ROUNDS = 12  # about a quarter of a second for each guess
IDLE_SECONDS = 30 * 24 * 60 * 60
FREE_ATTEMPTS = 5
WAIT_SECONDS = 30

State = Literal["setup", "signedOut", "signedIn", "off"]


def _prepare(password: str) -> bytes:
    # bcrypt reads at most 72 bytes; this keeps every character of a longer password.
    return base64.b64encode(hashlib.sha256(password.encode()).digest())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_prepare(password), bcrypt.gensalt(ROUNDS)).decode()


class _Attempts:
    """Slows down guessing. One at a time, so parallel requests gain nothing."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.failures = 0
        self.last = 0.0

    def check(self, password: str, stored: str) -> None:
        with self.lock:
            waiting = time.monotonic() - self.last < WAIT_SECONDS
            if self.failures >= FREE_ATTEMPTS and waiting:
                raise ApiError(429, "TOO_MANY_ATTEMPTS")
            if not bcrypt.checkpw(_prepare(password), stored.encode()):
                self.failures += 1
                self.last = time.monotonic()
                raise ApiError(403, "WRONG_PASSWORD")
            self.failures = 0


attempts = _Attempts()


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def stored_hash(db: sqlite3.Connection) -> tuple[bool, str | None]:
    """Whether a choice was made, and the hash; no hash means the password is switched off."""
    row = db.execute("SELECT password_hash FROM auth").fetchone()
    return (False, None) if row is None else (True, row["password_hash"])


def check_password(db: sqlite3.Connection, password: str) -> None:
    _, stored = stored_hash(db)
    if stored is None:
        raise ApiError(409, "PASSWORD_NOT_SET")
    attempts.check(password, stored)


def store_hash(db: sqlite3.Connection, password_hash: str | None) -> None:
    """Also signs everyone out."""
    db.execute(
        "INSERT INTO auth (id, password_hash) VALUES (1, ?) "
        "ON CONFLICT (id) DO UPDATE SET password_hash = excluded.password_hash",
        (password_hash,),
    )
    db.execute("DELETE FROM sessions")


def start_session(db: sqlite3.Connection) -> str:
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE used_at < ?", (now - IDLE_SECONDS,))
    db.execute("INSERT INTO sessions (token_hash, used_at) VALUES (?, ?)", (_digest(token), now))
    return token


def sent_token(request: Request) -> str | None:
    """Browsers send a cookie, editor extensions a header."""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token if scheme.lower() == "bearer" and token else request.cookies.get(COOKIE)


def end_session(db: sqlite3.Connection, request: Request) -> None:
    db.execute("DELETE FROM sessions WHERE token_hash = ?", (_digest(sent_token(request) or ""),))


def state(db: sqlite3.Connection, request: Request) -> State:
    chosen, stored = stored_hash(db)
    if not chosen:
        return "setup"
    if stored is None:
        return "off"
    token = sent_token(request)
    if not token:
        return "signedOut"
    now = int(time.time())
    row = db.execute(
        "SELECT used_at FROM sessions WHERE token_hash = ? AND used_at >= ?",
        (_digest(token), now - IDLE_SECONDS),
    ).fetchone()
    if row is None:
        return "signedOut"
    if now - row["used_at"] > 24 * 60 * 60:
        db.execute("UPDATE sessions SET used_at = ? WHERE token_hash = ?", (now, _digest(token)))
    return "signedIn"


def require_access(request: Request, db: Annotated[sqlite3.Connection, Depends(get_db)]) -> None:
    if state(db, request) not in ("signedIn", "off"):
        raise ApiError(401, "NOT_SIGNED_IN")


def reset() -> None:
    db = connect()
    try:
        db.execute("DELETE FROM sessions")
        db.execute("DELETE FROM auth")
    finally:
        db.close()


if __name__ == "__main__":
    if sys.argv[1:] != ["reset"]:
        raise SystemExit(__doc__)
    reset()
    print("The password was removed. Open Crescode to set a new one.")
