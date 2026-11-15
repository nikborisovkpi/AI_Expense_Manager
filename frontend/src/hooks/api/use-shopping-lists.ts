"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient } from "@/lib/api-client";
import type {
  ShoppingList,
  ShoppingListCreateRequest,
  ShoppingListItem,
  ShoppingListItemCreateRequest,
  ShoppingListItemUpdateRequest,
  ShoppingListUpdateRequest,
} from "@/types/api";

export function useShoppingLists() {
  return useQuery({
    queryKey: queryKeys.shoppingLists,
    queryFn: () => apiClient.get<ShoppingList[]>("/shopping-lists"),
  });
}

export function useShoppingList(listId: string | null) {
  return useQuery({
    queryKey: queryKeys.shoppingListDetail(listId ?? ""),
    queryFn: () => apiClient.get<ShoppingList>(`/shopping-lists/${listId}`),
    enabled: Boolean(listId),
  });
}

export function useCreateShoppingList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ShoppingListCreateRequest) =>
      apiClient.post<ShoppingList>("/shopping-lists", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopping-lists"] });
    },
  });
}

export function useUpdateShoppingList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: ShoppingListUpdateRequest;
    }) => apiClient.patch<ShoppingList>(`/shopping-lists/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopping-lists"] });
    },
  });
}

export function useDeleteShoppingList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/shopping-lists/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopping-lists"] });
    },
  });
}

export function useAddShoppingListItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      listId,
      payload,
    }: {
      listId: string;
      payload: ShoppingListItemCreateRequest;
    }) =>
      apiClient.post<ShoppingListItem>(
        `/shopping-lists/${listId}/items`,
        payload,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopping-lists"] });
    },
  });
}

export function useUpdateShoppingListItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      payload,
    }: {
      itemId: string;
      payload: ShoppingListItemUpdateRequest;
    }) =>
      apiClient.patch<ShoppingListItem>(
        `/shopping-list-items/${itemId}`,
        payload,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopping-lists"] });
    },
  });
}

export function useDeleteShoppingListItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      apiClient.delete(`/shopping-list-items/${itemId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopping-lists"] });
    },
  });
}
