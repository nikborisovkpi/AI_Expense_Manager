"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Database,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  Wrench,
} from "lucide-react";
import { useRef, useState } from "react";
import { ActionConfirmationCard } from "@/components/assistant/action-confirmation-card";
import {
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useConversation,
  useConversations,
  useDeleteConversation,
} from "@/hooks/api";
import { formatDateTime } from "@/lib/formatters";
import { streamAgentChat } from "@/lib/sse";
import { cn } from "@/lib/utils";
import type { AgentActionRequiredEvent, AgentMessage } from "@/types/api";

const STARTER_QUESTIONS = [
  "How much did I spend on food vs household goods this month?",
  "Which store chain has the lowest regular price per kg or liter for my staple products?",
  "Propose a 1,500 RON monthly overall grocery budget starting today.",
  "Create a weekend shopping list for Kaufland in RON.",
] as const;

interface LiveTurnState {
  userMessage: string;
  statusLabel: string | null;
  pendingActions: AgentActionRequiredEvent[];
  assistantContent: string | null;
  sourceIds: string[];
}

function extractPersistedActions(
  msg: AgentMessage,
): AgentActionRequiredEvent[] {
  if (!Array.isArray(msg.tool_results)) return [];
  const actions: AgentActionRequiredEvent[] = [];
  for (const item of msg.tool_results) {
    if (
      item &&
      typeof item === "object" &&
      "action_id" in item &&
      "action_type" in item &&
      typeof item.action_id === "string" &&
      typeof item.action_type === "string"
    ) {
      actions.push({
        action_id: item.action_id,
        action_type: item.action_type,
        arguments:
          item.arguments && typeof item.arguments === "object"
            ? (item.arguments as Record<string, unknown>)
            : {},
        status: typeof item.status === "string" ? item.status : "pending",
        expires_at:
          typeof item.expires_at === "string" ? item.expires_at : "",
      });
    }
  }
  return actions;
}

function extractPersistedSourceIds(msg: AgentMessage): string[] {
  if (!Array.isArray(msg.tool_results)) return [];
  const ids: string[] = [];
  for (const item of msg.tool_results) {
    if (
      item &&
      typeof item === "object" &&
      "source_record_ids" in item &&
      Array.isArray(item.source_record_ids)
    ) {
      for (const sid of item.source_record_ids) {
        if (typeof sid === "string" && !ids.includes(sid)) {
          ids.push(sid);
        }
      }
    }
  }
  return ids;
}

