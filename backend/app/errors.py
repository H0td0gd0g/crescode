"""The API returns codes only. The frontend owns every user-facing message."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


class ApiError(Exception):
    def __init__(self, status: int, code: str):
        self.status = status
        self.code = code


def _body(status: int, code: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code}}, status_code=status)


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, exc: ApiError):
        return _body(exc.status, exc.code)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, __: RequestValidationError):
        return _body(422, "VALIDATION_FAILED")

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException):
        return _body(exc.status_code, "NOT_FOUND" if exc.status_code == 404 else "REQUEST_FAILED")

    @app.exception_handler(Exception)
    async def crashed(_: Request, __: Exception):
        return _body(500, "INTERNAL_ERROR")
