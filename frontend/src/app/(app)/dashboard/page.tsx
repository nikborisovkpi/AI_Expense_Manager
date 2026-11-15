"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Home,
  Info,
  Receipt,
  ShoppingBasket,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CurrencySelector } from "@/components/ui/currency-selector";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useActiveCurrency,
  useAnalyticsCategories,
  useAnalyticsStores,
  useAnalyticsSummary,
  useAnalyticsTrends,
  useBudgetsStatus,
  useDashboardInsights,
  useHouseholdSpending,
  usePriceChanges,
  useReceipts,
  useTopProducts,
} from "@/hooks/api";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  toNumber,
} from "@/lib/formatters";

const CHART_COLORS = [
  "#059669",
  "#0284c7",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#0d9488",
];

export default function DashboardPage() {
  const { currency, preferredCurrency, setCurrency } = useActiveCurrency();
  const [topSortBy, setTopSortBy] = useState<"spending" | "frequency">(
    "spending",
  );

  const summaryQuery = useAnalyticsSummary(currency);
  const categoriesQuery = useAnalyticsCategories(currency);
  const householdQuery = useHouseholdSpending(currency);
  const storesQuery = useAnalyticsStores(currency);
  const trendsQuery = useAnalyticsTrends(currency, 6);
  const topProductsQuery = useTopProducts(currency, topSortBy);
  const priceChangesQuery = usePriceChanges(currency);
  const budgetsStatusQuery = useBudgetsStatus();
  const receiptsQuery = useReceipts(undefined, false);
  const insightsQuery = useDashboardInsights(currency);

  const summary = summaryQuery.data?.find((s) => s.currency === currency) ?? {
    currency,
    total_spending: 0,
    food_spending: 0,
    household_spending: 0,
    purchase_count: 0,
    average_purchase_value: 0,
  };

  // Never mix currencies: filter budget status strictly to active currency
  const currencyBudgets = (budgetsStatusQuery.data ?? []).filter(
    (b) => b.currency === currency,
  );

  const trendChartData = (trendsQuery.data ?? []).map((pt) => ({
    month: pt.month,
    food: toNumber(pt.food_spending),
    household: toNumber(pt.household_spending),
    total: toNumber(pt.total_spending),
  }));

  const categoryChartData = (categoriesQuery.data ?? [])
    .slice(0, 6)
    .map((row) => ({
      name: row.category_name,
      value: toNumber(row.total_spending),
      share: toNumber(row.share_pct),
    }));

  const storeChartData = (storesQuery.data ?? []).slice(0, 6).map((row) => ({
    name: row.store_display_name,
    spending: toNumber(row.total_spending),
    trips: row.purchase_count,
  }));

  const recentReceipts = (receiptsQuery.data ?? []).slice(0, 5);
  const insightHighlights = Array.isArray(insightsQuery.data?.content?.highlights)
    ? (insightsQuery.data?.content.highlights as string[])
    : [];

  return (
    <div className="space-y-6">
      {/* Header + Currency Selector */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Grocery &amp; household analytics in{" "}
            <span className="font-semibold text-slate-900">{currency}</span>{" "}
            (single-currency view — currencies are never mixed).
          </p>
        </div>
        <CurrencySelector
          value={currency}
          preferredCurrency={preferredCurrency}
          onChange={setCurrency}
        />
      </div>

      {/* Pricing Policy Clarity Note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <p>
          <strong>Net Effective Spending Policy:</strong> Dashboard totals and
          budgets reflect <strong>final net effective spending</strong> after
          item discounts, taxes, SGR container deposits, and receipt rounding.
          For pre-discount base prices per kg/l, visit{" "}
          <Link
            href="/price-comparison"
            className="font-semibold underline hover:text-emerald-700"
          >
            Price Comparison
          </Link>
          .
        </p>
      </div>

      {summaryQuery.error && <ErrorBanner error={summaryQuery.error} />}

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Total Spending
            </p>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(summary.total_spending, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {summary.purchase_count} confirmed purchases
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Food &amp; Beverages
            </p>
            <ShoppingBasket className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(summary.food_spending, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Macro group: food consumables
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Household Goods
            </p>
            <Home className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(
              householdQuery.data?.total_household_spending ??
                summary.household_spending,
              currency,
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {householdQuery.data?.categories.length ?? 0} active household
            categories
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Avg Purchase Value
            </p>
            <TrendingUp className="h-4 w-4 text-violet-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(summary.average_purchase_value, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Net basket average ({currency})
          </p>
        </div>
      </div>

      {/* Cached AI Shopping Insights Card (Strictly GET /dashboard/insights) */}
      <div className="rounded-xl border border-violet-200 bg-gradient-to-r from-violet-50/80 via-white to-emerald-50/50 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Cached Shopping Insights ({currency})
              </h2>
              <p className="text-xs text-slate-500">
                Instant read-only cache · Zero LLM calls on page load
              </p>
            </div>
          </div>
          {insightsQuery.data && (
            <div className="flex items-center gap-2">
              <StatusBadge
                variant={
                  insightsQuery.data.status === "ready" ? "success" : "warning"
                }
              >
                {insightsQuery.data.status}
              </StatusBadge>
              {insightsQuery.data.generated_at && (
                <span className="text-xs text-slate-500">
                  Updated {formatDateTime(insightsQuery.data.generated_at)}
                </span>
              )}
            </div>
          )}
        </div>

        {insightsQuery.isLoading ? (
          <p className="mt-3 text-xs text-slate-500">
            Loading cached insights...
          </p>
        ) : insightHighlights.length > 0 ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {insightHighlights.map((line, i) => (
              <li
                key={i}
                className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-white/90 px-3 py-2 text-xs text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-slate-600">
            Confirm supermarket purchases in {currency} to populate cached
            insights.
          </p>
        )}
      </div>

      {/* Charts Row: Monthly Trends + Category / Store Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <h2 className="text-sm font-semibold text-slate-900">
            6-Month Spending Trend ({currency})
          </h2>
          <p className="text-xs text-slate-500">
            Monthly Food &amp; Beverages vs. Household Goods net spending
          </p>

          {trendsQuery.isLoading ? (
            <LoadingState className="mt-4 border-0" />
          ) : trendChartData.length === 0 ? (
            <EmptyState
              className="mt-4"
              title="No monthly trend data yet"
              description="Confirmed purchases will appear in your 6-month trend chart."
            />
          ) : (
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val), currency)}
                  />
                  <Legend />
                  <Bar
                    dataKey="food"
                    name="Food & Beverages"
                    stackId="a"
                    fill="#059669"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="household"
                    name="Household Goods"
                    stackId="a"
                    fill="#0284c7"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Spending by Category ({currency})
          </h2>
          <p className="text-xs text-slate-500">
            Top category shares across confirmed items
          </p>

          {categoriesQuery.isLoading ? (
            <LoadingState className="mt-4 border-0" />
          ) : categoryChartData.length === 0 ? (
            <EmptyState
              className="mt-4"
              title="No category spending yet"
              description={`No ${currency} category items recorded yet.`}
            />
          ) : (
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={85}
                    label={({ name }) => name}
                  >
                    {categoryChartData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val), currency)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Store Spending + Budgets Progress */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Spending by Store ({currency})
          </h2>
          <p className="text-xs text-slate-500">
            Net checkout totals grouped by supermarket store
          </p>
          {storeChartData.length === 0 ? (
            <EmptyState
              className="mt-4"
              title="No store spending recorded"
              description={`Log or scan receipts in ${currency} to compare store spend.`}
            />
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={storeChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 12 }}
                  />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val), currency)}
                  />
                  <Bar
                    dataKey="spending"
                    name={`Spending (${currency})`}
                    fill="#0d9488"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Active Budgets ({currency})
              </h2>
              <p className="text-xs text-slate-500">
                Progress &amp; threshold alerts for {currency} budgets
              </p>
            </div>
            <Link
              href="/budgets"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Manage budgets
            </Link>
          </div>

          {currencyBudgets.length === 0 ? (
            <EmptyState
              className="mt-4"
              title={`No ${currency} budgets configured`}
              description="Create overall, category, or store budgets to track monthly limits."
            />
          ) : (
            <div className="mt-4 space-y-3.5">
              {currencyBudgets.map((b) => {
                const pct = Math.min(100, Math.max(0, toNumber(b.utilization_pct)));
                const barColor = b.is_exceeded
                  ? "bg-rose-600"
                  : b.is_alert
                    ? "bg-amber-500"
                    : "bg-emerald-600";
                const label =
                  b.name ||
                  b.category_name ||
                  b.store_display_name ||
                  "Overall Monthly Budget";

                return (
                  <div
                    key={b.budget_id}
                    className="rounded-lg border border-slate-200 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {label}
                      </span>
                      <div className="flex items-center gap-2">
                        {b.is_exceeded ? (
                          <StatusBadge variant="danger">
                            <AlertTriangle className="h-3 w-3" />
                            Exceeded
                          </StatusBadge>
                        ) : b.is_alert ? (
                          <StatusBadge variant="warning">
                            <AlertTriangle className="h-3 w-3" />
                            Alert ({toNumber(b.utilization_pct).toFixed(0)}%)
                          </StatusBadge>
                        ) : (
                          <StatusBadge variant="success">
                            {toNumber(b.utilization_pct).toFixed(0)}%
                          </StatusBadge>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full transition-all ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                      <span>
                        Spent: {formatCurrency(b.spent, b.currency)} /{" "}
                        {formatCurrency(b.limit_amount, b.currency)}
                      </span>
                      <span>
                        Remaining: {formatCurrency(b.remaining, b.currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Top Products, Price Changes, Recent Receipts */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Top Products */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Top Products ({currency})
            </h2>
            <div className="inline-flex rounded-md border border-slate-200 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTopSortBy("spending")}
                className={`rounded px-2 py-0.5 font-medium ${
                  topSortBy === "spending"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600"
                }`}
              >
                Spend
              </button>
              <button
                type="button"
                onClick={() => setTopSortBy("frequency")}
                className={`rounded px-2 py-0.5 font-medium ${
                  topSortBy === "frequency"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600"
                }`}
              >
                Trips
              </button>
            </div>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {(topProductsQuery.data ?? []).slice(0, 6).map((prod, idx) => (
              <div
                key={`${prod.product_id ?? prod.product_name}-${idx}`}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate font-medium text-slate-900">
                    {prod.product_name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {prod.purchase_count} trips · Qty{" "}
                    {toNumber(prod.total_quantity)}
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-slate-900">
                  {formatCurrency(prod.total_spending, currency)}
                </span>
              </div>
            ))}
            {(topProductsQuery.data ?? []).length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">
                No top products recorded yet.
              </p>
            )}
          </div>
        </div>

        {/* Regular Price Changes */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            Regular Price Changes ({currency})
          </h2>
          <p className="text-xs text-slate-500">
            Pre-discount unit price movements
          </p>

          <div className="mt-3 divide-y divide-slate-100">
            {(priceChangesQuery.data ?? []).slice(0, 6).map((pm) => {
              const pct = toNumber(pm.pct_change);
              const up = pct > 0;
              return (
                <div
                  key={pm.product_id}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-slate-900">
                      {pm.product_name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatCurrency(pm.previous_regular_price, currency)} →{" "}
                      {formatCurrency(pm.latest_regular_price, currency)}/
                      {pm.standard_unit}
                    </p>
                  </div>
                  <StatusBadge variant={up ? "danger" : "success"}>
                    {up ? (
                      <ArrowUpRight className="h-3 w-3" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" />
                    )}
                    {pct > 0 ? `+${pct}%` : `${pct}%`}
                  </StatusBadge>
                </div>
              );
            })}
            {(priceChangesQuery.data ?? []).length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">
                Need 2+ observations per product to detect price changes.
              </p>
            )}
          </div>
        </div>

        {/* Recently Uploaded Receipts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Receipts
            </h2>
            <Link
              href="/receipts"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Open scanner
            </Link>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {recentReceipts.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2 pr-2">
                  <Receipt className="h-4 w-4 shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {rec.original_filename ?? "Receipt Upload"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatDate(rec.created_at)}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  variant={
                    rec.status === "confirmed"
                      ? "success"
                      : rec.status === "failed"
                        ? "danger"
                        : rec.status === "needs_review" ||
                            rec.status === "extracted"
                          ? "warning"
                          : "info"
                  }
                >
                  {rec.status}
                </StatusBadge>
              </div>
            ))}
            {recentReceipts.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">
                No receipts uploaded yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
