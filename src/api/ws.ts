import type { GenerationEvent } from "@/types/websocket.types";

/**
 * Abstract transport for live generation events.
 *
 * The same interface is implemented by:
 *   - mockGenerationTransport (current, drives the timer-based simulator)
 *   - realGenerationTransport (future, opens a real WebSocket to backend)
 *
 * Swap is a one-line change in `subscribeToGeneration`: read NEXT_PUBLIC_WS_URL.
 */
export interface GenerationTransport {
  subscribe(jobId: string, onEvent: (event: GenerationEvent) => void): () => void;
}

let activeTransport: GenerationTransport | null = null;

export function setGenerationTransport(transport: GenerationTransport): void {
  activeTransport = transport;
}

export function getGenerationTransport(): GenerationTransport {
  if (!activeTransport) {
    throw new Error("Generation transport not initialized");
  }
  return activeTransport;
}

export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000/api";

/**
 * Future real-WS implementation. Wired up but not active until the backend
 * exists. To enable: in providers.tsx call setGenerationTransport(realGenerationTransport)
 * instead of the mock.
 */
export const realGenerationTransport: GenerationTransport = {
  subscribe(jobId, onEvent) {
    const ws = new WebSocket(`${WS_URL}/generations/${jobId}/stream`);
    ws.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data) as GenerationEvent;
        onEvent(event);
      } catch {
        /* ignore malformed events */
      }
    };
    return () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
  },
};
