"use client";

import {
  CheckSquare,
  Info,
  ListChecks,
  Plus,
  Square,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useActiveCurrency,
  useAddShoppingListItem,
  useCreateShoppingList,
  useDeleteShoppingList,
  useDeleteShoppingListItem,
  useProducts,
  useShoppingList,
  useShoppingLists,
  useStores,
  useUpdateShoppingList,
  useUpdateShoppingListItem,
} from "@/hooks/api";
import { formatCurrency, toNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import {
  type CurrencyCode,
  PACKAGE_UNITS,
  type PackageUnit,
  type ShoppingListStatus,
  SUPPORTED_CURRENCIES,
} from "@/types/api";

export default function ShoppingListsPage() {
  const { currency: preferredCurrency } = useActiveCurrency();

  const [selectedListId, setSelectedListId] = useState<string | null>(null);

  // Create list state
  const [listName, setListName] = useState("");
  const [listStoreId, setListStoreId] = useState("");
  const [listCurrency, setListCurrency] = useState<CurrencyCode | null>(null);

  // Add item state
  const [itemName, setItemName] = useState("");
  const [itemProductId, setItemProductId] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemUnit, setItemUnit] = useState<PackageUnit>("piece");
  const [itemEstPrice, setItemEstPrice] = useState("");

  const listsQuery = useShoppingLists();
  const storesQuery = useStores();
  const productsQuery = useProducts();

  const lists = listsQuery.data ?? [];
  const activeListId = selectedListId ?? lists[0]?.id ?? null;
  const activeListDetailQuery = useShoppingList(activeListId);

  const createListMutation = useCreateShoppingList();
  const updateListMutation = useUpdateShoppingList();
  const deleteListMutation = useDeleteShoppingList();

  const addItemMutation = useAddShoppingListItem();
  const updateItemMutation = useUpdateShoppingListItem();
  const deleteItemMutation = useDeleteShoppingListItem();

  const effectiveNewListCurrency = listCurrency ?? preferredCurrency;

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim()) return;
    const created = await createListMutation.mutateAsync({
      name: listName.trim(),
      store_id: listStoreId || null,
      currency: effectiveNewListCurrency,
    });
    setListName("");
    setListStoreId("");
    setSelectedListId(created.id);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeListId || !itemName.trim()) return;
    await addItemMutation.mutateAsync({
      listId: activeListId,
      payload: {
        product_id: itemProductId || null,
        product_name: itemName.trim(),
        quantity: itemQty || "1",
        unit: itemUnit,
        estimated_price: itemEstPrice ? itemEstPrice : null,
      },
    });
    setItemName("");
    setItemProductId("");
    setItemQty("1");
    setItemEstPrice("");
  };

  const activeList =
    activeListDetailQuery.data ??
    lists.find((l) => l.id === activeListId) ??
    null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Shopping Lists
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Plan upcoming supermarket runs with automatic item cost estimates
          derived from historical observations.
        </p>
      </div>

      {/* Create New Shopping List Bar */}
      <form
        onSubmit={(e) => void handleCreateList(e)}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-slate-700">
            New Shopping List Name *
          </label>
          <input
            type="text"
            required
            value={listName}
            onChange={(e) => setListName(e.target.value)}
            placeholder="e.g. Saturday Lidl Groceries"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Target Store (Optional)
          </label>
          <select
            value={listStoreId}
            onChange={(e) => setListStoreId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">Any Store</option>
            {(storesQuery.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.display_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Currency
          </label>
          <select
            value={effectiveNewListCurrency}
            onChange={(e) => setListCurrency(e.target.value as CurrencyCode)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={createListMutation.isPending}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            Create List
          </button>
        </div>
      </form>

      {listsQuery.isLoading ? (
        <LoadingState label="Loading shopping lists..." />
      ) : listsQuery.error ? (
        <ErrorBanner error={listsQuery.error} />
      ) : lists.length === 0 ? (
        <EmptyState
          title="No shopping lists yet"
          description="Create a shopping list above to track items and see estimated basket totals."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Lists Sidebar */}
          <div className="space-y-2.5 lg:col-span-4">
            {lists.map((list) => {
              const selected = list.id === activeListId;
              return (
                <div
                  key={list.id}
                  onClick={() => setSelectedListId(list.id)}
                  className={cn(
                    "cursor-pointer rounded-xl border p-4 transition-colors",
                    selected
                      ? "border-emerald-500 bg-emerald-50/50 shadow-xs"
                      : "border-slate-200 bg-white hover:bg-slate-50",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {list.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {list.store_display_name ?? "Any Store"} ·{" "}
                        {list.items.length} items
                      </p>
                    </div>
                    <StatusBadge
                      variant={
                        list.status === "completed"
                          ? "success"
                          : list.status === "archived"
                            ? "neutral"
                            : "info"
                      }
                    >
                      {list.status}
                    </StatusBadge>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-slate-500">Est. Total:</span>
                    <span className="font-bold text-slate-900">
                      {formatCurrency(list.estimated_total, list.currency)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active List Workspace */}
          <div className="space-y-4 lg:col-span-8">
            {activeList && (
              <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                {/* List Header + Estimated Total Banner */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <ListChecks className="h-5 w-5 text-emerald-600" />
                      <h2 className="text-lg font-bold text-slate-900">
                        {activeList.name}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Store: {activeList.store_display_name ?? "Any Store"} ·
                      Currency: {activeList.currency}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={activeList.status}
                      onChange={(e) =>
                        void updateListMutation.mutateAsync({
                          id: activeList.id,
                          payload: {
                            status: e.target.value as ShoppingListStatus,
                          },
                        })
                      }
                      aria-label="List status"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                    >
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                      <option value="archived">Archived</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedListId(null);
                        void deleteListMutation.mutateAsync(activeList.id);
                      }}
                      aria-label={`Delete list ${activeList.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete List
                    </button>
                  </div>
                </div>

                {/* Clearly Labeled Estimated Total Card */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3">
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    <div>
                      <p className="text-xs font-semibold text-sky-950">
                        Estimated from historical observations
                      </p>
                      <p className="text-[11px] text-sky-800">
                        Calculated from recent confirmed prices in{" "}
                        {activeList.currency} (not a live supermarket quote).
                        {activeList.items_without_estimate_count > 0 &&
                          ` ${activeList.items_without_estimate_count} item(s) lack price history.`}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-medium text-sky-800 uppercase">
                      Estimated Total
                    </span>
                    <p className="text-xl font-bold text-slate-900">
                      {formatCurrency(
                        activeList.estimated_total,
                        activeList.currency,
                      )}
                    </p>
                  </div>
                </div>

                {/* Add Item Form */}
                <form
                  onSubmit={(e) => void handleAddItem(e)}
                  className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2 lg:grid-cols-6"
                >
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600">
                      Item Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="e.g. Greek Yogurt"
                      className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Catalog Product
                    </label>
                    <select
                      value={itemProductId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setItemProductId(pid);
                        const matched = (productsQuery.data ?? []).find(
                          (p) => p.id === pid,
                        );
                        if (matched) {
                          setItemName(matched.normalized_name);
                        }
                      }}
                      className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="">Optional link</option>
                      {(productsQuery.data ?? []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.normalized_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-1">
                    <div className="w-16">
                      <label className="block text-[11px] font-medium text-slate-600">
                        Qty
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        value={itemQty}
                        onChange={(e) => setItemQty(e.target.value)}
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        Unit
                      </label>
                      <select
                        value={itemUnit}
                        onChange={(e) =>
                          setItemUnit(e.target.value as PackageUnit)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-1 py-1.5 text-xs"
                      >
                        {PACKAGE_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Est. Unit ({activeList.currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={itemEstPrice}
                      onChange={(e) => setItemEstPrice(e.target.value)}
                      placeholder="Auto"
                      className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={addItemMutation.isPending}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Item
                    </button>
                  </div>
                </form>

                {/* Checklist Items */}
                {activeList.items.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No items in this shopping list yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {activeList.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void updateItemMutation.mutateAsync({
                              itemId: item.id,
                              payload: { is_purchased: !item.is_purchased },
                            })
                          }
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          {item.is_purchased ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <div className="min-w-0">
                            <p
                              className={cn(
                                "truncate font-medium",
                                item.is_purchased
                                  ? "text-slate-400 line-through"
                                  : "text-slate-900",
                              )}
                            >
                              {item.product_name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {toNumber(item.quantity)} {item.unit}
                              {item.estimated_price !== null &&
                                ` · Est. unit ${formatCurrency(item.estimated_price, activeList.currency)}`}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-slate-800">
                            {item.estimated_line_total !== null
                              ? formatCurrency(
                                  item.estimated_line_total,
                                  activeList.currency,
                                )
                              : "No est."}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteItemMutation.mutateAsync(item.id)
                            }
                            aria-label={`Remove ${item.product_name}`}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
