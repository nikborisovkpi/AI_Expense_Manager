"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient, buildApiUrl } from "@/lib/api-client";
import type {
  EditableReceiptDraft,
  Purchase,
  ReceiptConfirmRequest,
  ReceiptResult,
  ReceiptStatusResponse,
  ReceiptSummary,
} from "@/types/api";

const ACTIVE_RECEIPT_STATUSES = new Set(["queued", "processing"]);

export function getReceiptFileUrl(receiptId: string): string {
  return buildApiUrl(`/receipts/${receiptId}/file`);
}

export function useReceipts(statusFilter?: string, enablePolling = true) {
  return useQuery({
    queryKey: queryKeys.receipts(statusFilter),
    queryFn: () =>
      apiClient.get<ReceiptSummary[]>("/receipts", {
        params: { status: statusFilter || undefined },
      }),
    refetchInterval: enablePolling
      ? (query) => {
          const rows = query.state.data;
          if (
            Array.isArray(rows) &&
            rows.some((r) => ACTIVE_RECEIPT_STATUSES.has(r.status))
          ) {
            return 2500;
          }
          return false;
        }
      : false,
  });
}

export function useReceiptStatus(receiptId: string | null, enablePolling = true) {
  return useQuery({
    queryKey: queryKeys.receiptStatus(receiptId ?? ""),
    queryFn: () =>
      apiClient.get<ReceiptStatusResponse>(`/receipts/${receiptId}/status`),
    enabled: Boolean(receiptId),
    refetchInterval: enablePolling
      ? (query) => {
          const st = query.state.data?.status;
          return st && ACTIVE_RECEIPT_STATUSES.has(st) ? 2000 : false;
        }
      : false,
  });
}

export function useReceiptResult(receiptId: string | null) {
  return useQuery({
    queryKey: queryKeys.receiptResult(receiptId ?? ""),
    queryFn: () =>
      apiClient.get<ReceiptResult>(`/receipts/${receiptId}/result`),
    enabled: Boolean(receiptId),
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      return st && ACTIVE_RECEIPT_STATUSES.has(st) ? 2500 : false;
    },
  });
}

export function useUploadReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return apiClient.post<ReceiptSummary>("/receipts/upload", formData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
    },
  });
}

export function useSaveReceiptDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      receiptId,
      draft,
    }: {
      receiptId: string;
      draft: EditableReceiptDraft;
    }) => apiClient.patch<ReceiptResult>(`/receipts/${receiptId}/draft`, draft),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.receiptResult(updated.id), updated);
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
    },
  });
}

export function useConfirmReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      receiptId,
      payload,
    }: {
      receiptId: string;
      payload: ReceiptConfirmRequest;
    }) =>
      apiClient.post<Purchase>(`/receipts/${receiptId}/confirm`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["product-aliases"] });
      queryClient.invalidateQueries({ queryKey: ["stores"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useRetryReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (receiptId: string) =>
      apiClient.post<ReceiptStatusResponse>(`/receipts/${receiptId}/retry`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
    },
  });
}

export function useCancelReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (receiptId: string) =>
      apiClient.post<ReceiptStatusResponse>(`/receipts/${receiptId}/cancel`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
    },
  });
}

export function useDeleteReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (receiptId: string) =>
      apiClient.delete(`/receipts/${receiptId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
    },
  });
}
