import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReceiptReviewPanel } from "@/components/receipts/receipt-review-panel";
import type { Category, ReceiptResult } from "@/types/api";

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

const mockCategories: Category[] = [
  {
    id: "cat-dairy",
    parent_id: null,
    is_system: true,
    macro_group: "food",
    name: "Dairy & Eggs",
    slug: "dairy-eggs",
    is_active: true,
  },
];

const sampleReceiptResult: ReceiptResult = {
  id: "rec-101",
  status: "needs_review",
  purchase_id: null,
  model_name: "google/gemini-2.5-flash",
  editable_draft: {
    store_id: null,
    store_chain_id: null,
    store_chain_slug: "kaufland",
    store_name: "Kaufland Colentina",
    branch_name: "Colentina",
    store_cui: "RO15991149",
    receipt_number: "00491",
    purchase_date: "2026-11-10T14:30:00",
    currency: "RON",
    subtotal: "20.00",
    discounts_total: "2.00",
    tax_total: "1.62",
    tax_included: true,
    container_deposit_total: "1.00",
    rounding_adjustment: "0.00",
    total: "19.00",
    items: [
      {
        raw_name: "LAPTE ZUZU 3.5% 1L",
        normalized_name: "Whole Milk 3.5% 1L",
        brand: "Zuzu",
        category_id: "cat-dairy",
        category_slug: "dairy-eggs",
        matched_product_id: null,
        alias_confidence: "suggested",
        confirm_alias: true,
        quantity: "2",
        unit: "piece",
        package_size: "1",
        package_unit: "l",
        unit_price: "10.00",
        discount_amount: "2.00",
        total_price: "18.00",
        confidence: 0.94,
      },
    ],
  },
  validation_warnings: [
    {
      field: "total",
      code: "TOTAL_MISMATCH",
      severity: "warning",
      message: "Line item sum plus SGR deposit differs from printed total by 0.50 RON.",
    },
    {
      field: "purchase_date",
      code: "LOW_DATE_CONFIDENCE",
      severity: "error",
      message: "Printed receipt timestamp was partially occluded.",
    },
  ],
  extraction_error: null,
};

describe("ReceiptReviewPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders validation warnings with severity badges and constructs exact confirm payload on user edits", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-receipt-preview");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/receipts/rec-101/file")) {
        return new Response("mock-image", {
          status: 200,
          headers: { "Content-Type": "image/jpeg" },
        });
      }
      return new Response(
        JSON.stringify({
          id: "pur-999",
          store_id: "store-1",
          store_display_name: "Kaufland Barbu Vacarescu",
          title: "Kaufland Barbu Vacarescu",
          subtotal: "22.00",
          discounts_total: "2.00",
          tax_total: "1.62",
          tax_included: true,
          container_deposit_total: "1.50",
          rounding_adjustment: "0.00",
          amount: "21.50",
          currency: "RON",
          purchase_date: "2026-11-10T14:30:00Z",
          description: null,
          source: "receipt",
          item_count: 1,
          receipt_id: "rec-101",
          receipt_status: "confirmed",
          items: [],
          created_at: "2026-11-10T14:35:00Z",
          updated_at: "2026-11-10T14:35:00Z",
        }),
        {
          status: 201,
          headers: { "Content-Type": "application/json" },
        },
      );
    });

    const onConfirmed = vi.fn();

    renderWithQueryClient(
      <ReceiptReviewPanel
        result={sampleReceiptResult}
        fileType="image/jpeg"
        categories={mockCategories}
        onConfirmed={onConfirmed}
      />,
    );

    // 1. Verify receipt preview image loads via authenticated blob fetch
    const previewImg = (await screen.findByAltText(
      "Original receipt preview",
    )) as HTMLImageElement;
    expect(previewImg.src).toBe("blob:mock-receipt-preview");

    // 2. Verify validation warnings display
    const warningsBox = screen.getByTestId("validation-warnings");
    expect(warningsBox).toBeInTheDocument();
    expect(
      screen.getByText(
        "Line item sum plus SGR deposit differs from printed total by 0.50 RON.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Printed receipt timestamp was partially occluded."),
    ).toBeInTheDocument();
    expect(screen.getByText("[TOTAL_MISMATCH]")).toBeInTheDocument();
    expect(screen.getByText("[LOW_DATE_CONFIDENCE]")).toBeInTheDocument();

    // 3. Edit store name, SGR deposit, and item regular unit price
    const storeInput = screen.getByLabelText("Store Name");
    fireEvent.change(storeInput, {
      target: { value: "Kaufland Barbu Vacarescu" },
    });

    const sgrInput = screen.getByLabelText("SGR Deposit");
    fireEvent.change(sgrInput, { target: { value: "1.50" } });

    const regularPriceInput = screen.getByLabelText(
      "Item 1 Regular Unit Price",
    );
    fireEvent.change(regularPriceInput, { target: { value: "11.00" } });

    // Trigger recalculate totals helper
    fireEvent.click(
      screen.getByRole("button", { name: /recalculate from items/i }),
    );

    // 4. Click Confirm Purchase and inspect constructed payload
    fireEvent.click(screen.getByRole("button", { name: /confirm purchase/i }));

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([url]) => String(url).includes("/confirm")),
      ).toBe(true);
    });

    const confirmCall = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes("/confirm"),
    );
    expect(confirmCall).toBeDefined();
    const [calledUrl, requestInit] = confirmCall!;
    expect(calledUrl).toBe(
      "http://localhost:8000/api/v1/receipts/rec-101/confirm",
    );
    expect(requestInit?.method).toBe("POST");

    const parsedBody = JSON.parse(String(requestInit?.body)) as {
      idempotency_key: string;
      draft: Record<string, unknown>;
    };

    expect(parsedBody.idempotency_key).toMatch(/^confirm-rec-101-/);
    expect(parsedBody.draft).toMatchObject({
      store_name: "Kaufland Barbu Vacarescu",
      currency: "RON",
      subtotal: "22.00",
      discounts_total: "2.00",
      container_deposit_total: "1.50",
      total: "21.50",
    });

    const items = parsedBody.draft.items as Array<Record<string, unknown>>;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      raw_name: "LAPTE ZUZU 3.5% 1L",
      normalized_name: "Whole Milk 3.5% 1L",
      quantity: "2",
      package_size: "1",
      package_unit: "l",
      unit_price: "11.00",
      discount_amount: "2.00",
      total_price: "20.00",
    });

    await waitFor(() => {
      expect(onConfirmed).toHaveBeenCalledWith("pur-999");
    });
  });
});
