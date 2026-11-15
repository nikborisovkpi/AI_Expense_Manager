"use client";

import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Info,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState, StatusBadge } from "@/components/ui/status-states";
import {
  formatCurrency,
  formatDate,
  formatUnitPrice,
  toNumber,
} from "@/lib/formatters";
import type { ProductStoreComparisonResponse } from "@/types/api";

export interface StoreComparisonViewProps {
  comparison: ProductStoreComparisonResponse;
}

export function StoreComparisonView({ comparison }: StoreComparisonViewProps) {
  const {
    product_name,
    currency,
    standard_unit,
    group_by,
    is_sufficient,
    insufficiency_reason,
    cheapest_regular_group,
    stores,
  } = comparison;

  const chartData = stores.map((row) => ({
    store: row.display_name,
    latestRegular: toNumber(
      row.latest_regular_standard_price ?? row.latest_regular_unit_price,
    ),
    avgRegular: toNumber(
      row.avg_regular_standard_price ?? row.latest_regular_unit_price,
    ),
  }));

  const isCheapestRow = (row: (typeof stores)[number]) => {
    if (!cheapest_regular_group) return false;
    return (
      row.group_key === cheapest_regular_group ||
      row.group_slug === cheapest_regular_group ||
      row.display_name === cheapest_regular_group
    );
  };

  return (
    <div className="space-y-5">
      {/* Mandatory Regular-Price Policy Banner */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-sm text-sky-950"
      >
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
        <div>
          <p className="font-semibold">
            Original Pre-Discount Regular Price Comparison ({currency}/
            {standard_unit})
          </p>
          <p className="mt-0.5 text-xs text-sky-900">
            Store comparison uses{" "}
            <strong>original regular price without discounts</strong> normalized
            per <code className="font-mono">{standard_unit}</code> (
            <code className="font-mono">
              {currency}/{standard_unit}
            </code>
            ), whereas Dashboard spending analytics and Budgets reflect{" "}
            <strong>final net effective spending</strong> after discounts, taxes,
            SGR deposits, and rounding.
          </p>
        </div>
      </div>

      {/* Data Sufficiency Banner */}
      {is_sufficient ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-950">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">
              Sufficient observations across{" "}
              {group_by === "chain" ? "supermarket chains" : "store branches"}{" "}
              for <strong>{product_name}</strong>.
            </span>
          </div>
          {cheapest_regular_group && (
            <StatusBadge variant="success">
              <Award className="h-3.5 w-3.5" />
              Cheapest regular price: {cheapest_regular_group}
            </StatusBadge>
          )}
        </div>
      ) : (
        <div
          role="alert"
          data-testid="insufficient-data-banner"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Insufficient Data for Full Store Comparison</p>
            <p className="mt-0.5 text-xs text-amber-900">
              {insufficiency_reason ??
                "More confirmed receipt observations across multiple stores are needed for a reliable regular-price comparison."}
            </p>
          </div>
        </div>
      )}

      {stores.length === 0 ? (
        <EmptyState
          title="No regular price observations yet"
          description={`No confirmed purchases in ${currency} were found for ${product_name}.`}
        />
      ) : (
        <>
          {/* Comparison Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">
                      {group_by === "chain" ? "Store Chain" : "Store Branch"}
                    </th>
                    <th className="px-4 py-3">
                      Latest Regular ({currency}/{standard_unit})
                    </th>
                    <th className="px-4 py-3">
                      Avg Regular ({currency}/{standard_unit})
                    </th>
                    <th className="px-4 py-3">Min / Max Regular</th>
                    <th className="px-4 py-3">Pack Regular Price</th>
                    <th className="px-4 py-3">Observations</th>
                    <th className="px-4 py-3">Latest Observed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stores.map((row) => {
                    const cheapest = isCheapestRow(row);
                    return (
                      <tr
                        key={row.group_key}
                        className={cheapest ? "bg-emerald-50/40" : "hover:bg-slate-50"}
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{row.display_name}</span>
                            {cheapest && (
                              <StatusBadge variant="success">
                                Best Regular Price
                              </StatusBadge>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {formatUnitPrice(
                            row.latest_regular_standard_price,
                            currency,
                            standard_unit,
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {formatUnitPrice(
                            row.avg_regular_standard_price,
                            currency,
                            standard_unit,
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {formatUnitPrice(
                            row.min_regular_standard_price,
                            currency,
                            standard_unit,
                          )}{" "}
                          –{" "}
                          {formatUnitPrice(
                            row.max_regular_standard_price,
                            currency,
                            standard_unit,
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {formatCurrency(row.latest_regular_unit_price, currency)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {row.observation_count}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatDate(row.latest_observed_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recharts Bar Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              Regular Base Price by{" "}
              {group_by === "chain" ? "Chain" : "Branch"} ({currency}/
              {standard_unit})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Comparing latest vs. average pre-discount regular standard price
            </p>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="store" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val) =>
                      `${formatCurrency(Number(val), currency)}/${standard_unit}`
                    }
                  />
                  <Legend />
                  <Bar
                    dataKey="latestRegular"
                    name={`Latest Regular (${currency}/${standard_unit})`}
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="avgRegular"
                    name={`Avg Regular (${currency}/${standard_unit})`}
                    fill="#0284c7"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
