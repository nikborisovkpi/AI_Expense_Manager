"""FastAPI dependencies resolving trusted server-side context."""

from __future__ import annotations

import uuid

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import JWTVerifier, extract_bearer_token
from app.core.config import Settings
from app.db.session import get_db_session
from app.models.profile import Profile
from app.services.profile_service import get_active_profile, get_or_create_profile_for_auth_user
from app.services.storage_service import PrivateStorageService


def get_app_settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


def get_storage(request: Request) -> PrivateStorageService:
    storage: PrivateStorageService = request.app.state.storage_service
    return storage


async def get_current_profile(
    request: Request,
    session: AsyncSession = Depends(get_db_session),
) -> Profile:
    """Resolve the authenticated user's profile (or local singleton when auth is disabled)."""
    settings: Settings = request.app.state.settings
    if settings.is_auth_required:
        token = extract_bearer_token(request.headers.get("authorization"))
        verifier: JWTVerifier = request.app.state.jwt_verifier
        auth_ctx = verifier.verify_token(token)
        return await get_or_create_profile_for_auth_user(session, auth_ctx, settings)
    return await get_active_profile(session)


async def get_current_user_id(
    profile: Profile = Depends(get_current_profile),
) -> uuid.UUID:
    return profile.id
