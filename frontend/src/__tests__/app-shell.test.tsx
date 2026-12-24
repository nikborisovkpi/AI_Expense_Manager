import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AppShell,
  MAIN_NAV_ITEMS,
  SIDEBAR_STORAGE_KEY,
} from "@/components/layout/app-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}));

describe("AppShell collapsible sidebar", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders expanded by default and toggles to collapsed with localStorage persistence", () => {
    render(
      <AppShell>
        <div>Page content</div>
      </AppShell>,
    );

    const aside = screen.getByRole("complementary");
    expect(aside).toHaveAttribute("data-collapsed", "false");
    expect(aside).toHaveClass("w-72");

    const brandLabel = screen.getByRole("link", { name: "AI Expense Manager" }).querySelector("span:last-child");
    expect(brandLabel).not.toBeNull();
    expect(brandLabel).not.toHaveClass("truncate", "lg:hidden");
    expect(brandLabel).toHaveClass("whitespace-nowrap");

    for (const item of MAIN_NAV_ITEMS) {
      const label = screen.getByRole("link", { name: item.label }).querySelector("span");
      expect(label).not.toBeNull();
      expect(label).not.toHaveClass("truncate", "lg:hidden");
      expect(label).toHaveClass("whitespace-nowrap");
    }

    const collapseBtn = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(collapseBtn);

    expect(aside).toHaveAttribute("data-collapsed", "true");
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("true");

    const expandBtn = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    expect(expandBtn.tagName).toBe("BUTTON");
    expect(expandBtn.closest("nav")).toBeNull();
    expect(screen.getByRole("link", { name: "AI Expense Manager" })).toHaveClass(
      "lg:hidden",
    );

    for (const item of MAIN_NAV_ITEMS) {
      const link = screen.getByRole("link", { name: item.label });
      expect(link).toHaveAttribute("title", item.label);
    }

    fireEvent.click(expandBtn);
    expect(aside).toHaveAttribute("data-collapsed", "false");
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("false");
  });

  it("restores collapsed state from localStorage on mount", () => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, "true");

    render(
      <AppShell>
        <div>Page content</div>
      </AppShell>,
    );

    const aside = screen.getByRole("complementary");
    expect(aside).toHaveAttribute("data-collapsed", "true");
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("keeps mobile navigation drawer toggle independent from desktop collapse", () => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, "true");

    render(
      <AppShell>
        <div>Page content</div>
      </AppShell>,
    );

    const aside = screen.getByRole("complementary");
    expect(aside.className).toContain("-translate-x-full");

    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(aside.className).toContain("translate-x-0");
    expect(aside).toHaveAttribute("data-collapsed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Close navigation menu" }));
    expect(aside.className).toContain("-translate-x-full");
  });
});
