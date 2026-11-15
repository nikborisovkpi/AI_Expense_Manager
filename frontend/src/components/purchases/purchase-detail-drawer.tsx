"use client";

import { Plus, Receipt, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useAddPurchaseItem,
  useDeletePurchase,
  useDeletePurchaseItem,
  usePurchase,
} from "@/hooks/api/use-purchases";
import {
  formatCurrency,
  formatDateTime,
  formatUnitPrice,
  toNumber,
} from "@/lib/formatters";
import { PACKAGE_UNITS, type PackageUnit } from "@/types/api";

export interface PurchaseDetailDrawerProps {
  purchaseId: string | null;
  onClose: () => void;
}

export function PurchaseDetailDrawer({
  purchaseId,
  onClose,
}: PurchaseDetailDrawerProps) {
  const { data: purchase, isLoading, error } = usePurchase(purchaseId);
  const deletePurchaseMutation = useDeletePurchase();
  const deleteItemMutation = useDeletePurchaseItem();
  const addItemMutation = useAddPurchaseItem();

  const [newName, setNewName] = useState("");
  const [newQty, setNewQty] = useState("1");
  const [newUnit, setNewUnit] = useState<PackageUnit>("piece");
  const [newPrice, setNewPrice] = useState("0.00");
  const [newDiscount, setNewDiscount] = useState("0.00");

  if (!purchaseId) return null;

  const handleDeletePurchase = async () => {
    await deletePurchaseMutation.mutateAsync(purchaseId);
    onClose();
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await addItemMutation.mutateAsync({
      purchaseId,
      payload: {
        raw_name: newName.trim(),
        quantity: newQty,
        unit: newUnit,
        unit_price: newPrice,
        discount_amount: newDiscount,
      },
    });
    setNewName("");
    setNewQty("1");
    setNewPrice("0.00");
    setNewDiscount("0.00");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Purchase details"
    >
      <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {purchase?.title ?? "Purchase Details"}
            </h2>
            {purchase && (
              <p className="mt-0.5 text-xs text-slate-500">
                {purchase.store_display_name ?? "Unspecified Store"} ·{" "}
                {formatDateTime(purchase.purchase_date)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close details drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-5">
          {isLoading && <LoadingState label="Loading purchase items..." />}
          {error && <ErrorBanner error={error} />}

          {purchase && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge
                    variant={purchase.source === "receipt" ? "info" : "neutral"}
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    {purchase.source === "receipt"
                      ? "Receipt Confirmed"
                      : "Manual Entry"}
                  </StatusBadge>
                  <StatusBadge variant="success">
                    {purchase.currency}
                  </StatusBadge>
                </div>

                <button
                  type="button"
                  disabled={deletePurchaseMutation.isPending}
                  onClick={() => void handleDeletePurchase()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deletePurchaseMutation.isPending
                    ? "Deleting..."
                    : "Delete Purchase"}
                </button>
              </div>

              {/* Dual Totals Summary */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">Gross Subtotal</span>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {formatCurrency(purchase.subtotal, purchase.currency)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Discounts</span>
                  <p className="mt-0.5 text-sm font-semibold text-amber-700">
                    -
                    {formatCurrency(
                      purchase.discounts_total,
                      purchase.currency,
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">SGR Deposit</span>
                  <p className="mt-0.5 text-sm font-semibold text-slate-700">
                    +
                    {formatCurrency(
                      purchase.container_deposit_total,
                      purchase.currency,
                    )}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-emerald-800">
                    Net Effective Total
                  </span>
                  <p className="mt-0.5 text-base font-bold text-emerald-700">
                    {formatCurrency(purchase.amount, purchase.currency)}
                  </p>
                </div>
              </div>

              {/* Dual-Price Line Items Table */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Line Items &amp; Dual Pricing ({purchase.items.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Showing pre-discount regular unit price alongside final net
                  effective paid price.
                </p>

                <div className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">Item</th>
                        <th className="px-3 py-2.5">Qty</th>
                        <th className="px-3 py-2.5">Regular Price</th>
                        <th className="px-3 py-2.5">Discount</th>
                        <th className="px-3 py-2.5">Effective Paid</th>
                        <th className="px-3 py-2.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {purchase.items.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-900">
                              {item.raw_name}
                            </p>
                            {item.category_name_snapshot && (
                              <span className="text-[11px] text-slate-500">
                                {item.category_name_snapshot}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">
                            {toNumber(item.quantity)} {item.unit}
                          </td>
                          <td className="px-3 py-2.5 text-slate-800">
                            <div>
                              {formatCurrency(
                                item.unit_price,
                                purchase.currency,
                              )}
                            </div>
                            {item.regular_standard_unit_price &&
                              item.standard_unit_snapshot && (
                                <div className="text-[11px] text-slate-500">
                                  {formatUnitPrice(
                                    item.regular_standard_unit_price,
                                    purchase.currency,
                                    item.standard_unit_snapshot,
                                  )}{" "}
                                  reg
                                </div>
                              )}
                          </td>
                          <td className="px-3 py-2.5 text-amber-700">
                            {toNumber(item.discount_amount) > 0
                              ? `-${formatCurrency(item.discount_amount, purchase.currency)}`
                              : "—"}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-emerald-700">
                            <div>
                              {formatCurrency(
                                item.effective_total_price,
                                purchase.currency,
                              )}
                            </div>
                            {item.paid_standard_unit_price &&
                              item.standard_unit_snapshot && (
                                <div className="text-[11px] font-normal text-slate-500">
                                  {formatUnitPrice(
                                    item.paid_standard_unit_price,
                                    purchase.currency,
                                    item.standard_unit_snapshot,
                                  )}{" "}
                                  paid
                                </div>
                              )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void deleteItemMutation.mutateAsync(item.id)
                              }
                              aria-label={`Delete item ${item.raw_name}`}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Quick Add Line Item */}
              <form
                onSubmit={(e) => void handleAddItem(e)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <p className="text-xs font-semibold text-slate-700">
                  Add Line Item to Purchase
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-5">
                  <input
                    type="text"
                    placeholder="Item name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                  />
                  <div className="flex gap-1">
                    <input
                      type="number"
                      step="0.001"
                      value={newQty}
                      onChange={(e) => setNewQty(e.target.value)}
                      aria-label="New item quantity"
                      className="w-14 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                    <select
                      value={newUnit}
                      onChange={(e) =>
                        setNewUnit(e.target.value as PackageUnit)
                      }
                      aria-label="New item unit"
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1 py-1.5 text-xs"
                    >
                      {PACKAGE_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Unit price"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    aria-label="New item regular unit price"
                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={addItemMutation.isPending}
                    className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
