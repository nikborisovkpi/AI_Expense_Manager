"""API routes for AI Shopping Assistant (/api/v1/agent/*)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.agents.shopping_agent import (
    AgentModelRunner,
    prepare_agent_chat_conversation,
    stream_agent_chat_sse,
)
from app.api.deps import get_app_settings, get_current_profile, get_current_user_id
from app.core.config import Settings
from app.core.telemetry import TelemetryRecorder
from app.db.base import utcnow
from app.db.session import get_db_session
from app.models.agent import AgentAction, Conversation, Message
from app.models.profile import Profile
from app.repositories.base import BaseRepository
from app.schemas.agent import (
    AgentChatRequest,
    ConversationDetailResponse,
    ConversationSummaryResponse,
    MessageResponse,
)
from app.services.agent_action_service import (
    AgentActionDecisionRequest,
    AgentActionResponse,
    decide_agent_action,
    get_agent_action,
)

router = APIRouter(prefix="/agent", tags=["ai-assistant"])


@router.post("/chat")
async def post_agent_chat(
    payload: AgentChatRequest,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
    profile: Profile = Depends(get_current_profile),
    settings: Settings = Depends(get_app_settings),
) -> StreamingResponse:
    request.app.state.rate_limiter.check(f"agent_chat:{profile.id}")
    prepared_conv = await prepare_agent_chat_conversation(
        session=session,
        profile=profile,
        settings=settings,
        user_message=payload.message,
        conversation_id=payload.conversation_id,
    )
    runner: AgentModelRunner | None = getattr(request.app.state, "agent_runner", None)
    telemetry: TelemetryRecorder | None = getattr(request.app.state, "telemetry", None)
    generator = stream_agent_chat_sse(
        session=session,
        profile=profile,
        settings=settings,
        user_message=payload.message,
        conversation_id=prepared_conv.id,
        runner=runner,
        telemetry=telemetry,
        prepared_conversation=prepared_conv,
    )
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/conversations", response_model=list[ConversationSummaryResponse])
async def get_conversations(
    session: AsyncSession = Depends(get_db_session),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> list[ConversationSummaryResponse]:
    repo = BaseRepository(session, user_id, Conversation)
    rows = await repo.list_matching(repo.scoped_select().order_by(Conversation.updated_at.desc()))
    return [ConversationSummaryResponse.model_validate(r) for r in rows]


@router.get(
    "/conversations/{conversation_id}",
    response_model=ConversationDetailResponse,
)
async def get_conversation(
    conversation_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> ConversationDetailResponse:
    repo = BaseRepository(session, user_id, Conversation)
    conv = await repo.get_by_id_or_raise(conversation_id)
    msgs = list(
        (
            await session.scalars(
                select(Message)
                .where(Message.conversation_id == conv.id)
                .order_by(Message.created_at.asc())
            )
        ).all()
    )

    # Hydrate live AgentAction statuses so persisted cards reflect executed/rejected/expired
    actions_by_id = {
        str(a.id): a
        for a in (
            await session.scalars(
                select(AgentAction).where(
                    AgentAction.user_id == user_id,
                    AgentAction.conversation_id == conv.id,
                )
            )
        ).all()
    }
    now = utcnow()
    hydrated_messages: list[MessageResponse] = []
    for m in msgs:
        msg_resp = MessageResponse.model_validate(m)
        if msg_resp.tool_results:
            updated_results: list[Any] = []
            for tr in msg_resp.tool_results:
                if isinstance(tr, dict) and "action_id" in tr:
                    act = actions_by_id.get(str(tr["action_id"]))
                    if act is not None:
                        exp = (
                            act.expires_at
                            if act.expires_at.tzinfo
                            else act.expires_at.replace(tzinfo=now.tzinfo)
                        )
                        live_status = (
                            "expired" if act.status == "pending" and exp <= now else act.status
                        )
                        updated_results.append({**tr, "status": live_status, "result": act.result})
                        continue
                updated_results.append(tr)
            msg_resp.tool_results = updated_results
        hydrated_messages.append(msg_resp)

    return ConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        messages=hydrated_messages,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )


@router.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_conversation(
    conversation_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> Response:
    repo = BaseRepository(session, user_id, Conversation)
    await repo.delete(conversation_id)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/actions/{action_id}", response_model=AgentActionResponse)
async def read_agent_action(
    action_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> AgentActionResponse:
    return await get_agent_action(session, user_id, action_id)


@router.post("/actions/{action_id}/approve", response_model=AgentActionResponse)
async def post_approve_action(
    action_id: uuid.UUID,
    payload: AgentActionDecisionRequest,
    session: AsyncSession = Depends(get_db_session),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> AgentActionResponse:
    return await decide_agent_action(
        session,
        user_id,
        action_id,
        decision="approve",
        idempotency_key=payload.idempotency_key,
    )


@router.post("/actions/{action_id}/reject", response_model=AgentActionResponse)
async def post_reject_action(
    action_id: uuid.UUID,
    payload: AgentActionDecisionRequest,
    session: AsyncSession = Depends(get_db_session),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> AgentActionResponse:
    return await decide_agent_action(
        session,
        user_id,
        action_id,
        decision="reject",
        idempotency_key=payload.idempotency_key,
    )
