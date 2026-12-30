"""FastAPI application factory and lifespan bootstrap (including watchdog + in-process worker)."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.ai.agents.shopping_agent import AgentModelRunner
from app.api.v1.router import api_v1_router
from app.core.auth import JWTVerifier
from app.core.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.security import OriginGuardMiddleware
from app.core.telemetry import TelemetryRecorder
from app.db.seed import seed_reference_data
from app.db.session import build_engine, build_session_factory
from app.services.profile_service import bootstrap_local_profile
from app.services.storage_service import PrivateStorageService, build_storage_service
from app.workers.receipt_worker import run_background_worker_loop
from app.workers.watchdog import recover_expired_receipt_leases


def create_app(
    settings: Settings | None = None,
    *,
    session_factory: async_sessionmaker[AsyncSession] | None = None,
    storage_service: PrivateStorageService | None = None,
    agent_runner: AgentModelRunner | None = None,
) -> FastAPI:
    resolved_settings = settings or get_settings()
    configure_logging(resolved_settings.environment)

    owns_engine = session_factory is None
    engine = build_engine(resolved_settings) if owns_engine else None
    resolved_session_factory = session_factory or build_session_factory(engine)  # type: ignore[arg-type]
    resolved_storage = storage_service or build_storage_service(resolved_settings)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        stop_event = asyncio.Event()
        worker_task: asyncio.Task[None] | None = None

        if resolved_settings.environment != "test":
            async with resolved_session_factory() as session:
                await seed_reference_data(session)
            if not resolved_settings.is_auth_required:
                await bootstrap_local_profile(
                    resolved_session_factory,
                    default_currency=resolved_settings.default_currency,
                    default_locale=resolved_settings.default_locale,
                )
            # Startup watchdog runs BEFORE worker begins polling (Blueprint Section 7.1)
            await recover_expired_receipt_leases(resolved_session_factory)
            worker_task = asyncio.create_task(
                run_background_worker_loop(
                    session_factory=resolved_session_factory,
                    storage=resolved_storage,
                    settings=resolved_settings,
                    stop_event=stop_event,
                    telemetry=getattr(_app.state, "telemetry", None),
                )
            )
        try:
            yield
        finally:
            stop_event.set()
            if worker_task is not None:
                worker_task.cancel()
                with suppress(asyncio.CancelledError):
                    await worker_task
            telemetry_recorder: TelemetryRecorder | None = getattr(_app.state, "telemetry", None)
            if telemetry_recorder is not None:
                telemetry_recorder.shutdown()
            if owns_engine and engine is not None:
                await engine.dispose()

    is_prod = resolved_settings.is_production
    if is_prod and not (
        resolved_settings.supabase_url.strip() or resolved_settings.supabase_jwt_secret.strip()
    ):
        raise ValueError(
            "SUPABASE_URL or SUPABASE_JWT_SECRET is required when ENVIRONMENT=production."
        )

    application = FastAPI(
        title="AI Grocery & Household Shopping Expense Manager API",
        version=resolved_settings.app_version,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
        lifespan=lifespan,
    )
    application.state.settings = resolved_settings
    application.state.session_factory = resolved_session_factory
    application.state.storage_service = resolved_storage
    application.state.agent_runner = agent_runner
    application.state.jwt_verifier = JWTVerifier(resolved_settings)
    application.state.rate_limiter = SlidingWindowRateLimiter(max_requests=60, window_seconds=60.0)
    application.state.telemetry = TelemetryRecorder(resolved_settings)

    application.add_middleware(
        OriginGuardMiddleware,
        allowed_origins=resolved_settings.cors_origins_list,
    )
    application.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=resolved_settings.allowed_hosts_list,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)
    application.include_router(api_v1_router)
    return application


app = create_app()
