"use client";

import { CheckCircle2, Clock, ShieldAlert, XCircle } from "lucide-react";
import { useState } from "react";
import { ErrorBanner, StatusBadge } from "@/components/ui/status-states";
import {
  useApproveAgentAction,
  useRejectAgentAction,
} from "@/hooks/api/use-agent";
import { createIdempotencyKey, formatDateTime } from "@/lib/formatters";
import type { AgentAction, AgentActionRequiredEvent } from "@/types/api";

export interface ActionConfirmationCardProps {
  action: AgentActionRequiredEvent;
  onResolved?: (updated: AgentAction) => void;
}

const ACTION_LABELS: Record<string, string> = {
  create_budget: "Create Budget",
  create_shopping_list: "Create Shopping List",
  add_shopping_list_item: "Add Shopping List Item",
};

export function ActionConfirmationCard({
  action,
  onResolved,
}: ActionConfirmationCardProps) {
  const [resolvedAction, setResolvedAction] = useState<AgentAction | null>(
    null,
  );
  const approveMutation = useApproveAgentAction();
  const rejectMutation = useRejectAgentAction();

  const currentStatus = resolvedAction?.status ?? action.status ?? "pending";
  const isPending = currentStatus === "pending";
  const isBusy = approveMutation.isPending || rejectMutation.isPending;

  const handleApprove = async () => {
    const idempotencyKey = createIdempotencyKey(`approve-${action.action_id}`);
    const updated = await approveMutation.mutateAsync({
      actionId: action.action_id,
      payload: { idempotency_key: idempotencyKey },
    });
    setResolvedAction(updated);
    onResolved?.(updated);
  };

  const handleReject = async () => {
    const idempotencyKey = createIdempotencyKey(`reject-${action.action_id}`);
    const updated = await rejectMutation.mutateAsync({
      actionId: action.action_id,
      payload: { idempotency_key: idempotencyKey },
    });
    setResolvedAction(updated);
    onResolved?.(updated);
  };

  const statusBadgeVariant =
    currentStatus === "executed" || currentStatus === "approved"
      ? "success"
      : currentStatus === "rejected" || currentStatus === "expired"
        ? "danger"
        : "warning";

  const title = ACTION_LABELS[action.action_type] ?? action.action_type;

  return (
    <div
      data-testid={`action-card-${action.action_id}`}
      className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-600" />
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Action Confirmation Required: {title}
            </h4>
            <p className="text-xs text-slate-600">
              Tool: <code className="font-mono">{action.action_type}</code>
            </p>
          </div>
        </div>
        <StatusBadge variant={statusBadgeVariant}>{currentStatus}</StatusBadge>
      </div>

      <dl className="mt-3 grid gap-1.5 rounded-lg border border-amber-200/80 bg-white p-3 text-xs sm:grid-cols-2">
        {Object.entries(action.arguments ?? {}).map(([key, val]) => {
          if (val === null || val === undefined || val === "") return null;
          return (
            <div key={key} className="flex flex-col">
              <dt className="font-medium text-slate-500">{key}</dt>
              <dd className="font-semibold text-slate-900 break-all">
                {typeof val === "object" ? JSON.stringify(val) : String(val)}
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          Expires: {formatDateTime(action.expires_at)}
        </span>
        {resolvedAction?.status === "executed" && (
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Action approved and executed
          </span>
        )}
        {resolvedAction?.status === "rejected" && (
          <span className="inline-flex items-center gap-1 font-medium text-rose-700">
            <XCircle className="h-3.5 w-3.5" />
            Action declined
          </span>
        )}
      </div>

      {(approveMutation.error || rejectMutation.error) && (
        <div className="mt-2">
          <ErrorBanner
            title="Action decision failed"
            error={approveMutation.error ?? rejectMutation.error}
          />
        </div>
      )}

      {isPending && (
        <div className="mt-3 flex items-center gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleApprove()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {approveMutation.isPending ? "Approving..." : "Approve"}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleReject()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <XCircle className="h-3.5 w-3.5" />
            {rejectMutation.isPending ? "Rejecting..." : "Reject"}
          </button>
        </div>
      )}
    </div>
  );
}
