"use client";

import {
  Ban,
  FileUp,
  Loader2,
  RefreshCw,
  ScanLine,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import { ReceiptReviewPanel } from "@/components/receipts/receipt-review-panel";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useCancelReceipt,
  useCategories,
  useDeleteReceipt,
  useReceiptResult,
  useReceipts,
  useReceiptStatus,
  useRetryReceipt,
  useStores,
  useUploadReceipt,
} from "@/hooks/api";
import { formatDateTime, formatFileSize } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const STATUS_FILTERS = [
  { label: "All", value: "" },
  { label: "Queued", value: "queued" },
  { label: "Processing", value: "processing" },
  { label: "Needs Review", value: "needs_review" },
  { label: "Extracted", value: "extracted" },
  { label: "Confirmed", value: "confirmed" },
  { label: "Failed", value: "failed" },
  { label: "Cancelled", value: "cancelled" },
] as const;

function getStatusVariant(status: string) {
  switch (status) {
    case "confirmed":
      return "success" as const;
    case "needs_review":
    case "extracted":
      return "warning" as const;
    case "failed":
    case "cancelled":
      return "danger" as const;
    default:
      return "info" as const;
  }
}

export default function ReceiptsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const receiptsQuery = useReceipts(statusFilter || undefined, true);
  const uploadMutation = useUploadReceipt();
  const retryMutation = useRetryReceipt();
  const cancelMutation = useCancelReceipt();
  const deleteMutation = useDeleteReceipt();

  const categoriesQuery = useCategories();
  const storesQuery = useStores();

  const receipts = receiptsQuery.data ?? [];
  const activeReceiptId = selectedId ?? receipts[0]?.id ?? null;
  const selectedSummary =
    receipts.find((r) => r.id === activeReceiptId) ?? null;

  const receiptStatusQuery = useReceiptStatus(activeReceiptId, true);
  const receiptResultQuery = useReceiptResult(activeReceiptId);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file) return;
    const uploaded = await uploadMutation.mutateAsync(file);
    setSelectedId(uploaded.id);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Receipt Scanner
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload supermarket receipts (JPG, PNG, PDF), monitor live extraction
          status, review validation warnings, and confirm purchases.
        </p>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors",
          dragActive
            ? "border-emerald-500 bg-emerald-50/70"
            : "border-slate-300 bg-white hover:border-emerald-400",
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf"
          onChange={(e) => void handleFiles(e.target.files)}
          className="hidden"
          aria-label="Upload receipt file"
        />
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          {uploadMutation.isPending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <FileUp className="h-5 w-5" />
          )}
        </span>
        <p className="mt-2.5 text-sm font-semibold text-slate-900">
          Drag &amp; drop a receipt image or PDF here
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          Supports JPG, PNG, and PDF supermarket receipts (Kaufland, Lidl, Mega
          Image, Carrefour, Auchan, Penny, Profi, etc.)
        </p>
        <button
          type="button"
          disabled={uploadMutation.isPending}
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          <ScanLine className="h-4 w-4" />
          {uploadMutation.isPending ? "Uploading..." : "Select Receipt File"}
        </button>
      </div>

      {(uploadMutation.error ||
        retryMutation.error ||
        cancelMutation.error ||
        deleteMutation.error) && (
        <ErrorBanner
          title="Receipt action failed"
          error={
            uploadMutation.error ??
            retryMutation.error ??
            cancelMutation.error ??
            deleteMutation.error
          }
        />
      )}

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value || "all"}
            type="button"
            onClick={() => setStatusFilter(f.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              statusFilter === f.value
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Live Polling Receipt List */}
      {receiptsQuery.isLoading ? (
        <LoadingState label="Loading receipts..." />
      ) : receipts.length === 0 ? (
        <EmptyState
          title="No receipts found"
          description="Upload a supermarket receipt above to extract store details, regular unit prices, discounts, and SGR deposits."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receipts.map((rec) => {
                  const isSelected = rec.id === activeReceiptId;
                  const canCancel =
                    rec.status === "queued" || rec.status === "processing";
                  const canRetry = rec.status === "failed";
                  const canDelete = rec.purchase_id === null;

                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedId(rec.id)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSelected ? "bg-emerald-50/60" : "hover:bg-slate-50",
                      )}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {rec.original_filename ?? "Receipt"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {rec.file_type} ·{" "}
                          {formatFileSize(rec.file_size_bytes)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge variant={getStatusVariant(rec.status)}>
                          {(rec.status === "queued" ||
                            rec.status === "processing") && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          {rec.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {rec.attempt_count} / {rec.max_attempts}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDateTime(rec.created_at)}
                      </td>
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {canRetry && (
                            <button
                              type="button"
                              onClick={() => {
                                retryMutation.mutate(rec.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Retry
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => {
                                cancelMutation.mutate(rec.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                            >
                              <Ban className="h-3 w-3" />
                              Cancel
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedId === rec.id) setSelectedId(null);
                                deleteMutation.mutate(rec.id);
                              }}
                              aria-label={`Delete receipt ${rec.original_filename ?? rec.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Selected Receipt Review Section */}
      {activeReceiptId && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Receipt Inspection &amp; Draft Review
            </h2>
            {receiptStatusQuery.data && (
              <span className="text-xs text-slate-500">
                Live status:{" "}
                <strong className="text-slate-800">
                  {receiptStatusQuery.data.status}
                </strong>
              </span>
            )}
          </div>

          {receiptResultQuery.isLoading ? (
            <LoadingState label="Loading extracted receipt draft..." />
          ) : receiptResultQuery.error ? (
            <ErrorBanner error={receiptResultQuery.error} />
          ) : receiptResultQuery.data ? (
            <ReceiptReviewPanel
              key={`${receiptResultQuery.data.id}-${receiptResultQuery.data.updated_at ?? receiptResultQuery.data.status}`}
              result={receiptResultQuery.data}
              fileType={selectedSummary?.file_type ?? "image/jpeg"}
              categories={categoriesQuery.data ?? []}
              stores={storesQuery.data ?? []}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
