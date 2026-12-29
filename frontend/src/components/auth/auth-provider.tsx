"use client";

import type { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  getSupabaseBrowserClient,
  isSupabaseAuthConfigured,
} from "@/lib/supabase";

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  isAuthEnabled: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  isLoading: false,
  isAuthEnabled: false,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const isAuthEnabled = isSupabaseAuthConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isAuthEnabled);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthEnabled) {
      return;
    }

    const client = getSupabaseBrowserClient();
    if (!client) {
      return;
    }

    let active = true;

    void client.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextSession = data.session ?? null;
      lastUserIdRef.current = nextSession?.user?.id ?? null;
      setSession(nextSession);
      setIsLoading(false);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      const nextUserId = nextSession?.user?.id ?? null;
      if (lastUserIdRef.current !== nextUserId) {
        queryClient.clear();
        lastUserIdRef.current = nextUserId;
      }
      setSession(nextSession ?? null);
      setIsLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [isAuthEnabled, queryClient]);

  const signOut = useCallback(async () => {
    const client = getSupabaseBrowserClient();
    if (client) {
      await client.auth.signOut();
    }
    queryClient.clear();
    setSession(null);
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isLoading,
        isAuthEnabled,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { session, isLoading, isAuthEnabled } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isAuthEnabled && !isLoading && !session) {
      router.replace("/login");
    }
  }, [isAuthEnabled, isLoading, session, router]);

  if (!isAuthEnabled) {
    return <>{children}</>;
  }

  if (isLoading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
