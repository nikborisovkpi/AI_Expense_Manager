"""HTTP Origin verification middleware blocking cross-site mutating requests (R09)."""

from __future__ import annotations

from collections.abc import Iterable

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response
from starlette.types import ASGIApp

_MUTATING_METHODS = frozenset({"POST", "PATCH", "PUT", "DELETE"})


class OriginGuardMiddleware(BaseHTTPMiddleware):
    """Reject mutating browser requests whose Origin header is outside the allowed origins."""

    def __init__(self, app: ASGIApp, *, allowed_origins: Iterable[str]) -> None:
        super().__init__(app)
        self._allowed = {o.strip().rstrip("/").lower() for o in allowed_origins if o.strip()}

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if request.method.upper() in _MUTATING_METHODS:
            origin = request.headers.get("origin")
            if origin is not None:
                normalized = origin.strip().rstrip("/").lower()
                if normalized not in self._allowed:
                    return JSONResponse(
                        status_code=403,
                        content={
                            "error": {
                                "code": "forbidden",
                                "message": "Origin not allowed.",
                                "details": {},
                            }
                        },
                    )
        return await call_next(request)
