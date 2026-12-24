"use client";

import { AlertTriangle, Info, Pencil, PiggyBank, Plus, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { CurrencySelector } from "@/components/ui/currency-selector";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useActiveCurrency,
  useBudgets,
  useBudgetsStatus,
  useCategories,
  useCreateBudget,
  useDeleteBudget,
  useStores,
  useUpdateBudget,
} from "@/hooks/api";
import { formatCurrency, toNumber } from "@/lib/formatters";
import type { Budget, BudgetPeriod } from "@/types/api";

export default function BudgetsPage() {
  const { currency, preferredCurrency, setCurrency } = useActiveCurrency();
  const formRef = useRef<HTMLFormElement>(null);

  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [scope, setScope] = useState<"overall" | "category" | "store">(
    "overall",
  );
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState<BudgetPeriod>("monthly");
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState("");

  const budgetsQuery = useBudgets();
  const statusQuery = useBudgetsStatus();
  const categoriesQuery = useCategories();
  const storesQuery = useStores();

  const createMutation = useCreateBudget();
  const updateMutation = useUpdateBudget();
  const deleteMutation = useDeleteBudget();

  const isEditing = editingBudget !== null;
  const formCurrency = editingBudget ? editingBudget.currency : currency;
  const isSubmitting = isEditing
    ? updateMutation.isPending
    : createMutation.isPending;

  // Filter strictly to active currency so currencies are never mixed
  const statusRows = (statusQuery.data ?? []).filter(
    (b) => b.currency === currency,
  );

  const resetForm = () => {
    setEditingBudget(null);
    setScope("overall");
    setName("");
    setCategoryId("");
    setStoreId("");
    setAmount("");
    setPeriod("monthly");
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate("");
    createMutation.reset();
    updateMutation.reset();
  };

  const startEdit = (budget: Budget) => {
    createMutation.reset();
    updateMutation.reset();
    setEditingBudget(budget);
    setScope(
      budget.category_id
        ? "category"
        : budget.store_id
          ? "store"
          : "overall",
    );
    setCategoryId(budget.category_id ?? "");
    setStoreId(budget.store_id ?? "");
    setName(budget.name ?? "");
    setAmount(toNumber(budget.amount).toFixed(2));
    setPeriod(budget.period);
    setStartDate(budget.start_date);
    setEndDate(budget.end_date ?? "");
    formRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) return;

    const sharedPayload = {
      name: name.trim() || null,
      category_id: scope === "category" ? categoryId || null : null,
      store_id: scope === "store" ? storeId || null : null,
      amount: Number(amount).toFixed(2),
      period,
      start_date: startDate,
      end_date: period === "custom" && endDate ? endDate : null,
    };

    if (editingBudget) {
      await updateMutation.mutateAsync({
        id: editingBudget.id,
        payload: sharedPayload,
      });
      resetForm();
      return;
    }

    await createMutation.mutateAsync({
      ...sharedPayload,
      currency,
    });

    setName("");
    setAmount("");
  };

  const handleDelete = async (budgetId: string) => {
    await deleteMutation.mutateAsync(budgetId);
    if (editingBudget?.id === budgetId) {
      resetForm();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Budgets
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage overall, category, and store budgets in{" "}
            <span className="font-semibold text-slate-900">{currency}</span>{" "}
            with threshold warnings.
          </p>
        </div>
        <CurrencySelector
          value={currency}
          preferredCurrency={preferredCurrency}
          onChange={setCurrency}
        />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <p>
          Budgets track <strong>final net effective spending</strong> in{" "}
          <strong>{currency}</strong> (after discounts, taxes, SGR container
          deposits, and rounding) within your profile&apos;s local timezone
          window.
        </p>
      </div>

      {/* Create / Edit Budget Form */}
      <form
        ref={formRef}
        onSubmit={(e) => void handleSubmit(e)}
        className={`space-y-4 rounded-xl border bg-white p-5 shadow-xs ${
          isEditing
            ? "border-emerald-300 ring-1 ring-emerald-200"
            : "border-slate-200"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PiggyBank className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              {isEditing
                ? `Edit ${formCurrency} Budget`
                : `Create ${formCurrency} Budget`}
            </h2>
            {isEditing && (
              <StatusBadge variant="neutral">
                Currency locked: {formCurrency}
              </StatusBadge>
            )}
          </div>
          {isEditing && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
        </div>

        {isEditing
          ? updateMutation.error && (
              <ErrorBanner
                title="Could not update budget"
                error={updateMutation.error}
              />
            )
          : createMutation.error && (
              <ErrorBanner
                title="Could not create budget"
                error={createMutation.error}
              />
            )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="budget-scope"
              className="block text-xs font-medium text-slate-700"
            >
              Scope
            </label>
            <select
              id="budget-scope"
              value={scope}
              onChange={(e) => {
                const nextScope = e.target.value as
                  | "overall"
                  | "category"
                  | "store";
                setScope(nextScope);
                if (nextScope !== "category") setCategoryId("");
                if (nextScope !== "store") setStoreId("");
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="overall">Overall Budget</option>
              <option value="category">Category Budget</option>
              <option value="store">Store Budget</option>
            </select>
          </div>

          {scope === "category" && (
            <div>
              <label
                htmlFor="budget-category"
                className="block text-xs font-medium text-slate-700"
              >
                Category *
              </label>
              <select
                id="budget-category"
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">Select category</option>
                {(categoriesQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {scope === "store" && (
            <div>
              <label
                htmlFor="budget-store"
                className="block text-xs font-medium text-slate-700"
              >
                Store *
              </label>
              <select
                id="budget-store"
                required
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">Select store</option>
                {(storesQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.display_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="budget-name"
              className="block text-xs font-medium text-slate-700"
            >
              Custom Label
            </label>
            <input
              id="budget-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional name"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="budget-amount"
              className="block text-xs font-medium text-slate-700"
            >
              Limit Amount ({formCurrency}) *
            </label>
            <input
              id="budget-amount"
              type="number"
              required
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1500.00"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="budget-period"
              className="block text-xs font-medium text-slate-700"
            >
              Period
            </label>
            <select
              id="budget-period"
              value={period}
              onChange={(e) => {
                const nextPeriod = e.target.value as BudgetPeriod;
                setPeriod(nextPeriod);
                if (nextPeriod === "monthly") setEndDate("");
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="monthly">Monthly</option>
              <option value="custom">Custom Window</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="budget-start-date"
              className="block text-xs font-medium text-slate-700"
            >
              Start Date *
            </label>
            <input
              id="budget-start-date"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          {period === "custom" && (
            <div>
              <label
                htmlFor="budget-end-date"
                className="block text-xs font-medium text-slate-700"
              >
                End Date *
              </label>
              <input
                id="budget-end-date"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          {isEditing && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {isEditing ? (
              <>
                <Pencil className="h-3.5 w-3.5" />
                {isSubmitting ? "Saving..." : "Save Changes"}
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                {isSubmitting ? "Creating..." : "Add Budget"}
              </>
            )}
          </button>
        </div>
      </form>

      {/* Budget Utilization Cards */}
      {statusQuery.isLoading || budgetsQuery.isLoading ? (
        <LoadingState label="Loading budget utilization..." />
      ) : statusQuery.error ? (
        <ErrorBanner error={statusQuery.error} />
      ) : statusRows.length === 0 ? (
        <EmptyState
          title={`No ${currency} budgets yet`}
          description={`Create an overall, category, or store budget in ${currency} above.`}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {statusRows.map((b) => {
            const pct = toNumber(b.utilization_pct);
            const clampedPct = Math.min(100, Math.max(0, pct));
            const barColor = b.is_exceeded
              ? "bg-rose-600"
              : b.is_alert
                ? "bg-amber-500"
                : "bg-emerald-600";

            const scopeLabel = b.category_name
              ? `Category: ${b.category_name}`
              : b.store_display_name
                ? `Store: ${b.store_display_name}`
                : "Overall Spending";

            const rawBudget = (budgetsQuery.data ?? []).find(
              (item) => item.id === b.budget_id,
            );
            const isCardEditing = editingBudget?.id === b.budget_id;

            return (
              <div
                key={b.budget_id}
                className={`rounded-xl border bg-white p-5 shadow-xs ${
                  isCardEditing
                    ? "border-emerald-300 ring-1 ring-emerald-200"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900">
                        {b.name || scopeLabel}
                      </h3>
                      <StatusBadge variant="neutral">{scopeLabel}</StatusBadge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {b.period} window: {b.window_start_local} →{" "}
                      {b.window_end_local} ({b.timezone})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {b.is_exceeded ? (
                      <StatusBadge variant="danger">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Exceeded ({pct.toFixed(1)}%)
                      </StatusBadge>
                    ) : b.is_alert ? (
                      <StatusBadge variant="warning">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Warning ({pct.toFixed(1)}%)
                      </StatusBadge>
                    ) : (
                      <StatusBadge variant="success">
                        On Track ({pct.toFixed(1)}%)
                      </StatusBadge>
                    )}

                    <button
                      type="button"
                      disabled={!rawBudget}
                      onClick={() => rawBudget && startEdit(rawBudget)}
                      aria-label={`Edit budget ${b.name || scopeLabel}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDelete(b.budget_id)}
                      aria-label={`Delete budget ${b.name || scopeLabel}`}
                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full transition-all ${barColor}`}
                    style={{ width: `${clampedPct}%` }}
                  />
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">Spent</span>
                    <p className="font-semibold text-slate-900">
                      {formatCurrency(b.spent, b.currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Limit</span>
                    <p className="font-semibold text-slate-900">
                      {formatCurrency(b.limit_amount, b.currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Remaining</span>
                    <p
                      className={`font-semibold ${
                        toNumber(b.remaining) < 0
                          ? "text-rose-700"
                          : "text-emerald-700"
                      }`}
                    >
                      {formatCurrency(b.remaining, b.currency)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
