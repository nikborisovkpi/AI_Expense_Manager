"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient } from "@/lib/api-client";
import type {
  Budget,
  BudgetCreateRequest,
  BudgetStatus,
  BudgetUpdateRequest,
} from "@/types/api";

export function useBudgets() {
  return useQuery({
    queryKey: queryKeys.budgets,
    queryFn: () => apiClient.get<Budget[]>("/budgets"),
  });
}

export function useBudgetsStatus() {
  return useQuery({
    queryKey: queryKeys.budgetsStatus,
    queryFn: () => apiClient.get<BudgetStatus[]>("/budgets/status"),
  });
}

export function useCreateBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: BudgetCreateRequest) =>
      apiClient.post<Budget>("/budgets", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
    },
  });
}

export function useUpdateBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: BudgetUpdateRequest;
    }) => apiClient.patch<Budget>(`/budgets/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
    },
  });
}

export function useDeleteBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/budgets/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
    },
  });
}
