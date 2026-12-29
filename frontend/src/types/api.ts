export type CurrencyCode = "RON" | "UAH" | "EUR" | "USD";

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = [
  "RON",
  "UAH",
  "EUR",
  "USD",
] as const;

export type DecimalValue = string | number;

export type MacroGroup = "food" | "household";
export type ProductType = "consumable" | "durable";
export type PackageUnit = "piece" | "pack" | "pair" | "g" | "kg" | "ml" | "l";

export const PACKAGE_UNITS: readonly PackageUnit[] = [
  "piece",
  "pack",
  "pair",
  "g",
  "kg",
  "ml",
  "l",
] as const;

export type AliasStatus = "suggested" | "user_confirmed" | "rejected";
export type PurchaseSource = "manual" | "receipt";
export type BudgetPeriod = "monthly" | "custom";
export type ShoppingListStatus = "active" | "completed" | "archived";

export type ReceiptStatus =
  | "queued"
  | "processing"
  | "needs_review"
  | "extracted"
  | "confirmed"
  | "failed"
  | "cancelled";

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface HealthResponse {
  status: string;
  version?: string;
}

// 1. Profile
export interface ProfilePreferences {
  budget_alert_threshold_pct: number;
  budget_alerts_enabled: boolean;
  auto_refresh_insights: boolean;
}

export interface Profile {
  id: string;
  email?: string | null;
  display_name: string;
  preferred_currency: CurrencyCode;
  locale: string;
  timezone: string;
  has_avatar: boolean;
  preferences: ProfilePreferences;
  created_at: string;
  updated_at: string;
}

export interface ProfileUpdateRequest {
  display_name?: string;
  preferred_currency?: CurrencyCode;
  locale?: string;
  timezone?: string;
  preferences?: ProfilePreferences;
}

