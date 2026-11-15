"use client";

import { Building2, Search, Store as StoreIcon } from "lucide-react";
import { useState } from "react";
import { StoreComparisonView } from "@/components/price-comparison/store-comparison-view";
import { CurrencySelector } from "@/components/ui/currency-selector";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "@/components/ui/status-states";
import {
  useActiveCurrency,
  useProducts,
  useProductStoreComparison,
} from "@/hooks/api";
import { toNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default function PriceComparisonPage() {
  const { currency, preferredCurrency, setCurrency } = useActiveCurrency();
  const [searchQ, setSearchQ] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    null,
  );
  const [groupBy, setGroupBy] = useState<"chain" | "branch">("chain");

  const productsQuery = useProducts({ q: searchQ.trim() || undefined });
  const products = productsQuery.data ?? [];
  const activeProductId = selectedProductId ?? products[0]?.id ?? null;

  const comparisonQuery = useProductStoreComparison(
    activeProductId,
    currency,
    groupBy,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Store Price Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare standardized pre-discount regular base prices ({currency}/kg,{" "}
            {currency}/l, or {currency}/piece) across chains and branches.
          </p>
        </div>

        <CurrencySelector
          value={currency}
          preferredCurrency={preferredCurrency}
          onChange={setCurrency}
        />
      </div>

      {/* Controls Bar: Product Selector + Group By Toggle */}
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:grid-cols-12">
        <div className="relative lg:col-span-4">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Filter catalog products..."
            aria-label="Search product to compare"
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
          />
        </div>

        <div className="lg:col-span-5">
          <select
            value={activeProductId ?? ""}
            onChange={(e) => setSelectedProductId(e.target.value || null)}
            aria-label="Select product"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900"
          >
            {products.length === 0 ? (
              <option value="">No products available</option>
            ) : (
              products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.normalized_name} ({toNumber(p.package_size)}{" "}
                  {p.package_unit} · {p.standard_unit})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center justify-end lg:col-span-3">
          <div
            className="inline-flex w-full rounded-lg border border-slate-200 bg-slate-50 p-1 lg:w-auto"
            role="group"
            aria-label="Group comparison by"
          >
            <button
              type="button"
              onClick={() => setGroupBy("chain")}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                groupBy === "chain"
                  ? "bg-white text-emerald-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              <Building2 className="h-3.5 w-3.5" />
              By Chain
            </button>
            <button
              type="button"
              onClick={() => setGroupBy("branch")}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                groupBy === "branch"
                  ? "bg-white text-emerald-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              <StoreIcon className="h-3.5 w-3.5" />
              By Branch
            </button>
          </div>
        </div>
      </div>

      {/* Comparison Content */}
      {!activeProductId ? (
        <EmptyState
          title="Select a product to compare"
          description="Confirm supermarket receipts or add products to compare regular base prices across chains."
        />
      ) : comparisonQuery.isLoading ? (
        <LoadingState label="Computing standardized regular-price comparison..." />
      ) : comparisonQuery.error ? (
        <ErrorBanner error={comparisonQuery.error} />
      ) : comparisonQuery.data ? (
        <StoreComparisonView comparison={comparisonQuery.data} />
      ) : null}
    </div>
  );
}
