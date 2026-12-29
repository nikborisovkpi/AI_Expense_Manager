"use client";

import { useEffect, useState } from "react";
import { getAccessToken } from "@/lib/supabase";

export interface AuthenticatedBlobResult {
  blobUrl: string | null;
  isLoading: boolean;
  error: string | null;
}

interface BlobState {
  sourceUrl: string | null;
  blobUrl: string | null;
  error: string | null;
}

/**
 * Fetches a protected backend file endpoint with the current Bearer token
 * and exposes an ephemeral Blob URL that is automatically revoked on cleanup (R44).
 */
export function useAuthenticatedBlobUrl(
  url: string | null,
): AuthenticatedBlobResult {
  const [state, setState] = useState<BlobState>({
    sourceUrl: null,
    blobUrl: null,
    error: null,
  });

  useEffect(() => {
    if (!url) {
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;
    let active = true;

    void (async () => {
      try {
        const token = await getAccessToken();
        const headers = new Headers();
        if (token) {
          headers.set("Authorization", `Bearer ${token}`);
        }
        const response = await fetch(url, {
          headers,
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Failed to load file (${response.status})`);
        }
        const blob = await response.blob();
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setState({ sourceUrl: url, blobUrl: createdUrl, error: null });
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setState({
          sourceUrl: url,
          blobUrl: null,
          error: err instanceof Error ? err.message : "Failed to load file",
        });
      }
    })();

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [url]);

  if (!url) {
    return { blobUrl: null, isLoading: false, error: null };
  }

  const isLoading = state.sourceUrl !== url;
  return {
    blobUrl: isLoading ? null : state.blobUrl,
    isLoading,
    error: isLoading ? null : state.error,
  };
}
