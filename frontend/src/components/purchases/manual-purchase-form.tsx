"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Calculator, Plus, Trash2, X } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { ErrorBanner } from "@/components/ui/status-states";
import { useCreatePurchase } from "@/hooks/api/use-purchases";
import { createIdempotencyKey } from "@/lib/formatters";
import {
  type Category,
  type CurrencyCode,
  PACKAGE_UNITS,
  type PackageUnit,
  type Product,
  type Store,
  SUPPORTED_CURRENCIES,
} from "@/types/api";

const itemSchema = z.object({
  raw_name: z.string().min(1, "Item name is required").max(255),
  product_id: z.string().optional(),
  category_id: z.string().optional(),
  quantity: z.number().positive("Qty > 0"),
  unit: z.enum(["piece", "pack", "pair", "g", "kg", "ml", "l"]),
  unit_price: z.number().min(0, "Price >= 0"),
  discount_amount: z.number().min(0, "Discount >= 0"),
});

const manualPurchaseSchema = z.object({
  title: z.string().min(1, "Purchase title is required").max(200),
  store_id: z.string().optional(),
  currency: z.enum(["RON", "UAH", "EUR", "USD"]),
  purchase_date: z.string().min(1, "Purchase date is required"),
  subtotal: z.number().min(0),
  discounts_total: z.number().min(0),
  container_deposit_total: z.number().min(0),
  tax_total: z.number().min(0),
  rounding_adjustment: z.number(),
  amount: z.number().min(0, "Final amount >= 0"),
  description: z.string().max(2000).optional(),
  items: z.array(itemSchema).min(1, "Add at least one line item"),
});

type ManualPurchaseFormValues = z.infer<typeof manualPurchaseSchema>;

export interface ManualPurchaseFormProps {
  defaultCurrency: CurrencyCode;
  stores: Store[];
  categories: Category[];
  products: Product[];
  onClose: () => void;
  onCreated?: () => void;
}

