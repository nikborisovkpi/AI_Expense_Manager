"use client";

import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  FolderTree,
  Link2,
  Package,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CurrencySelector } from "@/components/ui/currency-selector";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/ui/status-states";
import {
  useActiveCurrency,
  useCategories,
  useCategoriesTree,
  useConfirmProductAlias,
  useCreateCategory,
  useCreateProduct,
  useDeleteCategory,
  useDeleteProduct,
  useProductAliases,
  useProductPriceHistory,
  useProducts,
  useRejectProductAlias,
  useStoreChains,
  useStores,
  useUpdateCategory,
  useUpdateProduct,
} from "@/hooks/api";
import {
  formatDate,
  formatUnitPrice,
  toNumber,
} from "@/lib/formatters";
import {
  type CurrencyCode,
  type MacroGroup,
  PACKAGE_UNITS,
  type PackageUnit,
  type Product,
  type ProductType,
} from "@/types/api";

function ProductPriceHistoryExpander({
  productId,
  currency,
}: {
  productId: string;
  currency: CurrencyCode;
}) {
  const { data, isLoading, error } = useProductPriceHistory(
    productId,
    currency,
  );

  if (isLoading) {
    return (
      <LoadingState
        label="Loading price history..."
        className="border-0 py-4"
      />
    );
  }
  if (error) {
    return <ErrorBanner error={error} />;
  }
  if (!data || data.observations.length === 0) {
    return (
      <p className="py-3 text-xs text-slate-500">
        No confirmed price observations in {currency} yet for this product.
      </p>
    );
  }

  const chartPoints = data.observations.map((obs) => ({
    date: formatDate(obs.purchase_date),
    store: obs.store_display_name ?? obs.chain_name ?? "Store",
    regularPrice: toNumber(
      obs.regular_standard_unit_price ?? obs.regular_unit_price,
    ),
    paidPrice: toNumber(obs.paid_standard_unit_price ?? obs.paid_effective_total),
  }));

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-900">
          Price History ({currency}/{data.standard_unit}) ·{" "}
          {data.observation_count} observations
        </span>
        <div className="flex flex-wrap gap-3 text-slate-600">
          <span>
            Min Regular:{" "}
            <strong>
              {formatUnitPrice(
                data.min_regular_standard_price,
                currency,
                data.standard_unit,
              )}
            </strong>
          </span>
          <span>
            Avg Regular:{" "}
            <strong>
              {formatUnitPrice(
                data.avg_regular_standard_price,
                currency,
                data.standard_unit,
              )}
            </strong>
          </span>
          <span>
            Max Regular:{" "}
            <strong>
              {formatUnitPrice(
                data.max_regular_standard_price,
                currency,
                data.standard_unit,
              )}
            </strong>
          </span>
        </div>
      </div>

      <div className="h-56 w-full rounded-lg bg-white p-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartPoints}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey="regularPrice"
              name={`Regular (${currency}/${data.standard_unit})`}
              stroke="#059669"
              strokeWidth={2}
            />
            <Line
              type="monotone"
              dataKey="paidPrice"
              name={`Effective Paid (${currency}/${data.standard_unit})`}
              stroke="#0284c7"
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  const { currency, preferredCurrency, setCurrency } = useActiveCurrency();
  const [activeTab, setActiveTab] = useState<
    "catalog" | "categories" | "aliases"
  >("catalog");

  // Product filters
  const [searchQ, setSearchQ] = useState("");
  const [filterCategoryId, setFilterCategoryId] = useState("");
  const [filterStoreId, setFilterStoreId] = useState("");
  const [filterType, setFilterType] = useState<ProductType | "">("");
  const [expandedProductId, setExpandedProductId] = useState<string | null>(
    null,
  );

  // Create / Edit Product form state
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodBrand, setProdBrand] = useState("");
  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodType, setProdType] = useState<ProductType>("consumable");
  const [prodSize, setProdSize] = useState("1");
  const [prodUnit, setProdUnit] = useState<PackageUnit>("piece");

  // Custom Category form state
  const [catName, setCatName] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [catMacro, setCatMacro] = useState<MacroGroup>("food");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");

  const categoriesQuery = useCategories();
  const treeQuery = useCategoriesTree();
  const storesQuery = useStores();
  const chainsQuery = useStoreChains();
  const productsQuery = useProducts({
    q: searchQ.trim() || undefined,
    category_id: filterCategoryId || undefined,
    store_id: filterStoreId || undefined,
    product_type: filterType || undefined,
  });
  const aliasesQuery = useProductAliases();

  const createProductMutation = useCreateProduct();
  const updateProductMutation = useUpdateProduct();
  const deleteProductMutation = useDeleteProduct();

  const createCategoryMutation = useCreateCategory();
  const updateCategoryMutation = useUpdateCategory();
  const deleteCategoryMutation = useDeleteCategory();

  const confirmAliasMutation = useConfirmProductAlias();
  const rejectAliasMutation = useRejectProductAlias();

  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data ?? [];

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProdName("");
    setProdBrand("");
    setProdCategoryId(categories[0]?.id ?? "");
    setProdType("consumable");
    setProdSize("1");
    setProdUnit("piece");
    setShowProductForm(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setProdName(prod.normalized_name);
    setProdBrand(prod.brand ?? "");
    setProdCategoryId(prod.category_id);
    setProdType(prod.product_type);
    setProdSize(String(prod.package_size));
    setProdUnit(prod.package_unit);
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodCategoryId) return;

    if (editingProduct) {
      await updateProductMutation.mutateAsync({
        id: editingProduct.id,
        payload: {
          category_id: prodCategoryId,
          normalized_name: prodName.trim(),
          brand: prodBrand.trim() || null,
          product_type: prodType,
          package_size: prodSize,
          package_unit: prodUnit,
        },
      });
    } else {
      await createProductMutation.mutateAsync({
        category_id: prodCategoryId,
        normalized_name: prodName.trim(),
        brand: prodBrand.trim() || null,
        product_type: prodType,
        package_size: prodSize,
        package_unit: prodUnit,
      });
    }
    setShowProductForm(false);
    setEditingProduct(null);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await createCategoryMutation.mutateAsync({
      name: catName.trim(),
      parent_id: catParentId || null,
      macro_group: catMacro,
    });
    setCatName("");
    setCatParentId("");
  };

  const getCategoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? "Category";
  const getChainName = (id: string) =>
    (chainsQuery.data ?? []).find((c) => c.id === id)?.canonical_name ??
    "Store Chain";
  const getProductName = (id: string) =>
    products.find((p) => p.id === id)?.normalized_name ?? id.slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Products &amp; Categories
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Normalized product catalog, 2-level category hierarchy, receipt
            alias matching, and historical price charts.
          </p>
        </div>
        <CurrencySelector
          value={currency}
          preferredCurrency={preferredCurrency}
          onChange={setCurrency}
        />
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            activeTab === "catalog"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Package className="h-4 w-4" />
          Product Catalog ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("categories")}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            activeTab === "categories"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <FolderTree className="h-4 w-4" />
          2-Level Categories
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("aliases")}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            activeTab === "aliases"
              ? "bg-emerald-600 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Link2 className="h-4 w-4" />
          Product Aliases ({(aliasesQuery.data ?? []).length})
        </button>
      </div>

      {/* TAB 1: Product Catalog */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search product or brand..."
                  aria-label="Search products"
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-sm"
                />
              </div>

              <select
                value={filterCategoryId}
                onChange={(e) => setFilterCategoryId(e.target.value)}
                aria-label="Filter products by category"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={filterStoreId}
                onChange={(e) => setFilterStoreId(e.target.value)}
                aria-label="Filter products by store"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">All Stores</option>
                {(storesQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.display_name}
                  </option>
                ))}
              </select>

              <select
                value={filterType}
                onChange={(e) =>
                  setFilterType(e.target.value as ProductType | "")
                }
                aria-label="Filter products by type"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">All Product Types</option>
                <option value="consumable">Consumable</option>
                <option value="durable">Durable</option>
              </select>
            </div>

            <button
              type="button"
              onClick={openCreateProduct}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              New Product
            </button>
          </div>

          {showProductForm && (
            <form
              onSubmit={(e) => void handleSaveProduct(e)}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingProduct ? "Edit Product" : "Create Product"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Normalized Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Whole Milk 3.5% 1L"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Brand
                  </label>
                  <input
                    type="text"
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                    placeholder="Zuzu"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Category *
                  </label>
                  <select
                    required
                    value={prodCategoryId}
                    onChange={(e) => setProdCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Type
                  </label>
                  <select
                    value={prodType}
                    onChange={(e) => setProdType(e.target.value as ProductType)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="consumable">Consumable</option>
                    <option value="durable">Durable</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Package Size
                  </label>
                  <div className="mt-1 flex gap-1">
                    <input
                      type="number"
                      step="0.001"
                      value={prodSize}
                      onChange={(e) => setProdSize(e.target.value)}
                      className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                    />
                    <select
                      value={prodUnit}
                      onChange={(e) =>
                        setProdUnit(e.target.value as PackageUnit)
                      }
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-1.5 py-1.5 text-sm"
                    >
                      {PACKAGE_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {editingProduct ? "Update Product" : "Save Product"}
                </button>
              </div>
            </form>
          )}

          {productsQuery.isLoading ? (
            <LoadingState label="Loading product catalog..." />
          ) : products.length === 0 ? (
            <EmptyState
              title="No products in catalog"
              description="Products are automatically normalized when receipts are confirmed, or you can create one manually."
            />
          ) : (
            <div className="space-y-2.5">
              {products.map((prod) => {
                const isExpanded = expandedProductId === prod.id;
                return (
                  <div
                    key={prod.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {prod.normalized_name}
                          </h3>
                          {prod.brand && (
                            <StatusBadge variant="neutral">
                              {prod.brand}
                            </StatusBadge>
                          )}
                          <StatusBadge variant="info">
                            {getCategoryName(prod.category_id)}
                          </StatusBadge>
                          <StatusBadge variant="neutral">
                            {toNumber(prod.package_size)} {prod.package_unit} →{" "}
                            {prod.standard_unit}
                          </StatusBadge>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProductId(isExpanded ? null : prod.id)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Price History
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProduct(prod)}
                          aria-label={`Edit ${prod.normalized_name}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteProductMutation.mutateAsync(prod.id)
                          }
                          aria-label={`Archive ${prod.normalized_name}`}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3">
                        <ProductPriceHistoryExpander
                          productId={prod.id}
                          currency={currency}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 2-Level Category Tree + Custom Category Form */}
      {activeTab === "categories" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            {treeQuery.isLoading ? (
              <LoadingState label="Loading category hierarchy..." />
            ) : (
              (treeQuery.data ?? []).map((root) => (
                <div
                  key={root.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {root.name}
                      </span>
                      <StatusBadge
                        variant={
                          root.macro_group === "food" ? "success" : "info"
                        }
                      >
                        {root.macro_group}
                      </StatusBadge>
                      {root.is_system ? (
                        <StatusBadge variant="neutral">System</StatusBadge>
                      ) : (
                        <StatusBadge variant="warning">Custom</StatusBadge>
                      )}
                    </div>
                    {!root.is_system && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(root.id);
                            setEditingCatName(root.name);
                          }}
                          className="text-xs font-medium text-emerald-700 hover:underline"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteCategoryMutation.mutateAsync(root.id)
                          }
                          className="text-xs font-medium text-rose-700 hover:underline"
                        >
                          Deactivate
                        </button>
                      </div>
                    )}
                  </div>

                  {editingCatId === root.id && (
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void updateCategoryMutation.mutateAsync({
                            id: root.id,
                            payload: { name: editingCatName.trim() },
                          });
                          setEditingCatId(null);
                        }}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Save
                      </button>
                    </div>
                  )}

                  {root.children.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      {root.children.map((child) => (
                        <span
                          key={child.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
                        >
                          <span>{child.name}</span>
                          {!child.is_system && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteCategoryMutation.mutateAsync(
                                  child.id,
                                )
                              }
                              aria-label={`Deactivate ${child.name}`}
                              className="text-rose-600 hover:text-rose-800"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-4">
            <form
              onSubmit={(e) => void handleCreateCategory(e)}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Add Custom Category
              </h3>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Organic Snacks"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Parent Category (Optional Level 1)
                </label>
                <select
                  value={catParentId}
                  onChange={(e) => setCatParentId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="">Top-level Category</option>
                  {(treeQuery.data ?? []).map((root) => (
                    <option key={root.id} value={root.id}>
                      {root.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Macro Group
                </label>
                <select
                  value={catMacro}
                  onChange={(e) => setCatMacro(e.target.value as MacroGroup)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="food">Food &amp; Beverages</option>
                  <option value="household">Household Goods</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={createCategoryMutation.isPending}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                Create Custom Category
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: Product Aliases Confirm / Reject */}
      {activeTab === "aliases" && (
        <div className="space-y-3">
          {aliasesQuery.isLoading ? (
            <LoadingState label="Loading receipt aliases..." />
          ) : (aliasesQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No product aliases recorded"
              description="Aliases map store-specific receipt abbreviations to canonical catalog products."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Raw Receipt Text</th>
                      <th className="px-4 py-3">Store Chain</th>
                      <th className="px-4 py-3">Mapped Product</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(aliasesQuery.data ?? []).map((alias) => (
                      <tr key={alias.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-medium text-slate-900">
                          {alias.raw_name}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {getChainName(alias.store_chain_id)}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {getProductName(alias.product_id)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            variant={
                              alias.confirmation_status === "user_confirmed"
                                ? "success"
                                : alias.confirmation_status === "rejected"
                                  ? "danger"
                                  : "warning"
                            }
                          >
                            {alias.confirmation_status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void confirmAliasMutation.mutateAsync(alias.id)
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3 w-3" />
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void rejectAliasMutation.mutateAsync(alias.id)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <X className="h-3 w-3" />
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