export default function AssistantPage() {
  const queryClient = useQueryClient();
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [inputText, setInputText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<unknown>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [liveTurn, setLiveTurn] = useState<LiveTurnState | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const conversationsQuery = useConversations();
  const conversationDetailQuery = useConversation(selectedConversationId);
  const deleteConversationMutation = useDeleteConversation();

  const conversations = conversationsQuery.data ?? [];
  const persistedMessages = conversationDetailQuery.data?.messages ?? [];

  const stopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const sendMessage = async (rawPrompt?: string) => {
    const text = (rawPrompt ?? inputText).trim();
    if (!text || isStreaming) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setInputText("");
    setStreamError(null);
    setLastFailedPrompt(null);
    setIsStreaming(true);
    setLiveTurn({
      userMessage: text,
      statusLabel: "Thinking...",
      pendingActions: [],
      assistantContent: null,
      sourceIds: [],
    });

    let resolvedConvId = selectedConversationId;

    try {
      await streamAgentChat({
        payload: {
          message: text,
          conversation_id: selectedConversationId,
        },
        signal: controller.signal,
        onEvent: (evt) => {
          if (evt.event === "status") {
            if (evt.data.conversation_id) {
              resolvedConvId = evt.data.conversation_id;
              setSelectedConversationId(evt.data.conversation_id);
            }
            const label =
              evt.data.state === "calling_tool" && evt.data.tool
                ? `Calling tool: ${evt.data.tool}`
                : "Thinking...";
            setLiveTurn((prev) =>
              prev ? { ...prev, statusLabel: label } : prev,
            );
          } else if (evt.event === "action_required") {
            setLiveTurn((prev) =>
              prev
                ? {
                    ...prev,
                    pendingActions: [...prev.pendingActions, evt.data],
                  }
                : prev,
            );
          } else if (evt.event === "message") {
            resolvedConvId = evt.data.conversation_id;
            setSelectedConversationId(evt.data.conversation_id);
            setLiveTurn((prev) =>
              prev
                ? {
                    ...prev,
                    statusLabel: null,
                    assistantContent: evt.data.content,
                    sourceIds: evt.data.source_record_ids ?? [],
                  }
                : prev,
            );
          } else if (evt.event === "done") {
            resolvedConvId = evt.data.conversation_id;
            setSelectedConversationId(evt.data.conversation_id);
          }
        },
      });

      if (resolvedConvId) {
        setSelectedConversationId(resolvedConvId);
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["agent", "conversations"],
          }),
          queryClient.refetchQueries({
            queryKey: ["agent", "conversations", resolvedConvId],
          }),
        ]);
      }
      setLiveTurn(null);
    } catch (err) {
      const isAborted =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError");

      // Always clear the "Thinking..." indicator on failure or stop (R13)
      setLiveTurn((prev) =>
        prev && (prev.assistantContent || prev.pendingActions.length > 0)
          ? { ...prev, statusLabel: null }
          : null,
      );

      if (resolvedConvId) {
        setSelectedConversationId(resolvedConvId);
        void queryClient.invalidateQueries({
          queryKey: ["agent", "conversations"],
        });
        void queryClient.refetchQueries({
          queryKey: ["agent", "conversations", resolvedConvId],
        });
      }

      if (isAborted) {
        setLastFailedPrompt(text);
      } else {
        setStreamError(err);
        setLastFailedPrompt(text);
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          AI Shopping Assistant
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Deterministic ZDR tool-calling assistant for spending queries, regular
          store price comparisons, and approval-gated budget/list proposals.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Conversation Sidebar */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4 xl:col-span-3">
          <button
            type="button"
            onClick={() => {
              setSelectedConversationId(null);
              setLiveTurn(null);
              setStreamError(null);
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New Conversation
          </button>

          <div className="divide-y divide-slate-100">
            {conversationsQuery.isLoading ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Loading conversations...
              </p>
            ) : conversations.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No conversations yet. Ask a starter question to begin!
              </p>
            ) : (
              conversations.map((conv) => {
                const active = conv.id === selectedConversationId;
                return (
                  <div
                    key={conv.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 transition-colors",
                      active ? "bg-emerald-50" : "hover:bg-slate-50",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedConversationId(conv.id);
                        setLiveTurn(null);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {conv.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDateTime(conv.updated_at)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedConversationId === conv.id) {
                          setSelectedConversationId(null);
                        }
                        void deleteConversationMutation.mutateAsync(conv.id);
                      }}
                      aria-label={`Delete conversation ${conv.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="flex min-h-[34rem] flex-col rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8 xl:col-span-9">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {!selectedConversationId && !liveTurn && (
              <div className="space-y-4 py-6">
                <div className="flex flex-col items-center text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <Sparkles className="h-6 w-6" />
                  </span>
                  <h2 className="mt-3 text-base font-semibold text-slate-900">
                    Ask About Your Grocery &amp; Household Data
                  </h2>
                  <p className="mt-1 max-w-lg text-xs text-slate-500">
                    Every number comes from deterministic SQL tools. Write
                    proposals always require your explicit confirmation before
                    saving.
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {STARTER_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendMessage(q)}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-emerald-400 hover:bg-emerald-50/40"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {conversationDetailQuery.isLoading && selectedConversationId && (
              <LoadingState label="Loading messages..." />
            )}

            {persistedMessages.map((msg) => {
              const isUser = msg.role === "user";
              const actions = extractPersistedActions(msg);
              const sourceIds = extractPersistedSourceIds(msg);

              return (
                <div key={msg.id} className="space-y-2.5">
                  <div
                    className={cn(
                      "flex items-start gap-3",
                      isUser ? "justify-end" : "justify-start",
                    )}
                  >
                    {!isUser && (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <Bot className="h-4 w-4" />
                      </span>
                    )}
                    <div
                      className={cn(
                        "max-w-2xl rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap",
                        isUser
                          ? "bg-emerald-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-900",
                      )}
                    >
                      <p>{msg.content}</p>

                      {sourceIds.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2">
                          <Database className="h-3 w-3 text-slate-400" />
                          <span className="text-[11px] text-slate-500">
                            Sources:
                          </span>
                          {sourceIds.slice(0, 6).map((sid) => (
                            <StatusBadge key={sid} variant="neutral">
                              {sid.slice(0, 8)}
                            </StatusBadge>
                          ))}
                        </div>
                      )}
                    </div>
                    {isUser && (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                        <User className="h-4 w-4" />
                      </span>
                    )}
                  </div>

                  {actions.map((act) => (
                    <div key={act.action_id} className="pl-11">
                      <ActionConfirmationCard action={act} />
                    </div>
                  ))}
                </div>
              );
            })}

            {/* Live Streaming Turn */}
            {liveTurn && (
              <div className="space-y-3">
                <div className="flex items-start justify-end gap-3">
                  <div className="max-w-2xl rounded-2xl bg-emerald-600 px-4 py-3 text-sm text-white">
                    {liveTurn.userMessage}
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                    <User className="h-4 w-4" />
                  </span>
                </div>

                {liveTurn.statusLabel && (
                  <div
                    role="status"
                    className="ml-11 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-medium text-emerald-800"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    <Wrench className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{liveTurn.statusLabel}</span>
                  </div>
                )}

                {liveTurn.pendingActions.map((act) => (
                  <div key={act.action_id} className="pl-11">
                    <ActionConfirmationCard action={act} />
                  </div>
                ))}

                {liveTurn.assistantContent && (
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Bot className="h-4 w-4" />
                    </span>
                    <div className="max-w-2xl rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm whitespace-pre-wrap text-slate-900">
                      <p>{liveTurn.assistantContent}</p>
                      {liveTurn.sourceIds.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2">
                          <Database className="h-3 w-3 text-slate-400" />
                          <span className="text-[11px] text-slate-500">
                            Sources:
                          </span>
                          {liveTurn.sourceIds.map((sid) => (
                            <StatusBadge key={sid} variant="neutral">
                              {sid.slice(0, 8)}
                            </StatusBadge>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {streamError !== null && (
              <div className="space-y-2">
                <ErrorBanner title="Assistant chat error" error={streamError} />
                {lastFailedPrompt && !isStreaming && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedPrompt)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Chat Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 border-t border-slate-200 p-4"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={isStreaming}
              placeholder="Ask about spending, compare regular prices, or request a budget/shopping list..."
              aria-label="Chat message"
              className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={stopStreaming}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
