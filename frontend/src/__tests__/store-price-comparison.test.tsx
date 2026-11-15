import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StoreComparisonView } from "@/components/price-comparison/store-comparison-view";
import type { ProductStoreComparisonResponse } from "@/types/api";

const sufficientComparison: ProductStoreComparisonResponse = {
  product_id: "prod-milk",
  product_name: "Whole Milk 3.5%",
  currency: "RON",
  standard_unit: "l",
  group_by: "chain",
  is_sufficient: true,
  insufficiency_reason: null,
  cheapest_regular_group: "Lidl",
  stores: [
    {
      group_key: "chain-lidl",
      group_slug: "lidl",
      display_name: "Lidl",
      observation_count: 4,
      latest_observed_at: "2026-11-12T10:00:00Z",
      latest_regular_unit_price: "6.49",
      latest_regular_standard_price: "6.49",
      avg_regular_standard_price: "6.59",
      min_regular_standard_price: "6.29",
      max_regular_standard_price: "6.79",
    },
    {
      group_key: "chain-mega",
      group_slug: "mega-image",
      display_name: "Mega Image",
      observation_count: 3,
      latest_observed_at: "2026-11-11T18:00:00Z",
      latest_regular_unit_price: "7.89",
      latest_regular_standard_price: "7.89",
      avg_regular_standard_price: "7.75",
      min_regular_standard_price: "7.50",
      max_regular_standard_price: "7.99",
    },
  ],
};

const insufficientComparison: ProductStoreComparisonResponse = {
  product_id: "prod-butter",
  product_name: "Irish Butter 82%",
  currency: "RON",
  standard_unit: "kg",
  group_by: "chain",
  is_sufficient: false,
  insufficiency_reason:
    "At least 2 supermarket chains with regular price observations are required (only 1 found).",
  cheapest_regular_group: null,
  stores: [
    {
      group_key: "chain-kaufland",
      group_slug: "kaufland",
      display_name: "Kaufland",
      observation_count: 1,
      latest_observed_at: "2026-11-09T12:00:00Z",
      latest_regular_unit_price: "12.50",
      latest_regular_standard_price: "62.50",
      avg_regular_standard_price: "62.50",
      min_regular_standard_price: "62.50",
      max_regular_standard_price: "62.50",
    },
  ],
};

describe("StoreComparisonView", () => {
  it("clearly explains original pre-discount regular price policy and displays standardized regular prices", () => {
    render(<StoreComparisonView comparison={sufficientComparison} />);

    // Clear policy explanation distinguishing regular base prices vs net effective spending
    expect(
      screen.getByText(/Original Pre-Discount Regular Price Comparison/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/original regular price without discounts/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/final net effective spending/i),
    ).toBeInTheDocument();

    // Cheapest regular group badge & store rows
    expect(
      screen.getByText(/Cheapest regular price: Lidl/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Best Regular Price")).toBeInTheDocument();
    expect(screen.getByText("Lidl")).toBeInTheDocument();
    expect(screen.getByText("Mega Image")).toBeInTheDocument();

    // Standardized RON/l prices displayed
    expect(screen.getByText(/6\.49\/l/)).toBeInTheDocument();
    expect(screen.getByText(/7\.89\/l/)).toBeInTheDocument();
    expect(screen.queryByTestId("insufficient-data-banner")).toBeNull();
  });

  it("displays insufficient-data warning banner with exact backend reason when is_sufficient is false", () => {
    render(<StoreComparisonView comparison={insufficientComparison} />);

    const banner = screen.getByTestId("insufficient-data-banner");
    expect(banner).toBeInTheDocument();
    expect(
      screen.getByText(/Insufficient Data for Full Store Comparison/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "At least 2 supermarket chains with regular price observations are required (only 1 found).",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/62\.50\/kg/).length).toBeGreaterThan(0);
  });
});
