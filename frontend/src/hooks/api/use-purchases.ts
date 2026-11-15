"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient } from "@/lib/api-client";
import type {
  Purchase,
  PurchaseCreateRequest,
  PurchaseItem,
  PurchaseItemCreateInput,
  PurchaseItemUpdateRequest,
  PurchasesQueryParams,
  PurchaseUpdateRequest,
} from "@/types/api";

export function usePurchases(params?: PurchasesQueryParams) {
  return useQuery({
    queryKey: queryKeys.purchases(params),
    queryFn: () =>
      apiClient.get<Purchase[]>("/purchases", {
        params: {
          date_from: params?.date_from || undefined,
          date_to: params?.date_to || undefined,
          store_id: params?.store_id || undefined,
          category_id: params?.category_id || undefined,
          product_id: params?.product_id || undefined,
          currency: params?.currency || undefined,
          q: params?.q || undefined,
        },
      }),
  });
}

export function usePurchase(purchaseId: string | null) {
  return useQuery({
    queryKey: queryKeys.purchaseDetail(purchaseId ?? ""),
    queryFn: () => apiClient.get<Purchase>(`/purchases/${purchaseId}`),
    enabled: Boolean(purchaseId),
  });
}

export function usePurchaseItems(purchaseId: string | null) {
  return useQuery({
    queryKey: queryKeys.purchaseItems(purchaseId ?? ""),
    queryFn: () =>
      apiClient.get<PurchaseItem[]>(`/purchases/${purchaseId}/items`),
    enabled: Boolean(purchaseId),
  });
}

function invalidatePurchaseRelatedQueries(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  queryClient.invalidateQueries({ queryKey: ["purchases"] });
  queryClient.invalidateQueries({ queryKey: ["analytics"] });
  queryClient.invalidateQueries({ queryKey: ["budgets"] });
  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  queryClient.invalidateQueries({ queryKey: ["products"] });
}

export function useCreatePurchase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: PurchaseCreateRequest) =>
      apiClient.post<Purchase>("/purchases", payload),
    onSuccess: () => {
      invalidatePurchaseRelatedQueries(queryClient);
    },
  });
}

export function useUpdatePurchase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: PurchaseUpdateRequest;
    }) => apiClient.patch<Purchase>(`/purchases/${id}`, payload),
    onSuccess: () => {
      invalidatePurchaseRelatedQueries(queryClient);
    },
  });
}

export function useDeletePurchase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/purchases/${id}`),
    onSuccess: () => {
      invalidatePurchaseRelatedQueries(queryClient);
    },
  });
}

export function useAddPurchaseItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      purchaseId,
      payload,
    }: {
      purchaseId: string;
      payload: PurchaseItemCreateInput;
    }) => apiClient.post<PurchaseItem>(`/purchases/${purchaseId}/items`, payload),
    onSuccess: () => {
      invalidatePurchaseRelatedQueries(queryClient);
    },
  });
}

export function useUpdatePurchaseItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      payload,
    }: {
      itemId: string;
      payload: PurchaseItemUpdateRequest;
    }) => apiClient.patch<PurchaseItem>(`/purchase-items/${itemId}`, payload),
    onSuccess: () => {
      invalidatePurchaseRelatedQueries(queryClient);
    },
  });
}

export function useDeletePurchaseItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      apiClient.delete(`/purchase-items/${itemId}`),
    onSuccess: () => {
      invalidatePurchaseRelatedQueries(queryClient);
    },
  });
}
