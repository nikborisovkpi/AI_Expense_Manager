"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient } from "@/lib/api-client";
import type {
  AgentAction,
  AgentActionDecisionRequest,
  ConversationDetail,
  ConversationSummary,
} from "@/types/api";

export function useConversations() {
  return useQuery({
    queryKey: queryKeys.conversations,
    queryFn: () => apiClient.get<ConversationSummary[]>("/agent/conversations"),
  });
}

export function useConversation(conversationId: string | null) {
  return useQuery({
    queryKey: queryKeys.conversationDetail(conversationId ?? ""),
    queryFn: () =>
      apiClient.get<ConversationDetail>(
        `/agent/conversations/${conversationId}`,
      ),
    enabled: Boolean(conversationId),
  });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) =>
      apiClient.delete(`/agent/conversations/${conversationId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent", "conversations"] });
    },
  });
}

export function useApproveAgentAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      actionId,
      payload,
    }: {
      actionId: string;
      payload: AgentActionDecisionRequest;
    }) =>
      apiClient.post<AgentAction>(
        `/agent/actions/${actionId}/approve`,
        payload,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent", "conversations"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["shopping-lists"] });
    },
  });
}

export function useRejectAgentAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      actionId,
      payload,
    }: {
      actionId: string;
      payload: AgentActionDecisionRequest;
    }) =>
      apiClient.post<AgentAction>(
        `/agent/actions/${actionId}/reject`,
        payload,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent", "conversations"] });
    },
  });
}
