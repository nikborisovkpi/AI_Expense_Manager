"use client";

import {
  AlertOctagon,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { ErrorBanner, StatusBadge } from "@/components/ui/status-states";
import {
  getReceiptFileUrl,
  useConfirmReceipt,
  useSaveReceiptDraft,
} from "@/hooks/api/use-receipts";
import { useAuthenticatedBlobUrl } from "@/hooks/use-authenticated-blob-url";
import { createIdempotencyKey, toNumber } from "@/lib/formatters";
import {
  type Category,
  type CurrencyCode,
  type EditableDraftItem,
  type EditableReceiptDraft,
  PACKAGE_UNITS,
  type PackageUnit,
  type ReceiptResult,
  type Store,
  SUPPORTED_CURRENCIES,
} from "@/types/api";

export interface ReceiptReviewPanelProps {
  result: ReceiptResult;
  fileType?: string;
  categories?: Category[];
  stores?: Store[];
  onConfirmed?: (purchaseId: string) => void;
}

function createEmptyDraft(currency: CurrencyCode = "RON"): EditableReceiptDraft {
  return {
    store_id: null,
    store_chain_id: null,
    store_chain_slug: "other",
    store_name: "Unknown Store",
    branch_name: null,
    store_cui: null,
    receipt_number: null,
    purchase_date: new Date().toISOString().slice(0, 10),
    currency,
    subtotal: "0.00",
    discounts_total: "0.00",
    tax_total: "0.00",
    tax_included: true,
    container_deposit_total: "0.00",
    rounding_adjustment: "0.00",
    total: "0.00",
    items: [],
  };
}

function sanitizeDraftForApi(draft: EditableReceiptDraft): EditableReceiptDraft {
  return {
    store_id: draft.store_id || null,
    store_chain_id: draft.store_chain_id || null,
    store_chain_slug: draft.store_chain_slug || "other",
    store_name: draft.store_name.trim() || "Unknown Store",
    branch_name: draft.branch_name?.trim() ? draft.branch_name.trim() : null,
    store_cui: draft.store_cui?.trim() ? draft.store_cui.trim() : null,
    receipt_number: draft.receipt_number?.trim()
      ? draft.receipt_number.trim()
      : null,
    purchase_date: draft.purchase_date?.trim()
      ? draft.purchase_date.trim()
      : null,
    currency: draft.currency,
    subtotal: String(draft.subtotal ?? "0.00"),
    discounts_total: String(draft.discounts_total ?? "0.00"),
    tax_total: String(draft.tax_total ?? "0.00"),
    tax_included: Boolean(draft.tax_included),
    container_deposit_total: String(draft.container_deposit_total ?? "0.00"),
    rounding_adjustment: String(draft.rounding_adjustment ?? "0.00"),
    total: String(draft.total ?? "0.00"),
    items: draft.items.map((item): EditableDraftItem => ({
      raw_name: item.raw_name.trim() || "Item",
      normalized_name:
        item.normalized_name.trim() || item.raw_name.trim() || "Item",
      brand: item.brand?.trim() ? item.brand.trim() : null,
      category_id: item.category_id || null,
      category_slug: item.category_slug || null,
      matched_product_id: item.matched_product_id || null,
      alias_confidence: item.alias_confidence ?? "new",
      confirm_alias: Boolean(item.confirm_alias),
      quantity: String(item.quantity ?? "1"),
      unit: item.unit ?? "piece",
      package_size: String(item.package_size ?? "1"),
      package_unit: item.package_unit ?? "piece",
      unit_price: String(item.unit_price ?? "0.00"),
      discount_amount: String(item.discount_amount ?? "0.00"),
      total_price: String(item.total_price ?? "0.00"),
      confidence:
        typeof item.confidence === "number" && Number.isFinite(item.confidence)
          ? item.confidence
          : 1.0,
    })),
  };
}

export function ReceiptReviewPanel({
  result,
  fileType = "image/jpeg",
  categories = [],
  stores = [],
  onConfirmed,
}: ReceiptReviewPanelProps) {
  const [draft, setDraft] = useState<EditableReceiptDraft>(() =>
    result.editable_draft
      ? sanitizeDraftForApi(result.editable_draft)
      : createEmptyDraft(),
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const saveDraftMutation = useSaveReceiptDraft();
  const confirmMutation = useConfirmReceipt();

  const fileUrl = getReceiptFileUrl(result.id);
  const {
    blobUrl: previewUrl,
    isLoading: previewLoading,
    error: previewError,
  } = useAuthenticatedBlobUrl(fileUrl);
  const isPdf = fileType.toLowerCase().includes("pdf");
  const isConfirmed = result.status === "confirmed";
  const isBusy = saveDraftMutation.isPending || confirmMutation.isPending;

  const updateField = <K extends keyof EditableReceiptDraft>(
    key: K,
    value: EditableReceiptDraft[K],
  ) => {
    setSavedNotice(null);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateItem = <K extends keyof EditableDraftItem>(
    index: number,
    key: K,
    value: EditableDraftItem[K],
  ) => {
    setSavedNotice(null);
    setDraft((prev) => {
      const nextItems = prev.items.map((item, idx) => {
        if (idx !== index) return item;
        const updated = { ...item, [key]: value };
        if (
          key === "quantity" ||
          key === "unit_price" ||
          key === "discount_amount"
        ) {
          const lineNet = Math.max(
            0,
            toNumber(updated.quantity) * toNumber(updated.unit_price) -
              toNumber(updated.discount_amount),
          );
          updated.total_price = lineNet.toFixed(2);
        }
        return updated;
      });
      return { ...prev, items: nextItems };
    });
  };

  const addLineItem = () => {
    setSavedNotice(null);
    const newItem: EditableDraftItem = {
      raw_name: "New Item",
      normalized_name: "New Item",
      brand: null,
      category_id: categories[0]?.id ?? null,
      category_slug: categories[0]?.slug ?? null,
      matched_product_id: null,
      alias_confidence: "new",
      confirm_alias: true,
      quantity: "1",
      unit: "piece",
      package_size: "1",
      package_unit: "piece",
      unit_price: "0.00",
      discount_amount: "0.00",
      total_price: "0.00",
      confidence: 1.0,
    };
    setDraft((prev) => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const removeLineItem = (index: number) => {
    setSavedNotice(null);
    setDraft((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const recalculateTotals = () => {
    const grossSubtotal = draft.items.reduce(
      (acc, item) => acc + toNumber(item.quantity) * toNumber(item.unit_price),
      0,
    );
    const itemDiscounts = draft.items.reduce(
      (acc, item) => acc + toNumber(item.discount_amount),
      0,
    );
    const deposit = toNumber(draft.container_deposit_total);
    const taxExtra = draft.tax_included ? 0 : toNumber(draft.tax_total);
    const rounding = toNumber(draft.rounding_adjustment);
    const finalTotal = Math.max(
      0,
      grossSubtotal - itemDiscounts + deposit + taxExtra + rounding,
    );

    setDraft((prev) => ({
      ...prev,
      subtotal: grossSubtotal.toFixed(2),
      discounts_total: itemDiscounts.toFixed(2),
      total: finalTotal.toFixed(2),
    }));
  };

  const handleSaveDraft = async () => {
    const payload = sanitizeDraftForApi(draft);
    await saveDraftMutation.mutateAsync({
      receiptId: result.id,
      draft: payload,
    });
    setSavedNotice("Draft saved.");
  };

  const handleConfirm = async () => {
    const payloadDraft = sanitizeDraftForApi(draft);
    const confirmed = await confirmMutation.mutateAsync({
      receiptId: result.id,
      payload: {
        idempotency_key: createIdempotencyKey(`confirm-${result.id}`),
        draft: payloadDraft,
      },
    });
    setSavedNotice("Purchase confirmed!");
    onConfirmed?.(confirmed.id);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Left column: Original Receipt Preview */}
      <div className="space-y-4 xl:col-span-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Original Receipt Preview
              </h3>
              <p className="text-xs text-slate-500">
                Private backend stream · {result.model_name ?? "OCR Pipeline"}
              </p>
            </div>
            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
              >
                Open file
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <div className="mt-3 flex min-h-72 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {previewLoading ? (
              <p className="p-4 text-xs text-slate-500">
                Loading receipt preview...
              </p>
            ) : previewError || !previewUrl ? (
              <p className="p-4 text-xs text-rose-700">
                {previewError ?? "Unable to load receipt preview."}
              </p>
            ) : isPdf ? (
              <object
                data={previewUrl}
                type="application/pdf"
                aria-label="Original receipt PDF preview"
                className="h-96 w-full"
              >
                <p className="p-4 text-xs text-slate-600">
                  PDF preview unavailable in this browser.{" "}
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-emerald-700 underline"
                  >
                    Download PDF
                  </a>
                </p>
              </object>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Original receipt preview"
                className="max-h-[32rem] w-auto object-contain"
              />
            )}
          </div>
        </div>
      </div>

      {/* Right column: Validation Warnings & Editable Draft Form */}
      <div className="space-y-4 xl:col-span-7">
        {/* Validation Warnings */}
        {result.validation_warnings.length > 0 && (
          <div
            data-testid="validation-warnings"
            className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>
                Validation Warnings ({result.validation_warnings.length})
              </span>
            </div>
            <ul className="space-y-1.5">
              {result.validation_warnings.map((w, idx) => (
                <li
                  key={`${w.code}-${w.field}-${idx}`}
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
                >
                  {w.severity === "error" ? (
                    <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        variant={w.severity === "error" ? "danger" : "warning"}
                      >
                        {w.severity}
                      </StatusBadge>
                      <code className="font-mono text-[11px] text-slate-600">
                        {w.field}
                      </code>
                      <span className="text-[11px] text-slate-400">
                        [{w.code}]
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-slate-800">
                      {w.message}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {result.extraction_error && (
          <ErrorBanner
            title="Extraction error reported"
            error={new Error(result.extraction_error)}
          />
        )}

        {(saveDraftMutation.error || confirmMutation.error) && (
          <ErrorBanner
            title="Failed to save or confirm receipt"
            error={saveDraftMutation.error ?? confirmMutation.error}
          />
        )}

        {savedNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* Header & Financial Summary Form */}
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Editable Receipt Draft
              </h3>
              <p className="text-xs text-slate-500">
                Verify regular unit prices, discounts, SGR deposits, and line
                categories before confirming.
              </p>
            </div>
            <StatusBadge variant={isConfirmed ? "success" : "info"}>
              {result.status}
            </StatusBadge>
          </div>

          {/* Store & Date Metadata */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="draft-store-name"
                className="block text-xs font-medium text-slate-700"
              >
                Store Name
              </label>
              <input
                id="draft-store-name"
                type="text"
                disabled={isConfirmed}
                value={draft.store_name}
                onChange={(e) => updateField("store_name", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="draft-branch-name"
                className="block text-xs font-medium text-slate-700"
              >
                Branch Name
              </label>
              <input
                id="draft-branch-name"
                type="text"
                disabled={isConfirmed}
                value={draft.branch_name ?? ""}
                onChange={(e) =>
                  updateField("branch_name", e.target.value || null)
                }
                placeholder="Optional branch"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="draft-store-select"
                className="block text-xs font-medium text-slate-700"
              >
                Saved Store Link
              </label>
              <select
                id="draft-store-select"
                disabled={isConfirmed}
                value={draft.store_id ?? ""}
                onChange={(e) => {
                  const sid = e.target.value || null;
                  const matched = stores.find((s) => s.id === sid);
                  setDraft((prev) => ({
                    ...prev,
                    store_id: sid,
                    ...(matched
                      ? {
                          store_name: matched.display_name,
                          store_chain_id: matched.store_chain_id,
                          store_chain_slug: matched.chain_slug,
                        }
                      : {}),
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
              >
                <option value="">Auto-resolve on confirm</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.display_name} ({store.chain_name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="draft-purchase-date"
                className="block text-xs font-medium text-slate-700"
              >
                Purchase Date
              </label>
              <input
                id="draft-purchase-date"
                type="text"
                disabled={isConfirmed}
                value={draft.purchase_date ?? ""}
                onChange={(e) =>
                  updateField("purchase_date", e.target.value || null)
                }
                placeholder="YYYY-MM-DDTHH:mm:ss"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="draft-currency"
                className="block text-xs font-medium text-slate-700"
              >
                Currency
              </label>
              <select
                id="draft-currency"
                disabled={isConfirmed}
                value={draft.currency}
                onChange={(e) =>
                  updateField("currency", e.target.value as CurrencyCode)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="draft-receipt-number"
                className="block text-xs font-medium text-slate-700"
              >
                Receipt Number
              </label>
              <input
                id="draft-receipt-number"
                type="text"
                disabled={isConfirmed}
                value={draft.receipt_number ?? ""}
                onChange={(e) =>
                  updateField("receipt_number", e.target.value || null)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Totals Breakdown */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Financial Breakdown ({draft.currency})
              </span>
              {!isConfirmed && (
                <button
                  type="button"
                  onClick={recalculateTotals}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Recalculate from Items
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label
                  htmlFor="draft-subtotal"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Subtotal
                </label>
                <input
                  id="draft-subtotal"
                  type="number"
                  step="0.01"
                  disabled={isConfirmed}
                  value={draft.subtotal}
                  onChange={(e) => updateField("subtotal", e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="draft-discounts"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Discounts
                </label>
                <input
                  id="draft-discounts"
                  type="number"
                  step="0.01"
                  disabled={isConfirmed}
                  value={draft.discounts_total}
                  onChange={(e) =>
                    updateField("discounts_total", e.target.value)
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="draft-deposit"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  SGR Deposit
                </label>
                <input
                  id="draft-deposit"
                  type="number"
                  step="0.01"
                  disabled={isConfirmed}
                  value={draft.container_deposit_total}
                  onChange={(e) =>
                    updateField("container_deposit_total", e.target.value)
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="draft-tax"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Tax / VAT
                </label>
                <input
                  id="draft-tax"
                  type="number"
                  step="0.01"
                  disabled={isConfirmed}
                  value={draft.tax_total}
                  onChange={(e) => updateField("tax_total", e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="draft-rounding"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Rounding
                </label>
                <input
                  id="draft-rounding"
                  type="number"
                  step="0.01"
                  disabled={isConfirmed}
                  value={draft.rounding_adjustment}
                  onChange={(e) =>
                    updateField("rounding_adjustment", e.target.value)
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="draft-total"
                  className="block text-[11px] font-bold text-emerald-800"
                >
                  Final Net Total
                </label>
                <input
                  id="draft-total"
                  type="number"
                  step="0.01"
                  disabled={isConfirmed}
                  value={draft.total}
                  onChange={(e) => updateField("total", e.target.value)}
                  className="mt-1 w-full rounded-md border border-emerald-400 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">
                Line Items ({draft.items.length})
              </h4>
              {!isConfirmed && (
                <button
                  type="button"
                  onClick={addLineItem}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line Item
                </button>
              )}
            </div>

            <div className="space-y-3">
              {draft.items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/40 p-3"
                >
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        Receipt Raw Name
                      </label>
                      <input
                        type="text"
                        aria-label={`Item ${idx + 1} Raw Name`}
                        disabled={isConfirmed}
                        value={item.raw_name}
                        onChange={(e) =>
                          updateItem(idx, "raw_name", e.target.value)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        Normalized Product Name
                      </label>
                      <input
                        type="text"
                        aria-label={`Item ${idx + 1} Normalized Name`}
                        disabled={isConfirmed}
                        value={item.normalized_name}
                        onChange={(e) =>
                          updateItem(idx, "normalized_name", e.target.value)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        Category
                      </label>
                      <select
                        aria-label={`Item ${idx + 1} Category`}
                        disabled={isConfirmed}
                        value={item.category_id ?? ""}
                        onChange={(e) => {
                          const cid = e.target.value || null;
                          const cat = categories.find((c) => c.id === cid);
                          updateItem(idx, "category_id", cid);
                          if (cat) {
                            updateItem(idx, "category_slug", cat.slug);
                          }
                        }}
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        <option value="">Uncategorized</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.macro_group})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          disabled={isConfirmed}
                          checked={item.confirm_alias}
                          onChange={(e) =>
                            updateItem(idx, "confirm_alias", e.target.checked)
                          }
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        <span>Save alias</span>
                      </label>
                      {!isConfirmed && (
                        <button
                          type="button"
                          onClick={() => removeLineItem(idx)}
                          aria-label={`Remove item ${idx + 1}`}
                          className="rounded-md p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        Qty
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        aria-label={`Item ${idx + 1} Quantity`}
                        disabled={isConfirmed}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(idx, "quantity", e.target.value)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        Unit
                      </label>
                      <select
                        aria-label={`Item ${idx + 1} Unit`}
                        disabled={isConfirmed}
                        value={item.unit}
                        onChange={(e) =>
                          updateItem(idx, "unit", e.target.value as PackageUnit)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {PACKAGE_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        Pack Size / Unit
                      </label>
                      <div className="mt-0.5 flex gap-1">
                        <input
                          type="number"
                          step="0.001"
                          aria-label={`Item ${idx + 1} Package Size`}
                          disabled={isConfirmed}
                          value={item.package_size}
                          onChange={(e) =>
                            updateItem(idx, "package_size", e.target.value)
                          }
                          className="w-16 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                        />
                        <select
                          aria-label={`Item ${idx + 1} Package Unit`}
                          disabled={isConfirmed}
                          value={item.package_unit}
                          onChange={(e) =>
                            updateItem(
                              idx,
                              "package_unit",
                              e.target.value as PackageUnit,
                            )
                          }
                          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1 py-1 text-xs"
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
                      <label className="block text-[11px] text-slate-500">
                        Regular Unit Price
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        aria-label={`Item ${idx + 1} Regular Unit Price`}
                        disabled={isConfirmed}
                        value={item.unit_price}
                        onChange={(e) =>
                          updateItem(idx, "unit_price", e.target.value)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">
                        Discount
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        aria-label={`Item ${idx + 1} Discount`}
                        disabled={isConfirmed}
                        value={item.discount_amount}
                        onChange={(e) =>
                          updateItem(idx, "discount_amount", e.target.value)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700">
                        Line Total
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        aria-label={`Item ${idx + 1} Line Total`}
                        disabled={isConfirmed}
                        value={item.total_price}
                        onChange={(e) =>
                          updateItem(idx, "total_price", e.target.value)
                        }
                        className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Footer */}
          {!isConfirmed && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleSaveDraft()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saveDraftMutation.isPending ? "Saving..." : "Save Draft"}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <FileCheck2 className="h-4 w-4" />
                {confirmMutation.isPending
                  ? "Confirming..."
                  : "Confirm Purchase"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
