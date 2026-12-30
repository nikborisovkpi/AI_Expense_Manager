import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AssistantPage from "@/app/(app)/assistant/page";
import * as sseModule from "@/lib/sse";

function renderWithQueryClient(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("AssistantPage stream resilience (R13)", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("clears Thinking status on error, preserves conversation_id, and supports Retry", async () => {
    const streamSpy = vi
      .spyOn(sseModule, "streamAgentChat")
      .mockImplementationOnce(async ({ onEvent }) => {
        onEvent({
          event: "status",
          data: { state: "thinking", conversation_id: "conv-123" },
        });
        throw new Error("Connection dropped");
      })
      .mockImplementationOnce(async ({ onEvent }) => {
        onEvent({
          event: "message",
          data: {
            id: "msg-1",
            conversation_id: "conv-123",
            content: "Recovered answer",
            source_record_ids: [],
          },
        });
        onEvent({
          event: "done",
          data: { conversation_id: "conv-123" },
        });
      });

    renderWithQueryClient(<AssistantPage />);

    const input = screen.getByLabelText("Chat message");
    fireEvent.change(input, { target: { value: "How much did I spend?" } });
    fireEvent.submit(input.closest("form")!);

    // Error appears and Thinking indicator is gone
    expect(await screen.findByText(/Connection dropped/i)).toBeInTheDocument();
    expect(screen.queryByText("Thinking...")).not.toBeInTheDocument();

    // Retry re-sends the same prompt into the preserved conversation_id
    const retryBtn = screen.getByRole("button", { name: /retry/i });
    fireEvent.click(retryBtn);

    await waitFor(() => expect(streamSpy).toHaveBeenCalledTimes(2));
    expect(streamSpy.mock.calls[1]?.[0].payload).toEqual({
      message: "How much did I spend?",
      conversation_id: "conv-123",
    });
  });

  it("aborts active stream and clears Thinking when Stop is clicked", async () => {
    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(sseModule, "streamAgentChat").mockImplementationOnce(
      async ({ signal }) => {
        capturedSignal = signal;
        await new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      },
    );

    renderWithQueryClient(<AssistantPage />);

    const input = screen.getByLabelText("Chat message");
    fireEvent.change(input, { target: { value: "Long running question" } });
    fireEvent.submit(input.closest("form")!);

    expect(await screen.findByText("Thinking...")).toBeInTheDocument();
    const stopBtn = screen.getByRole("button", { name: /stop/i });
    fireEvent.click(stopBtn);

    await waitFor(() => {
      expect(capturedSignal?.aborted).toBe(true);
      expect(screen.queryByText("Thinking...")).not.toBeInTheDocument();
    });
  });
});
