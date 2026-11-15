import type {
  CurrencyCode,
  ProductsQueryParams,
  PurchasesQueryParams,
} from "@/types/api";

export const queryKeys = {
  profile: ["profile"] as const,
  categories: (includeInactive = false) =>
    ["categories", { includeInactive }] as const,
  categoriesTree: ["categories", "tree"] as const,
  storeChains: ["store-chains"] as const,
  stores: (includeInactive = false) => ["stores", { includeInactive }] as const,
  products: (params?: ProductsQueryParams) =>
    ["products", params ?? {}] as const,
  productPriceHistory: (productId: string, currency: CurrencyCode) =>
    ["products", productId, "price-history", currency] as const,
  productStoreComparison: (
    productId: string,
    currency: CurrencyCode,
    groupBy: "chain" | "branch",
  ) => ["products", productId, "store-comparison", currency, groupBy] as const,
  productAliases: (status?: string) =>
    ["product-aliases", { status: status ?? "all" }] as const,
  purchases: (params?: PurchasesQueryParams) =>
    ["purchases", params ?? {}] as const,
  purchaseDetail: (purchaseId: string) => ["purchases", purchaseId] as const,
  purchaseItems: (purchaseId: string) =>
    ["purchases", purchaseId, "items"] as const,
  receipts: (status?: string) =>
    ["receipts", { status: status ?? "all" }] as const,
  receiptStatus: (receiptId: string) =>
    ["receipts", receiptId, "status"] as const,
  receiptResult: (receiptId: string) =>
    ["receipts", receiptId, "result"] as const,
  budgets: ["budgets"] as const,
  budgetsStatus: ["budgets", "status"] as const,
  analyticsSummary: (currency: CurrencyCode) =>
    ["analytics", "summary", currency] as const,
  analyticsCategories: (currency: CurrencyCode) =>
    ["analytics", "categories", currency] as const,
  analyticsHousehold: (currency: CurrencyCode) =>
    ["analytics", "household-spending", currency] as const,
  analyticsStores: (currency: CurrencyCode) =>
    ["analytics", "stores", currency] as const,
  analyticsTrends: (currency: CurrencyCode, months = 6) =>
    ["analytics", "trends", currency, months] as const,
  analyticsTopProducts: (
    currency: CurrencyCode,
    sortBy: "spending" | "frequency" = "spending",
  ) => ["analytics", "top-products", currency, sortBy] as const,
  analyticsPriceChanges: (currency: CurrencyCode) =>
    ["analytics", "price-changes", currency] as const,
  dashboardInsights: (currency: CurrencyCode) =>
    ["dashboard", "insights", currency] as const,
  shoppingLists: ["shopping-lists"] as const,
  shoppingListDetail: (listId: string) => ["shopping-lists", listId] as const,
  conversations: ["agent", "conversations"] as const,
  conversationDetail: (conversationId: string) =>
    ["agent", "conversations", conversationId] as const,
};
