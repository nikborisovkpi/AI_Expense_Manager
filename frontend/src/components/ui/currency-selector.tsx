"use client";

import { Coins } from "lucide-react";
import { cn } from "@/lib/utils";
import { type CurrencyCode, SUPPORTED_CURRENCIES } from "@/types/api";

interface CurrencySelectorProps {
  value: CurrencyCode;
  preferredCurrency?: CurrencyCode;
  onChange: (currency: CurrencyCode) => void;
  className?: string;
  label?: string;
}

export function CurrencySelector({
  value,
  preferredCurrency,
  onChange,
  className,
  label = "Active currency",
}: CurrencySelectorProps) {
  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <Coins className="h-3.5 w-3.5 text-emerald-600" />
        <span>{label}:</span>
      </span>
      <div
        className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs"
        role="group"
        aria-label={label}
      >
        {SUPPORTED_CURRENCIES.map((code) => {
          const active = value === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => onChange(code)}
              aria-pressed={active}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                active
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              {code}
              {preferredCurrency === code && !active ? " *" : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}
