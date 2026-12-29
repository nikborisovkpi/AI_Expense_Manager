import type { ReactNode } from "react";
import { AuthGate } from "@/components/auth/auth-provider";
import { AppShell } from "@/components/layout/app-shell";

export default function AppGroupLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <AppShell>{children}</AppShell>
    </AuthGate>
  );
}
