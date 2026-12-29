"""Supabase Auth JWT verification (JWKS ES256/RS256 + HS256 fallback) (R01, R42)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

import jwt
from jwt import InvalidTokenError, PyJWKClient

from app.core.config import Settings
from app.core.errors import UnauthorizedError

_ASYMMETRIC_ALGS = ("ES256", "RS256")
_SYMMETRIC_ALGS = ("HS256",)


@dataclass(frozen=True, slots=True)
class AuthContext:
    """Verified identity extracted from a Supabase Auth JWT."""

    auth_user_id: uuid.UUID
    email: str | None
    display_name: str | None
    email_verified: bool


def extract_bearer_token(authorization_header: str | None) -> str:
    if not authorization_header:
        raise UnauthorizedError("Missing Authorization header.")
    parts = authorization_header.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise UnauthorizedError("Invalid Authorization header format.")
    return parts[1].strip()


class JWTVerifier:
    """Verifies Supabase Auth access tokens via JWKS (ES256/RS256) or JWT secret (HS256)."""

    def __init__(self, settings: Settings) -> None:
        self._supabase_url = settings.supabase_url.rstrip("/")
        self._jwt_secret = settings.supabase_jwt_secret.strip()
        self._issuer = f"{self._supabase_url}/auth/v1" if self._supabase_url else None
        self._jwks_client: PyJWKClient | None = (
            PyJWKClient(
                f"{self._supabase_url}/auth/v1/.well-known/jwks.json",
                cache_keys=True,
                lifespan=600,
            )
            if self._supabase_url
            else None
        )

    def verify_token(self, token: str) -> AuthContext:
        try:
            header = jwt.get_unverified_header(token)
        except InvalidTokenError as exc:
            raise UnauthorizedError("Malformed authentication token.") from exc

        alg = str(header.get("alg") or "")
        decode_kwargs: dict[str, Any] = {
            "audience": "authenticated",
            "options": {"require": ["exp", "sub"]},
        }
        if self._issuer:
            decode_kwargs["issuer"] = self._issuer

        try:
            if alg in _ASYMMETRIC_ALGS:
                if self._jwks_client is None:
                    raise UnauthorizedError("JWT JWKS verification is not configured.")
                signing_key = self._jwks_client.get_signing_key_from_jwt(token)
                payload = jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=[alg],
                    **decode_kwargs,
                )
            elif alg in _SYMMETRIC_ALGS:
                if not self._jwt_secret:
                    raise UnauthorizedError("JWT secret verification is not configured.")
                payload = jwt.decode(
                    token,
                    self._jwt_secret,
                    algorithms=[alg],
                    **decode_kwargs,
                )
            else:
                raise UnauthorizedError("Unsupported token signing algorithm.")
        except UnauthorizedError:
            raise
        except InvalidTokenError as exc:
            raise UnauthorizedError("Invalid or expired authentication token.") from exc
        except Exception as exc:
            raise UnauthorizedError("Failed to verify authentication token.") from exc

        sub_raw = payload.get("sub")
        if not isinstance(sub_raw, str):
            raise UnauthorizedError("Token subject is missing.")
        try:
            auth_user_id = uuid.UUID(sub_raw)
        except ValueError as exc:
            raise UnauthorizedError("Token subject is not a valid UUID.") from exc

        email_raw = payload.get("email")
        email = (
            email_raw.strip().lower()
            if isinstance(email_raw, str) and email_raw.strip()
            else None
        )

        user_meta = payload.get("user_metadata")
        display_name: str | None = None
        email_verified = False
        if isinstance(user_meta, dict):
            for key in ("display_name", "full_name", "name"):
                val = user_meta.get(key)
                if isinstance(val, str) and val.strip():
                    display_name = val.strip()[:120]
                    break
            if user_meta.get("email_verified") is True:
                email_verified = True

        # Supabase access tokens issued after email confirmation include email_confirmed_at or
        # are only issued when Confirm Email is enabled; treat presence of confirmed marker or
        # non-empty email with authenticated role as verified unless explicitly false.
        if isinstance(user_meta, dict) and user_meta.get("email_verified") is False:
            email_verified = False
        elif email is not None and (
            email_verified
            or payload.get("email_confirmed_at") is not None
            or payload.get("role") == "authenticated"
        ):
            email_verified = True

        return AuthContext(
            auth_user_id=auth_user_id,
            email=email,
            display_name=display_name,
            email_verified=email_verified,
        )
