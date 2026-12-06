import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted((): { key: string | null } => ({ key: null }));

vi.mock("@/env", () => ({
  env: {
    get turnstileSiteKey() {
      return mocks.key;
    },
  },
}));

import { Turnstile } from "./turnstile";

const scripts = () =>
  document.head.querySelectorAll('script[src*="challenges.cloudflare.com"]');

beforeEach(() => {
  mocks.key = null;
});

afterEach(() => {
  cleanup();
  scripts().forEach((script) => script.remove());
});

describe("Turnstile", () => {
  it("is absent and loads nothing when no site key is set", () => {
    render(<Turnstile onToken={vi.fn()} />);
    expect(screen.queryByTestId("turnstile")).toBeNull();
    expect(scripts()).toHaveLength(0);
  });

  it("loads the script and renders the widget with the site key when one is set", async () => {
    mocks.key = "site-key-1";
    const onToken = vi.fn();
    const render_ = vi.fn(
      (_el: HTMLElement, options: { callback: (token: string) => void }) => {
        options.callback("token-1");
        return "widget-1";
      },
    );
    window.turnstile = { render: render_, remove: vi.fn() };
    render(<Turnstile onToken={onToken} />);
    expect(screen.getByTestId("turnstile")).toBeTruthy();
    await waitFor(() => expect(scripts()).toHaveLength(1));
    scripts()[0]?.dispatchEvent(new Event("load"));
    await waitFor(() => expect(onToken).toHaveBeenCalledWith("token-1"));
    expect(render_.mock.calls[0]?.[1]).toMatchObject({ sitekey: "site-key-1" });
  });
});
