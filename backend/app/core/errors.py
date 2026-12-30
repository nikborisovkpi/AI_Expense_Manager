"""Consistent domain exceptions and HTTP error handlers (Section 6.13)."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


class AppError(Exception):
    """Base structured application error."""

    def __init__(
        self,
        *,
        status_code: int,
        code: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}


class BadRequestError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(status_code=400, code="bad_request", message=message, details=details)


class UnauthorizedError(AppError):
    def __init__(
        self, message: str = "Authentication required", details: dict[str, Any] | None = None
    ) -> None:
        super().__init__(status_code=401, code="unauthorized", message=message, details=details)


class ForbiddenError(AppError):
    def __init__(
        self, message: str = "Unauthorized operation", details: dict[str, Any] | None = None
    ) -> None:
        super().__init__(status_code=403, code="forbidden", message=message, details=details)


class NotFoundError(AppError):
    def __init__(
        self, message: str = "Resource not found", details: dict[str, Any] | None = None
    ) -> None:
        super().__init__(status_code=404, code="not_found", message=message, details=details)


class ConflictError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(status_code=409, code="conflict", message=message, details=details)


class PayloadTooLargeError(AppError):
    def __init__(
        self,
        message: str = "Uploaded file exceeds maximum allowed size",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(status_code=413, code="file_too_large", message=message, details=details)


class ValidationDomainError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(status_code=422, code="validation_error", message=message, details=details)


class RateLimitError(AppError):
    def __init__(
        self, message: str = "Rate limit exceeded", details: dict[str, Any] | None = None
    ) -> None:
        super().__init__(
            status_code=429, code="rate_limit_exceeded", message=message, details=details
        )


class BootstrapUnavailableError(AppError):
    def __init__(
        self,
        message: str = "Local profile bootstrap unavailable",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            status_code=503, code="bootstrap_unavailable", message=message, details=details
        )


def _error_payload(
    code: str, message: str, details: dict[str, Any] | None = None
) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details or {},
        }
    }


def register_exception_handlers(app: FastAPI) -> None:
    """Attach consistent JSON error envelopes to a FastAPI instance."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(exc.code, exc.message, exc.details),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        sanitized_issues: list[dict[str, Any]] = []
        for raw_err in exc.errors():
            issue: dict[str, Any] = {
                "type": raw_err.get("type", "value_error"),
                "loc": list(raw_err.get("loc", ())),
                "msg": str(raw_err.get("msg", "Invalid value")),
            }
            if "ctx" in raw_err and isinstance(raw_err["ctx"], dict):
                issue["ctx"] = {k: str(v) for k, v in raw_err["ctx"].items()}
            sanitized_issues.append(issue)
        return JSONResponse(
            status_code=422,
            content=jsonable_encoder(
                _error_payload(
                    "validation_error",
                    "Request payload validation failed",
                    {"issues": sanitized_issues},
                )
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code_map = {
            400: "bad_request",
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            409: "conflict",
            413: "file_too_large",
            422: "validation_error",
            429: "rate_limit_exceeded",
            503: "bootstrap_unavailable",
        }
        code = code_map.get(exc.status_code, "http_error")
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(code, str(exc.detail)),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled application error: %s", type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content=_error_payload(
                "internal_server_error", "An unexpected internal error occurred."
            ),
        )
