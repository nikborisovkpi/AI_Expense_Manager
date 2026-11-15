"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient } from "@/lib/api-client";
import type {
  Category,
  CategoryCreateRequest,
  CategoryTreeNode,
  CategoryUpdateRequest,
  CurrencyCode,
  Product,
  ProductAlias,
  ProductCreateRequest,
  ProductPriceHistoryResponse,
  ProductStoreComparisonResponse,
  ProductsQueryParams,
  ProductUpdateRequest,
  Store,
  StoreChain,
  StoreCreateRequest,
  StoreUpdateRequest,
} from "@/types/api";

// Categories
export function useCategories(includeInactive = false) {
  return useQuery({
    queryKey: queryKeys.categories(includeInactive),
    queryFn: () =>
      apiClient.get<Category[]>("/categories", {
        params: { include_inactive: includeInactive },
      }),
  });
}

export function useCategoriesTree() {
  return useQuery({
    queryKey: queryKeys.categoriesTree,
    queryFn: () => apiClient.get<CategoryTreeNode[]>("/categories/tree"),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CategoryCreateRequest) =>
      apiClient.post<Category>("/categories", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: CategoryUpdateRequest;
    }) => apiClient.patch<Category>(`/categories/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<Category>(`/categories/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

// Store Chains & Stores
export function useStoreChains() {
  return useQuery({
    queryKey: queryKeys.storeChains,
    queryFn: () => apiClient.get<StoreChain[]>("/store-chains"),
  });
}

export function useStores(includeInactive = false) {
  return useQuery({
    queryKey: queryKeys.stores(includeInactive),
    queryFn: () =>
      apiClient.get<Store[]>("/stores", {
        params: { include_inactive: includeInactive },
      }),
  });
}

export function useCreateStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: StoreCreateRequest) =>
      apiClient.post<Store>("/stores", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stores"] });
    },
  });
}

export function useUpdateStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: StoreUpdateRequest }) =>
      apiClient.patch<Store>(`/stores/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stores"] });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}

export function useDeleteStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<Store>(`/stores/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stores"] });
    },
  });
}

// Products
export function useProducts(params?: ProductsQueryParams) {
  return useQuery({
    queryKey: queryKeys.products(params),
    queryFn: () =>
      apiClient.get<Product[]>("/products", {
        params: {
          q: params?.q || undefined,
          category_id: params?.category_id || undefined,
          store_id: params?.store_id || undefined,
          product_type: params?.product_type || undefined,
          include_inactive: params?.include_inactive ?? undefined,
        },
      }),
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProductCreateRequest) =>
      apiClient.post<Product>("/products", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: ProductUpdateRequest;
    }) => apiClient.patch<Product>(`/products/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<Product>(`/products/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}

export function useProductPriceHistory(
  productId: string | null,
  currency: CurrencyCode,
) {
  return useQuery({
    queryKey: queryKeys.productPriceHistory(productId ?? "", currency),
    queryFn: () =>
      apiClient.get<ProductPriceHistoryResponse>(
        `/products/${productId}/price-history`,
        { params: { currency } },
      ),
    enabled: Boolean(productId),
  });
}

export function useProductStoreComparison(
  productId: string | null,
  currency: CurrencyCode,
  groupBy: "chain" | "branch" = "chain",
) {
  return useQuery({
    queryKey: queryKeys.productStoreComparison(
      productId ?? "",
      currency,
      groupBy,
    ),
    queryFn: () =>
      apiClient.get<ProductStoreComparisonResponse>(
        `/products/${productId}/store-comparison`,
        {
          params: { currency, group_by: groupBy },
        },
      ),
    enabled: Boolean(productId),
  });
}

// Product Aliases
export function useProductAliases(confirmationStatus?: string) {
  return useQuery({
    queryKey: queryKeys.productAliases(confirmationStatus),
    queryFn: () =>
      apiClient.get<ProductAlias[]>("/product-aliases", {
        params: { confirmation_status: confirmationStatus || undefined },
      }),
  });
}

export function useConfirmProductAlias() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post<ProductAlias>(`/product-aliases/${id}/confirm`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["product-aliases"] });
    },
  });
}

export function useRejectProductAlias() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post<ProductAlias>(`/product-aliases/${id}/reject`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["product-aliases"] });
    },
  });
}
