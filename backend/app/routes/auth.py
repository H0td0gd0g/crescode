import sqlite3
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from pydantic import StringConstraints

from .. import auth
from ..db import get_db
from ..errors import ApiError
from ..schemas import Model

router = APIRouter(prefix="/api/auth")
Db = Annotated[sqlite3.Connection, Depends(get_db)]

Given = Annotated[str, StringConstraints(max_length=1000)]
New = Annotated[str, StringConstraints(min_length=8, max_length=1000)]


class AuthState(Model):
    state: auth.State


class Login(Model):
    password: Given
    # Editor extensions keep the token themselves; pages never see it.
    token: bool = False


class Token(AuthState):
    token: str


class NewPassword(Model):
    password: New


class ChangePassword(Model):
    current: Given
    password: New


class CurrentPassword(Model):
    current: Given


def set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        auth.COOKIE, token, max_age=400 * 24 * 60 * 60, httponly=True, samesite="strict"
    )


@router.get("")
def get_state(request: Request, db: Db) -> AuthState:
    return AuthState(state=auth.state(db, request))


@router.post("/enable")
def enable(body: NewPassword, response: Response, db: Db) -> AuthState:
    """Sets the first password, or a new one after it was switched off."""
    password_hash = auth.hash_password(body.password)
    db.execute("BEGIN IMMEDIATE")
    if auth.stored_hash(db)[1] is not None:
        raise ApiError(409, "PASSWORD_ALREADY_SET")
    auth.store_hash(db, password_hash)
    token = auth.start_session(db)
    db.execute("COMMIT")
    set_cookie(response, token)
    return AuthState(state="signedIn")


@router.post("/skip")
def skip(db: Db) -> AuthState:
    """The first choice can also be to use no password. It never removes one that is set."""
    db.execute("BEGIN IMMEDIATE")
    if auth.stored_hash(db)[1] is not None:
        raise ApiError(409, "PASSWORD_ALREADY_SET")
    auth.store_hash(db, None)
    db.execute("COMMIT")
    return AuthState(state="off")


@router.post("/login")
def login(body: Login, response: Response, db: Db) -> Token | AuthState:
    auth.check_password(db, body.password)
    token = auth.start_session(db)
    if body.token:
        return Token(state="signedIn", token=token)
    set_cookie(response, token)
    return AuthState(state="signedIn")


@router.post("/logout")
def logout(request: Request, response: Response, db: Db) -> AuthState:
    auth.end_session(db, request)
    response.delete_cookie(auth.COOKIE, httponly=True, samesite="strict")
    return AuthState(state=auth.state(db, request))


@router.post("/change", dependencies=[Depends(auth.require_access)])
def change(body: ChangePassword, response: Response, db: Db) -> AuthState:
    """Signs out every other browser and editor."""
    auth.check_password(db, body.current)
    password_hash = auth.hash_password(body.password)
    db.execute("BEGIN IMMEDIATE")
    auth.store_hash(db, password_hash)
    token = auth.start_session(db)
    db.execute("COMMIT")
    set_cookie(response, token)
    return AuthState(state="signedIn")


@router.post("/disable", dependencies=[Depends(auth.require_access)])
def disable(body: CurrentPassword, response: Response, db: Db) -> AuthState:
    auth.check_password(db, body.current)
    db.execute("BEGIN IMMEDIATE")
    auth.store_hash(db, None)
    db.execute("COMMIT")
    response.delete_cookie(auth.COOKIE, httponly=True, samesite="strict")
    return AuthState(state="off")
