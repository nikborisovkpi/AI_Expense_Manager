import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BudgetsPage from "@/app/(app)/budgets/page";
import { apiClient } from "@/lib/api-client";
import type { Budget, BudgetStatus, Category, Profile, Store } from "@/types/api";

vi.mock("@/lib/api-client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockProfile: Profile = {
  id: "user-1",
  display_name: "Local User",
  preferred_currency: "RON",
  locale: "en-US",
  timezone: "Europe/Bucharest",
  has_avatar: false,
  preferences: {
    budget_alert_threshold_pct: 80,
    budget_alerts_enabled: true,
    auto_refresh_insights: true,
  },
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
};

const mockCategories: Category[] = [
  {
    id: "cat-food",
    parent_id: null,
    is_system: true,
    macro_group: "food",
    name: "Food & Groceries",
    slug: "food-groceries",
    is_active: true,
  },
];

const mockStores: Store[] = [
  {
    id: "store-lidl",
    store_chain_id: "chain-lidl",
    chain_slug: "lidl",
    chain_name: "Lidl",
    display_name: "Lidl Central",
    branch_name: "Central",
    address: null,
    city: "Bucharest",
    country: "RO",
    is_active: true,
  },
];

const mockBudgets: Budget[] = [
  {
    id: "budget-1",
    name: "Monthly Food",
    category_id: "cat-food",
    store_id: null,
    amount: "1000.00",
    currency: "RON",
    period: "monthly",
    // Distinct from window_start_local (2026-11-01) so we verify prefill uses raw Budget
    start_date: "2026-09-15",
    end_date: null,
    created_at: "2026-09-15T00:00:00Z",
    updated_at: "2026-09-15T00:00:00Z",
  },
];

const mockStatuses: BudgetStatus[] = [
  {
    budget_id: "budget-1",
    name: "Monthly Food",
    category_id: "cat-food",
    category_name: "Food & Groceries",
    store_id: null,
    store_display_name: null,
    currency: "RON",
    period: "monthly",
    window_start_local: "2026-11-01",
    window_end_local: "2026-11-30",
    timezone: "Europe/Bucharest",
    limit_amount: "1000.00",
    spent: "450.00",
    remaining: "550.00",
    utilization_pct: "45.00",
    alert_threshold_pct: 80,
    is_alert: false,
    is_exceeded: false,
  },
];

function renderBudgetsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <BudgetsPage />
    </QueryClientProvider>,
  );
}

describe("BudgetsPage editing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiClient.get).mockImplementation((path: string) => {
      if (path === "/profile") return Promise.resolve(mockProfile);
      if (path === "/budgets") return Promise.resolve(mockBudgets);
      if (path === "/budgets/status") return Promise.resolve(mockStatuses);
      if (path.startsWith("/categories")) return Promise.resolve(mockCategories);
      if (path.startsWith("/stores")) return Promise.resolve(mockStores);
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });
    vi.mocked(apiClient.patch).mockResolvedValue({
      ...mockBudgets[0],
      name: null,
      category_id: null,
      amount: "1200.00",
    });
    vi.mocked(apiClient.delete).mockResolvedValue(undefined);
  });

  it("prefills exact start_date from Budget record, locks currency, and patches explicit nulls", async () => {
    renderBudgetsPage();

    const editButton = await screen.findByRole("button", {
      name: "Edit budget Monthly Food",
    });
    await waitFor(() => expect(editButton).toBeEnabled());

    fireEvent.click(editButton);

    expect(screen.getByRole("heading", { name: "Edit RON Budget" })).toBeInTheDocument();
    expect(screen.getByText("Currency locked: RON")).toBeInTheDocument();
    expect(screen.getByLabelText("Start Date *")).toHaveValue("2026-09-15");
    expect(screen.getByLabelText("Custom Label")).toHaveValue("Monthly Food");
    expect(screen.getByLabelText("Limit Amount (RON) *")).toHaveValue(1000);
    expect(screen.getByLabelText("Scope")).toHaveValue("category");

    // Switching active currency filter above must NOT unlock or alter the edited budget's currency
    fireEvent.click(screen.getByRole("button", { name: "EUR" }));
    expect(screen.getByRole("heading", { name: "Edit RON Budget" })).toBeInTheDocument();
    expect(screen.getByText("Currency locked: RON")).toBeInTheDocument();

    // Switch scope to overall, clear name, update limit
    fireEvent.change(screen.getByLabelText("Scope"), {
      target: { value: "overall" },
    });
    fireEvent.change(screen.getByLabelText("Custom Label"), {
      target: { value: "   " },
    });
    fireEvent.change(screen.getByLabelText("Limit Amount (RON) *"), {
      target: { value: "1200" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith("/budgets/budget-1", {
        name: null,
        category_id: null,
        store_id: null,
        amount: "1200.00",
        period: "monthly",
        start_date: "2026-09-15",
        end_date: null,
      });
    });

    // Returns to create mode after saving
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add Budget" })).toBeInTheDocument();
    });
  });

  it("cancels edit mode without calling PATCH", async () => {
    renderBudgetsPage();

    const editButton = await screen.findByRole("button", {
      name: "Edit budget Monthly Food",
    });
    await waitFor(() => expect(editButton).toBeEnabled());

    fireEvent.click(editButton);
    expect(screen.getByRole("heading", { name: "Edit RON Budget" })).toBeInTheDocument();

    const cancelButtons = screen.getAllByRole("button", { name: "Cancel" });
    fireEvent.click(cancelButtons[0]);

    expect(screen.getByRole("heading", { name: "Create RON Budget" })).toBeInTheDocument();
    expect(screen.getByLabelText("Custom Label")).toHaveValue("");
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it("resets form when deleting the budget currently being edited", async () => {
    renderBudgetsPage();

    const editButton = await screen.findByRole("button", {
      name: "Edit budget Monthly Food",
    });
    await waitFor(() => expect(editButton).toBeEnabled());

    fireEvent.click(editButton);
    expect(screen.getByRole("heading", { name: "Edit RON Budget" })).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Delete budget Monthly Food" }),
    );

    await waitFor(() => {
      expect(apiClient.delete).toHaveBeenCalledWith("/budgets/budget-1");
    });
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Create RON Budget" })).toBeInTheDocument();
    });
  });
});
