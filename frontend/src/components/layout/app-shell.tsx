"use client";

import {
  Bot,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  Scale,
  ScanLine,
  Settings,
  ShoppingBag,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

export const SIDEBAR_STORAGE_KEY = "ai-expense-manager:sidebar-collapsed";
const SIDEBAR_CHANGE_EVENT = "ai-expense-manager:sidebar-change";

let fallbackCollapsed: boolean | null = null;

function subscribeSidebarCollapsed(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored !== null) return stored === "true";
  } catch {
    // Fall back to in-memory state when storage is unavailable
  }
  return fallbackCollapsed ?? false;
}

function getSidebarCollapsedServerSnapshot(): boolean {
  return false;
}

function setSidebarCollapsed(next: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    fallbackCollapsed = null;
  } catch {
    fallbackCollapsed = next;
  }
  window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
}

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const MAIN_NAV_ITEMS: readonly NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Purchases", href: "/purchases", icon: ShoppingBag },
  { label: "Receipt Scanner", href: "/receipts", icon: ScanLine },
  { label: "Products & Categories", href: "/products", icon: Package },
  { label: "Price Comparison", href: "/price-comparison", icon: Scale },
  { label: "Budgets", href: "/budgets", icon: PiggyBank },
  { label: "Shopping Lists", href: "/shopping-lists", icon: ListChecks },
  { label: "AI Assistant", href: "/assistant", icon: Bot },
  { label: "Settings", href: "/settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot,
  );

  const toggleCollapsed = () => setSidebarCollapsed(!collapsed);

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        data-collapsed={collapsed ? "true" : "false"}
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 max-w-[calc(100vw-2rem)] shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white transition-[width,transform] duration-200 lg:static lg:max-w-none lg:translate-x-0",
          collapsed && "lg:w-16",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center justify-between gap-2 border-b border-slate-200 px-4",
            collapsed && "lg:justify-center lg:gap-0 lg:px-0",
          )}
        >
          <Link
            href="/dashboard"
            className={cn(
              "flex items-center gap-2.5 font-semibold text-slate-900",
              collapsed && "lg:hidden",
            )}
            onClick={() => setMobileOpen(false)}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Wallet className="h-4 w-4" />
            </span>
            <span className="whitespace-nowrap">AI Expense Manager</span>
          </Link>
          {collapsed && (
            <button
              type="button"
              className="group relative hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none lg:flex"
              onClick={toggleCollapsed}
              aria-label="Expand sidebar"
              aria-expanded={false}
              title="Expand sidebar"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0"
              >
                <Wallet className="h-4 w-4" />
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-slate-100 text-slate-700 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </span>
            </button>
          )}
          {!collapsed && (
            <button
              type="button"
              className="hidden shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              aria-expanded={true}
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Main navigation">
          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  collapsed && "lg:justify-center lg:px-2",
                  isActive
                    ? "bg-emerald-50 text-emerald-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isActive ? "text-emerald-600" : "text-slate-400",
                  )}
                />
                <span className={cn("whitespace-nowrap", collapsed && "lg:hidden")}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        <div
          className={cn(
            "border-t border-slate-200 p-4 text-xs text-slate-500",
            collapsed && "lg:hidden",
          )}
        >
          Local single-user workspace · Strict ZDR
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-semibold text-slate-900">AI Expense Manager</span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