export function ManualPurchaseForm({
  defaultCurrency,
  stores,
  categories,
  products,
  onClose,
  onCreated,
}: ManualPurchaseFormProps) {
  const createMutation = useCreatePurchase();

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<ManualPurchaseFormValues>({
    resolver: zodResolver(manualPurchaseSchema),
    defaultValues: {
      title: "",
      store_id: "",
      currency: defaultCurrency,
      purchase_date: new Date().toISOString().slice(0, 16),
      subtotal: 0,
      discounts_total: 0,
      container_deposit_total: 0,
      tax_total: 0,
      rounding_adjustment: 0,
      amount: 0,
      description: "",
      items: [
        {
          raw_name: "",
          product_id: "",
          category_id: "",
          quantity: 1,
          unit: "piece",
          unit_price: 0,
          discount_amount: 0,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const recomputeTotals = () => {
    const vals = getValues();
    const gross = vals.items.reduce(
      (sum, it) =>
        sum + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
      0,
    );
    const discounts = vals.items.reduce(
      (sum, it) => sum + (Number(it.discount_amount) || 0),
      0,
    );
    const deposit = Number(vals.container_deposit_total) || 0;
    const rounding = Number(vals.rounding_adjustment) || 0;
    const netAmount = Math.max(0, gross - discounts + deposit + rounding);

    setValue("subtotal", Number(gross.toFixed(2)));
    setValue("discounts_total", Number(discounts.toFixed(2)));
    setValue("amount", Number(netAmount.toFixed(2)));
  };

  const onSubmit = async (values: ManualPurchaseFormValues) => {
    const isoDate = values.purchase_date.includes("T")
      ? new Date(values.purchase_date).toISOString()
      : `${values.purchase_date}T12:00:00Z`;

    await createMutation.mutateAsync({
      store_id: values.store_id || null,
      title: values.title.trim(),
      subtotal: values.subtotal.toFixed(2),
      discounts_total: values.discounts_total.toFixed(2),
      tax_total: values.tax_total.toFixed(2),
      tax_included: true,
      container_deposit_total: values.container_deposit_total.toFixed(2),
      rounding_adjustment: values.rounding_adjustment.toFixed(2),
      amount: values.amount.toFixed(2),
      currency: values.currency,
      purchase_date: isoDate,
      description: values.description?.trim() || null,
      idempotency_key: createIdempotencyKey("manual-purchase"),
      items: values.items.map((it) => {
        const lineTotal = Math.max(
          0,
          it.quantity * it.unit_price - it.discount_amount,
        );
        return {
          product_id: it.product_id || null,
          category_id: it.category_id || null,
          raw_name: it.raw_name.trim(),
          quantity: it.quantity.toFixed(3),
          unit: it.unit as PackageUnit,
          unit_price: it.unit_price.toFixed(2),
          discount_amount: it.discount_amount.toFixed(2),
          total_price: lineTotal.toFixed(2),
        };
      }),
    });

    onCreated?.();
    onClose();
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Log Manual Purchase
          </h2>
          <p className="text-xs text-slate-500">
            Record both regular unit prices and item discounts for accurate
            analytics.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close manual purchase form"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {createMutation.error && (
        <div className="mt-3">
          <ErrorBanner
            title="Could not create purchase"
            error={createMutation.error}
          />
        </div>
      )}

      <form
        onSubmit={handleSubmit((vals) => void onSubmit(vals))}
        className="mt-4 space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Purchase Title *
            </label>
            <input
              type="text"
              placeholder="e.g. Weekly Kaufland Run"
              {...register("title")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            {errors.title && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.title.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Store
            </label>
            <select
              {...register("store_id")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="">No specific store</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.display_name} ({s.chain_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Date &amp; Time *
            </label>
            <input
              type="datetime-local"
              {...register("purchase_date")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            {errors.purchase_date && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.purchase_date.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Currency *
            </label>
            <select
              {...register("currency")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Line Items */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Line Items
            </h3>
            <button
              type="button"
              onClick={() =>
                append({
                  raw_name: "",
                  product_id: "",
                  category_id: "",
                  quantity: 1,
                  unit: "piece",
                  unit_price: 0,
                  discount_amount: 0,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Item
            </button>
          </div>

          {fields.map((field, index) => (
            <div
              key={field.id}
              className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2 lg:grid-cols-7"
            >
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600">
                  Item Name *
                </label>
                <input
                  type="text"
                  placeholder="Milk 3.5% 1L"
                  {...register(`items.${index}.raw_name`)}
                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
                />
                {errors.items?.[index]?.raw_name && (
                  <p className="text-[11px] text-rose-600">
                    {errors.items[index]?.raw_name?.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Link Product
                </label>
                <select
                  {...register(`items.${index}.product_id`)}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setValue(`items.${index}.product_id`, pid);
                    const prod = products.find((p) => p.id === pid);
                    if (prod) {
                      setValue(
                        `items.${index}.raw_name`,
                        prod.normalized_name,
                      );
                      setValue(`items.${index}.category_id`, prod.category_id);
                    }
                  }}
                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="">Optional</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.normalized_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Category
                </label>
                <select
                  {...register(`items.${index}.category_id`)}
                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-1">
                <div className="w-16">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Qty
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    {...register(`items.${index}.quantity`, {
                      valueAsNumber: true,
                    })}
                    className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Unit
                  </label>
                  <select
                    {...register(`items.${index}.unit`)}
                    className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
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
                <label className="block text-[11px] font-medium text-slate-600">
                  Regular Unit Price
                </label>
                <input
                  type="number"
                  step="0.01"
                  {...register(`items.${index}.unit_price`, {
                    valueAsNumber: true,
                    onBlur: recomputeTotals,
                  })}
                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </div>

              <div className="flex items-end gap-1.5">
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Discount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    {...register(`items.${index}.discount_amount`, {
                      valueAsNumber: true,
                      onBlur: recomputeTotals,
                    })}
                    className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </div>
                {fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Remove line ${index + 1}`}
                    className="mb-0.5 rounded-md p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Summary Totals */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Purchase Summary
            </span>
            <button
              type="button"
              onClick={recomputeTotals}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Calculator className="h-3.5 w-3.5" />
              Calculate Totals
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-[11px] text-slate-600">
                Subtotal
              </label>
              <input
                type="number"
                step="0.01"
                {...register("subtotal", { valueAsNumber: true })}
                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600">
                Discounts Total
              </label>
              <input
                type="number"
                step="0.01"
                {...register("discounts_total", { valueAsNumber: true })}
                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600">
                SGR Container Deposit
              </label>
              <input
                type="number"
                step="0.01"
                {...register("container_deposit_total", {
                  valueAsNumber: true,
                })}
                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600">
                Tax / VAT
              </label>
              <input
                type="number"
                step="0.01"
                {...register("tax_total", { valueAsNumber: true })}
                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-emerald-800">
                Final Net Paid *
              </label>
              <input
                type="number"
                step="0.01"
                {...register("amount", { valueAsNumber: true })}
                className="mt-0.5 w-full rounded-md border border-emerald-400 bg-white px-2.5 py-1 text-sm font-semibold"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {createMutation.isPending ? "Saving..." : "Save Purchase"}
          </button>
        </div>
      </form>
    </div>
  );
}
