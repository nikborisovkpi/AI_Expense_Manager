"use client";

import { Eye, Plus, Receipt, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { ManualPurchaseForm } from "@/components/purchases/manual-purchase-form";
import { PurchaseDetailDrawer } from "@/components/purchases/purchase-detail-drawer";
import { CurrencySelector } from "@/components/ui/currency-selector";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useActiveCurrency,
  useCategories,
  useDeletePurchase,
  useProducts,
  usePurchases,
  useStores,
} from "@/hooks/api";
import { formatCurrency, formatDate, toNumber } from "@/lib/formatters";

export default function PurchasesPage() {
  const { currency, preferredCurrency, setCurrency } = useActiveCurrency();
  const [storeId, setStoreId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [searchText, setSearchText] = useState("");
  const [showManualForm, setShowManualForm] = useState(false);
  const [detailPurchaseId, setDetailPurchaseId] = useState<string | null>(null);

  const storesQuery = useStores();
  const categoriesQuery = useCategories();
  const productsQuery = useProducts();

  const purchasesQuery = usePurchases({
    currency,
    store_id: storeId || undefined,
    category_id: categoryId || undefined,
    date_from: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
    date_to: dateTo ? `${dateTo}T23:59:59Z` : undefined,
    q: searchText.trim() || undefined,
  });

  const deleteMutation = useDeletePurchase();
  const purchases = purchasesQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Purchases
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Search confirmed receipts and manual shopping trips with dual
            regular &amp; effective pricing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CurrencySelector
            value={currency}
            preferredCurrency={preferredCurrency}
            onChange={setCurrency}
          />
          <button
            type="button"
            onClick={() => setShowManualForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Manual Purchase
          </button>
        </div>
      </div>

      {/* Manual Purchase Creation Form */}
      {showManualForm && (
        <ManualPurchaseForm
          defaultCurrency={currency}
          stores={storesQuery.data ?? []}
          categories={categoriesQuery.data ?? []}
          products={productsQuery.data ?? []}
          onClose={() => setShowManualForm(false)}
        />
      )}

      {/* Search & Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search purchase title, item, or notes..."
            aria-label="Search purchases"
            className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-sm"
          />
        </div>

        <select
          value={storeId}
          onChange={(e) => setStoreId(e.target.value)}
          aria-label="Filter by store"
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">All Stores</option>
          {(storesQuery.data ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.display_name}
            </option>
          ))}
        </select>

        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          aria-label="Filter by category"
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">All Categories</option>
          {(categoriesQuery.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Date from"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
          />
          <span className="text-xs text-slate-400">–</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Date to"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Purchases Table */}
      {purchasesQuery.isLoading ? (
        <LoadingState label="Loading purchases..." />
      ) : purchasesQuery.error ? (
        <ErrorBanner error={purchasesQuery.error} />
      ) : purchases.length === 0 ? (
        <EmptyState
          title={`No ${currency} purchases found`}
          description="Confirm a scanned receipt or log a manual purchase above."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Purchase &amp; Store</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Discounts / SGR</th>
                  <th className="px-4 py-3">Net Total</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.title}</p>
                      <p className="text-xs text-slate-500">
                        {p.store_display_name ?? "Unspecified Store"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDate(p.purchase_date)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        variant={p.source === "receipt" ? "info" : "neutral"}
                      >
                        {p.source === "receipt" && (
                          <Receipt className="h-3 w-3" />
                        )}
                        {p.source}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {p.item_count} items
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {toNumber(p.discounts_total) > 0 && (
                        <span className="mr-2 text-amber-700">
                          -{formatCurrency(p.discounts_total, p.currency)}
                        </span>
                      )}
                      {toNumber(p.container_deposit_total) > 0 && (
                        <span className="text-slate-500">
                          +{formatCurrency(p.container_deposit_total, p.currency)} SGR
                        </span>
                      )}
                      {toNumber(p.discounts_total) === 0 &&
                        toNumber(p.container_deposit_total) === 0 &&
                        "—"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatCurrency(p.amount, p.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailPurchaseId(p.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteMutation.mutateAsync(p.id)}
                          aria-label={`Delete purchase ${p.title}`}
                          className="rounded-md border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PurchaseDetailDrawer
        purchaseId={detailPurchaseId}
        onClose={() => setDetailPurchaseId(null)}
      />
    </div>
  );
}