// 2. Categories
export interface Category {
  id: string;
  parent_id: string | null;
  is_system: boolean;
  macro_group: MacroGroup;
  name: string;
  slug: string;
  description?: string | null;
  icon?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CategoryTreeNode extends Category {
  children: Category[];
}

export interface CategoryCreateRequest {
  name: string;
  parent_id?: string | null;
  macro_group?: MacroGroup;
  description?: string | null;
  icon?: string | null;
}

export interface CategoryUpdateRequest {
  name?: string;
  macro_group?: MacroGroup;
  description?: string | null;
  icon?: string | null;
  is_active?: boolean;
}

// 3. Store Chains & Stores
export interface StoreChain {
  id: string;
  slug: string;
  canonical_name: string;
  country: string | null;
  is_fallback: boolean;
}

export interface Store {
  id: string;
  store_chain_id: string;
  chain_slug: string;
  chain_name: string;
  display_name: string;
  branch_name: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StoreCreateRequest {
  store_chain_id?: string | null;
  display_name: string;
  branch_name?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
}

export interface StoreUpdateRequest {
  store_chain_id?: string | null;
  display_name?: string;
  branch_name?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
}

// 4. Products, Aliases, Price History & Store Comparison
export interface Product {
  id: string;
  category_id: string;
  normalized_name: string;
  brand: string | null;
  product_type: ProductType;
  package_size: DecimalValue;
  package_unit: PackageUnit;
  standard_unit: string;
  standard_quantity: DecimalValue;
  barcode: string | null;
  description: string | null;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductsQueryParams {
  q?: string;
  category_id?: string;
  store_id?: string;
  product_type?: ProductType | "";
  include_inactive?: boolean;
}

export interface ProductCreateRequest {
  category_id: string;
  normalized_name: string;
  brand?: string | null;
  product_type?: ProductType;
  package_size?: DecimalValue;
  package_unit?: PackageUnit;
  barcode?: string | null;
  description?: string | null;
}

export interface ProductUpdateRequest {
  category_id?: string;
  normalized_name?: string;
  brand?: string | null;
  product_type?: ProductType;
  package_size?: DecimalValue;
  package_unit?: PackageUnit;
  barcode?: string | null;
  description?: string | null;
}

export interface ProductAlias {
  id: string;
  store_chain_id: string;
  product_id: string;
  raw_name: string;
  normalized_raw_name: string;
  confirmation_status: AliasStatus;
  confirmed_by_user_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PriceObservationPoint {
  purchase_id: string;
  purchase_item_id: string;
  purchase_date: string;
  currency: CurrencyCode;
  store_id: string | null;
  store_display_name: string | null;
  chain_slug: string | null;
  chain_name: string | null;
  regular_unit_price: DecimalValue;
  paid_effective_total: DecimalValue;
  quantity: DecimalValue;
  standard_unit: string | null;
  regular_standard_unit_price: DecimalValue | null;
  paid_standard_unit_price: DecimalValue | null;
}

export interface ProductPriceHistoryResponse {
  product_id: string;
  product_name: string;
  standard_unit: string;
  currency: CurrencyCode;
  observation_count: number;
  min_regular_standard_price: DecimalValue | null;
  max_regular_standard_price: DecimalValue | null;
  avg_regular_standard_price: DecimalValue | null;
  latest_regular_standard_price: DecimalValue | null;
  observations: PriceObservationPoint[];
}

export interface StorePriceComparisonRow {
  group_key: string;
  group_slug: string;
  display_name: string;
  observation_count: number;
  latest_observed_at: string;
  latest_regular_unit_price: DecimalValue;
  latest_regular_standard_price: DecimalValue | null;
  avg_regular_standard_price: DecimalValue | null;
  min_regular_standard_price: DecimalValue | null;
  max_regular_standard_price: DecimalValue | null;
}

export interface ProductStoreComparisonResponse {
  product_id: string;
  product_name: string;
  currency: CurrencyCode;
  standard_unit: string;
  group_by: "chain" | "branch";
  is_sufficient: boolean;
  insufficiency_reason: string | null;
  cheapest_regular_group: string | null;
  stores: StorePriceComparisonRow[];
}

// 5. Purchases & Purchase Items
export interface PurchaseItemCreateInput {
  product_id?: string | null;
  category_id?: string | null;
  raw_name: string;
  quantity: DecimalValue;
  unit?: PackageUnit;
  unit_price: DecimalValue;
  discount_amount?: DecimalValue;
  total_price?: DecimalValue | null;
}

export interface PurchaseItemUpdateRequest {
  product_id?: string | null;
  category_id?: string | null;
  raw_name?: string;
  quantity?: DecimalValue;
  unit?: PackageUnit;
  unit_price?: DecimalValue;
  discount_amount?: DecimalValue;
}

export interface PurchaseItem {
  id: string;
  purchase_id: string;
  product_id: string | null;
  raw_name: string;
  quantity: DecimalValue;
  unit: string;
  unit_price: DecimalValue;
  discount_amount: DecimalValue;
  total_price: DecimalValue;
  effective_total_price: DecimalValue;
  category_id_snapshot: string | null;
  parent_category_id_snapshot: string | null;
  category_name_snapshot: string | null;
  standard_unit_snapshot: string | null;
  standard_quantity_snapshot: DecimalValue | null;
  regular_standard_unit_price: DecimalValue | null;
  paid_standard_unit_price: DecimalValue | null;
  created_at: string;
}

export interface PurchaseCreateRequest {
  store_id?: string | null;
  title: string;
  subtotal: DecimalValue;
  discounts_total?: DecimalValue;
  tax_total?: DecimalValue;
  tax_included?: boolean;
  container_deposit_total?: DecimalValue;
  rounding_adjustment?: DecimalValue;
  amount: DecimalValue;
  currency: CurrencyCode;
  purchase_date: string;
  description?: string | null;
  idempotency_key?: string | null;
  items: PurchaseItemCreateInput[];
}

export interface PurchaseUpdateRequest {
  store_id?: string | null;
  title?: string;
  subtotal?: DecimalValue;
  discounts_total?: DecimalValue;
  tax_total?: DecimalValue;
  tax_included?: boolean;
  container_deposit_total?: DecimalValue;
  rounding_adjustment?: DecimalValue;
  amount?: DecimalValue;
  currency?: CurrencyCode;
  purchase_date?: string;
  description?: string | null;
}

export interface Purchase {
  id: string;
  store_id: string | null;
  store_display_name: string | null;
  title: string;
  subtotal: DecimalValue;
  discounts_total: DecimalValue;
  tax_total: DecimalValue;
  tax_included: boolean;
  container_deposit_total: DecimalValue;
  rounding_adjustment: DecimalValue;
  amount: DecimalValue;
  currency: CurrencyCode;
  purchase_date: string;
  description: string | null;
  source: PurchaseSource;
  item_count: number;
  receipt_id: string | null;
  receipt_status: string | null;
  items: PurchaseItem[];
  created_at: string;
  updated_at: string;
}

export interface PurchasesQueryParams {
  date_from?: string;
  date_to?: string;
  store_id?: string;
  category_id?: string;
  product_id?: string;
  currency?: CurrencyCode | "";
  q?: string;
}

// 6. Receipts
export interface ValidationWarning {
  field: string;
  code: string;
  severity: "warning" | "error";
  message: string;
}

export interface EditableDraftItem {
  raw_name: string;
  normalized_name: string;
  brand: string | null;
  category_id: string | null;
  category_slug: string | null;
  matched_product_id: string | null;
  alias_confidence: "confirmed" | "suggested" | "new";
  confirm_alias: boolean;
  quantity: DecimalValue;
  unit: PackageUnit;
  package_size: DecimalValue;
  package_unit: PackageUnit;
  unit_price: DecimalValue;
  discount_amount: DecimalValue;
  total_price: DecimalValue;
  confidence: number;
}

export interface EditableReceiptDraft {
  store_id: string | null;
  store_chain_id: string | null;
  store_chain_slug: string;
  store_name: string;
  branch_name: string | null;
  store_cui: string | null;
  receipt_number: string | null;
  purchase_date: string | null;
  currency: CurrencyCode;
  subtotal: DecimalValue;
  discounts_total: DecimalValue;
  tax_total: DecimalValue;
  tax_included: boolean;
  container_deposit_total: DecimalValue;
  rounding_adjustment: DecimalValue;
  total: DecimalValue;
  items: EditableDraftItem[];
}

export interface ReceiptSummary {
  id: string;
  purchase_id: string | null;
  original_filename: string | null;
  file_type: string;
  file_size_bytes: number;
  status: ReceiptStatus | string;
  attempt_count: number;
  max_attempts: number;
  extraction_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReceiptStatusResponse {
  id: string;
  status: ReceiptStatus | string;
  attempt_count: number;
  max_attempts: number;
  processing_started_at: string | null;
  processing_lease_expires_at: string | null;
  extraction_error: string | null;
  purchase_id: string | null;
  updated_at: string;
}

export interface ReceiptResult {
  id: string;
  status: ReceiptStatus | string;
  purchase_id: string | null;
  model_name: string | null;
  prompt_version?: string | null;
  extracted_data?: Record<string, unknown> | null;
  editable_draft: EditableReceiptDraft | null;
  validation_warnings: ValidationWarning[];
  extraction_error: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ReceiptConfirmRequest {
  idempotency_key: string;
  draft: EditableReceiptDraft | null;
}

// 7. Budgets
export interface BudgetCreateRequest {
  name?: string | null;
  category_id?: string | null;
  store_id?: string | null;
  amount: DecimalValue;
  currency: CurrencyCode;
  period: BudgetPeriod;
  start_date: string;
  end_date?: string | null;
}

export interface BudgetUpdateRequest {
  name?: string | null;
  category_id?: string | null;
  store_id?: string | null;
  amount?: DecimalValue;
  currency?: CurrencyCode;
  period?: BudgetPeriod;
  start_date?: string;
  end_date?: string | null;
}

export interface Budget {
  id: string;
  name: string | null;
  category_id: string | null;
  store_id: string | null;
  amount: DecimalValue;
  currency: CurrencyCode;
  period: BudgetPeriod;
  start_date: string;
  end_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudgetStatus {
  budget_id: string;
  name: string | null;
  category_id: string | null;
  category_name: string | null;
  store_id: string | null;
  store_display_name: string | null;
  currency: CurrencyCode;
  period: BudgetPeriod;
  window_start_local: string;
  window_end_local: string;
  timezone: string;
  limit_amount: DecimalValue;
  spent: DecimalValue;
  remaining: DecimalValue;
  utilization_pct: DecimalValue;
  alert_threshold_pct: number;
  is_alert: boolean;
  is_exceeded: boolean;
}

// 8. Analytics & Cached Dashboard Insights
export interface CurrencySpendingSummary {
  currency: CurrencyCode;
  total_spending: DecimalValue;
  food_spending: DecimalValue;
  household_spending: DecimalValue;
  purchase_count: number;
  average_purchase_value: DecimalValue;
}

export interface CategorySpendingRow {
  category_id: string | null;
  category_name: string;
  macro_group: MacroGroup;
  currency: CurrencyCode;
  total_spending: DecimalValue;
  item_count: number;
  share_pct: DecimalValue;
}

export interface HouseholdSpendingResponse {
  currency: CurrencyCode;
  total_household_spending: DecimalValue;
  categories: CategorySpendingRow[];
}

export interface StoreSpendingRow {
  store_id: string | null;
  store_display_name: string;
  chain_slug: string | null;
  currency: CurrencyCode;
  total_spending: DecimalValue;
  purchase_count: number;
  average_purchase_value: DecimalValue;
}

export interface MonthlyTrendPoint {
  month: string;
  currency: CurrencyCode;
  total_spending: DecimalValue;
  food_spending: DecimalValue;
  household_spending: DecimalValue;
  purchase_count: number;
}

export interface TopProductRow {
  product_id: string | null;
  product_name: string;
  currency: CurrencyCode;
  total_spending: DecimalValue;
  total_quantity: DecimalValue;
  purchase_count: number;
}

export interface PriceChangeRow {
  product_id: string;
  product_name: string;
  currency: CurrencyCode;
  standard_unit: string;
  previous_regular_price: DecimalValue;
  latest_regular_price: DecimalValue;
  abs_change: DecimalValue;
  pct_change: DecimalValue;
  previous_observed_at: string;
  latest_observed_at: string;
  observation_count: number;
}

export interface DashboardInsightContent {
  highlights?: string[];
  summary?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface DashboardInsightResponse {
  id: string | null;
  insight_type: string;
  currency: CurrencyCode;
  status: string;
  is_refreshing: boolean;
  data_version: number;
  generated_at: string | null;
  last_purchase_at: string | null;
  source_purchase_ids: string[];
  content: DashboardInsightContent;
}

// 9. Shopping Lists
export interface ShoppingListCreateRequest {
  name: string;
  store_id?: string | null;
  currency: CurrencyCode;
}

export interface ShoppingListUpdateRequest {
  name?: string;
  store_id?: string | null;
  currency?: CurrencyCode;
  status?: ShoppingListStatus;
}

export interface ShoppingListItemCreateRequest {
  product_id?: string | null;
  product_name: string;
  quantity: DecimalValue;
  unit?: PackageUnit;
  estimated_price?: DecimalValue | null;
}

export interface ShoppingListItemUpdateRequest {
  product_id?: string | null;
  product_name?: string;
  quantity?: DecimalValue;
  unit?: PackageUnit;
  estimated_price?: DecimalValue | null;
  is_purchased?: boolean;
}

export interface ShoppingListItem {
  id: string;
  shopping_list_id: string;
  product_id: string | null;
  product_name: string;
  quantity: DecimalValue;
  unit: string;
  estimated_price: DecimalValue | null;
  estimated_line_total: DecimalValue | null;
  is_estimated: boolean;
  is_purchased: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShoppingList {
  id: string;
  store_id: string | null;
  store_display_name: string | null;
  name: string;
  currency: CurrencyCode;
  status: ShoppingListStatus;
  is_estimated: boolean;
  estimated_total: DecimalValue;
  items_without_estimate_count: number;
  items: ShoppingListItem[];
  created_at: string;
  updated_at: string;
}

// 10. Agent Chat & Action Approvals
export interface AgentChatRequest {
  message: string;
  conversation_id?: string | null;
}

export interface AgentMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | string;
  content: string;
  tool_calls?: Record<string, unknown>[] | null;
  tool_results?: Record<string, unknown>[] | null;
  model_name?: string | null;
  prompt_version?: string | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  estimated_cost?: DecimalValue | null;
  latency_ms?: number | null;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  messages: AgentMessage[];
  created_at: string;
  updated_at: string;
}

export interface AgentActionDecisionRequest {
  idempotency_key: string;
}

export interface AgentAction {
  id: string;
  conversation_id: string | null;
  action_type: string;
  arguments: Record<string, unknown>;
  arguments_hash?: string;
  status: "pending" | "approved" | "executed" | "rejected" | "expired" | string;
  expires_at: string;
  approved_at?: string | null;
  executed_at?: string | null;
  result?: Record<string, unknown> | null;
  error?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AgentStatusEvent {
  state: "thinking" | "calling_tool" | string;
  conversation_id?: string;
  tool?: string;
}

export interface AgentActionRequiredEvent {
  action_id: string;
  action_type: string;
  arguments: Record<string, unknown>;
  status: string;
  expires_at: string;
}

export interface AgentMessageEvent {
  id: string;
  conversation_id: string;
  content: string;
  source_record_ids?: string[];
  model_name?: string | null;
  latency_ms?: number | null;
}

export interface AgentDoneEvent {
  conversation_id: string;
}

export type AgentSseEvent =
  | { event: "status"; data: AgentStatusEvent }
  | { event: "action_required"; data: AgentActionRequiredEvent }
  | { event: "message"; data: AgentMessageEvent }
  | { event: "done"; data: AgentDoneEvent };
