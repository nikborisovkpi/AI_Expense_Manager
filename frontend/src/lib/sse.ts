import { ApiClientError, buildApiUrl } from "@/lib/api-client";
import { getAccessToken } from "@/lib/supabase";
import type {
  AgentActionRequiredEvent,
  AgentChatRequest,
  AgentDoneEvent,
  AgentMessageEvent,
  AgentSseEvent,
  AgentStatusEvent,
  ApiErrorEnvelope,
} from "@/types/api";

export interface StreamAgentChatOptions {
  payload: AgentChatRequest;
  signal?: AbortSignal;
  onEvent: (event: AgentSseEvent) => void;
}

function parseSseBlock(block: string): AgentSseEvent | null {
  const lines = block.split(/\r?\n/);
  let eventName = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trim());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  const rawJson = dataLines.join("\n");
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (eventName === "status") {
    return { event: "status", data: parsed as AgentStatusEvent };
  }
  if (eventName === "action_required") {
    return { event: "action_required", data: parsed as AgentActionRequiredEvent };
  }
  if (eventName === "message") {
    return { event: "message", data: parsed as AgentMessageEvent };
  }
  if (eventName === "done") {
    return { event: "done", data: parsed as AgentDoneEvent };
  }
  if (eventName === "error") {
    const errObj = parsed as { code?: string; message?: string };
    throw new ApiClientError({
      status: 503,
      code: errObj?.code ?? "stream_error",
      message: errObj?.message ?? "AI assistant stream encountered an error.",
    });
  }

  return null;
}

export async function streamAgentChat({
  payload,
  signal,
  onEvent,
}: StreamAgentChatOptions): Promise<void> {
  const url = buildApiUrl("/agent/chat");
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    let message = response.statusText || `Chat stream failed (${response.status})`;
    let details: unknown;

    try {
      const errBody = (await response.json()) as Partial<ApiErrorEnvelope>;
      if (errBody?.error?.code && errBody?.error?.message) {
        code = errBody.error.code;
        message = errBody.error.message;
        details = errBody.error.details;
      }
    } catch {
      // Ignore JSON parse error and throw status fallback.
    }

    throw new ApiClientError({
      status: response.status,
      code,
      message,
      details,
    });
  }

  if (!response.body) {
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const evt = parseSseBlock(trimmed);
      if (evt) {
        onEvent(evt);
      }
    }
  }

  if (buffer.trim()) {
    const evt = parseSseBlock(buffer.trim());
    if (evt) {
      onEvent(evt);
    }
  }
}
