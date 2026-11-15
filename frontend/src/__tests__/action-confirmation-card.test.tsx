import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActionConfirmationCard } from "@/components/assistant/action-confirmation-card";
import type { AgentActionRequiredEvent } from "@/types/api";

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

const pendingBudgetAction: AgentActionRequiredEvent = {
  action_id: "act-555",
  action_type: "create_budget",
  arguments: {
    name: "Monthly Grocery Cap",
    amount: "1500.00",
    currency: "RON",
    period: "monthly",
    start_date: "2026-11-01",
  },
  status: "pending",
  expires_at: "2026-11-15T23:59:00Z",
};

describe("ActionConfirmationCard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends POST /agent/actions/{id}/approve with idempotency_key and transitions to executed", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "act-555",
          conversation_id: "conv-1",
          action_type: "create_budget",
          arguments: pendingBudgetAction.arguments,
          status: "executed",
          expires_at: pendingBudgetAction.expires_at,
          result: { budget_id: "bud-1", amount: "1500.00", currency: "RON" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const onResolved = vi.fn();
    renderWithQueryClient(
      <ActionConfirmationCard
        action={pendingBudgetAction}
        onResolved={onResolved}
      />,
    );

    expect(
      screen.getByText(/Action Confirmation Required: Create Budget/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Monthly Grocery Cap")).toBeInTheDocument();
    expect(screen.getByText("1500.00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://localhost:8000/api/v1/agent/actions/act-555/approve");
    expect(init?.method).toBe("POST");

    const body = JSON.parse(String(init?.body)) as { idempotency_key: string };
    expect(body.idempotency_key).toMatch(/^approve-act-555-/);

    await waitFor(() => {
      expect(
        screen.getByText(/Action approved and executed/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /approve/i })).toBeNull();
    expect(onResolved).toHaveBeenCalledWith(
      expect.objectContaining({ id: "act-555", status: "executed" }),
    );
  });

  it("sends POST /agent/actions/{id}/reject with idempotency_key and transitions to rejected", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "act-555",
          conversation_id: "conv-1",
          action_type: "create_budget",
          arguments: pendingBudgetAction.arguments,
          status: "rejected",
          expires_at: pendingBudgetAction.expires_at,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    renderWithQueryClient(<ActionConfirmationCard action={pendingBudgetAction} />);

    fireEvent.click(screen.getByRole("button", { name: /reject/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("http://localhost:8000/api/v1/agent/actions/act-555/reject");
    expect(init?.method).toBe("POST");

    const body = JSON.parse(String(init?.body)) as { idempotency_key: string };
    expect(body.idempotency_key).toMatch(/^reject-act-555-/);

    await waitFor(() => {
      expect(screen.getByText(/Action declined/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /reject/i })).toBeNull();
  });
});
