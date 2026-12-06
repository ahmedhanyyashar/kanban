import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (...args: unknown[]) => void;
const sockets: { handlers: Map<string, Handler> }[] = [];

vi.mock("socket.io-client", () => ({
  io: () => {
    const handlers = new Map<string, Handler>();
    const socket = {
      handlers,
      on: (event: string, handler: Handler) => handlers.set(event, handler),
      emit: vi.fn(),
      disconnect: vi.fn(),
    };
    sockets.push(socket);
    return socket;
  },
}));
const navigate = vi.fn();
vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("sonner", () => ({ toast: { info: vi.fn() } }));
vi.mock("@/env", () => ({ env: { VITE_API_URL: "http://api.test" } }));
vi.mock("@/lib/auth-client", () => ({
  authClient: { $store: { notify: vi.fn() } },
}));

import { useBoardRealtime } from "./use-board-realtime";

function setup() {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useBoardRealtime("b1"), { wrapper });
  const socket = sockets[sockets.length - 1];
  const fire = (event: string, ...args: unknown[]) =>
    act(() => {
      socket?.handlers.get(event)?.(...args);
    });
  return { hook, invalidate, fire };
}

describe("useBoardRealtime", () => {
  beforeEach(() => {
    sockets.length = 0;
    navigate.mockClear();
  });

  it("reports the connection as down after a drop, and fetches the board again on return", () => {
    const { hook, invalidate, fire } = setup();
    fire("connect");
    expect(hook.result.current.online).toBe(true);
    expect(invalidate).not.toHaveBeenCalled();

    fire("disconnect", "transport close");
    expect(hook.result.current.online).toBe(false);

    fire("connect");
    expect(hook.result.current.online).toBe(true);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["boards", "detail", "b1"],
    });
  });

  it("reports the connection as down when it cannot be made", () => {
    const { hook, fire } = setup();
    fire("connect_error", new Error("down"));
    expect(hook.result.current.online).toBe(false);
  });

  it("sends the person away at once when the board is deleted", () => {
    const { fire } = setup();
    fire("board:deleted", { id: "other" });
    expect(navigate).not.toHaveBeenCalled();
    fire("board:deleted", { id: "b1" });
    expect(navigate).toHaveBeenCalledWith("/dashboard");
  });
});
