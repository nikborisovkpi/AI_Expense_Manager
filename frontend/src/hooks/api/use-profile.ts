"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { queryKeys } from "@/hooks/api/query-keys";
import { apiClient, buildApiUrl } from "@/lib/api-client";
import type {
  CurrencyCode,
  Profile,
  ProfileUpdateRequest,
} from "@/types/api";

export function getProfileAvatarUrl(versionTag?: string): string {
  return buildApiUrl(
    "/profile/avatar",
    versionTag ? { v: versionTag } : undefined,
  );
}

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => apiClient.get<Profile>("/profile"),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProfileUpdateRequest) =>
      apiClient.patch<Profile>("/profile", payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.profile, updated);
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useUploadProfileAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return apiClient.post<Profile>("/profile/avatar", formData);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.profile, updated);
    },
  });
}

export function useDeleteProfileAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.delete<Profile>("/profile/avatar"),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.profile, updated);
    },
  });
}

/**
 * Currency policy hook: defaults strictly to `profile.preferred_currency ?? "RON"`
 * while allowing single-currency view selection without ever mixing currencies.
 */
export function useActiveCurrency() {
  const { data: profile, isLoading } = useProfile();
  const [selectedOverride, setSelectedOverride] = useState<CurrencyCode | null>(
    null,
  );
  const preferredCurrency: CurrencyCode = profile?.preferred_currency ?? "RON";
  const currency: CurrencyCode = selectedOverride ?? preferredCurrency;

  return {
    currency,
    preferredCurrency,
    setCurrency: setSelectedOverride,
    profile,
    isProfileLoading: isLoading,
  };
}
