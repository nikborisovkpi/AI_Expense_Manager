"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient } from "@/lib/api-client";
import type {
  CategorySpendingRow,
  CurrencyCode,
  CurrencySpendingSummary,
  DashboardInsightResponse,
  HouseholdSpendingResponse,
  MonthlyTrendPoint,
  PriceChangeRow,
  StoreSpendingRow,
  TopProductRow,
} from "@/types/api";

export function useAnalyticsSummary(currency: CurrencyCode) {
  return useQuery({
    queryKey: queryKeys.analyticsSummary(currency),
    queryFn: () =>
      apiClient.get<CurrencySpendingSummary[]>("/analytics/summary", {
        params: { currency },
      }),
  });
}

export function useAnalyticsCategories(currency: CurrencyCode) {
  return useQuery({
    queryKey: queryKeys.analyticsCategories(currency),
    queryFn: () =>
      apiClient.get<CategorySpendingRow[]>("/analytics/categories", {
        params: { currency },
      }),
  });
}

export function useHouseholdSpending(currency: CurrencyCode) {
  return useQuery({
    queryKey: queryKeys.analyticsHousehold(currency),
    queryFn: () =>
      apiClient.get<HouseholdSpendingResponse>(
        "/analytics/household-spending",
        {
          params: { currency },
        },
      ),
  });
}

export function useAnalyticsStores(currency: CurrencyCode) {
  return useQuery({
    queryKey: queryKeys.analyticsStores(currency),
    queryFn: () =>
      apiClient.get<StoreSpendingRow[]>("/analytics/stores", {
        params: { currency },
      }),
  });
}

export function useAnalyticsTrends(currency: CurrencyCode, months = 6) {
  return useQuery({
    queryKey: queryKeys.analyticsTrends(currency, months),
    queryFn: () =>
      apiClient.get<MonthlyTrendPoint[]>("/analytics/trends", {
        params: { currency, months },
      }),
  });
}

export function useTopProducts(
  currency: CurrencyCode,
  sortBy: "spending" | "frequency" = "spending",
) {
  return useQuery({
    queryKey: queryKeys.analyticsTopProducts(currency, sortBy),
    queryFn: () =>
      apiClient.get<TopProductRow[]>("/analytics/top-products", {
        params: { currency, sort_by: sortBy },
      }),
  });
}

export function usePriceChanges(currency: CurrencyCode) {
  return useQuery({
    queryKey: queryKeys.analyticsPriceChanges(currency),
    queryFn: () =>
      apiClient.get<PriceChangeRow[]>("/analytics/price-changes", {
        params: { currency },
      }),
  });
}

/**
 * Strictly read-only lookup of cached insights (`GET /dashboard/insights?currency=...`).
 * Never triggers LLM calls on page load.
 */
export function useDashboardInsights(currency: CurrencyCode) {
  return useQuery({
    queryKey: queryKeys.dashboardInsights(currency),
    queryFn: () =>
      apiClient.get<DashboardInsightResponse>("/dashboard/insights", {
        params: { currency },
      }),
  });
}
