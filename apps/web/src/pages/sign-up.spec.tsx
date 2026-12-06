import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";

const mocks = vi.hoisted((): { signUpEmail: Mock; key: string | null } => ({
  signUpEmail: vi.fn(),
  key: null,
}));

vi.mock("@/env", () => ({
  env: {
    get turnstileSiteKey() {
      return mocks.key;
    },
  },
}));
vi.mock("@/components/turnstile", () => ({
  Turnstile: ({ onToken }: { onToken: (token: string | null) => void }) =>
    mocks.key ? (
      <button type="button" onClick={() => onToken("token-1")}>
        Solve check
      </button>
    ) : null,
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null }),
    signUp: { email: mocks.signUpEmail },
  },
}));

import { SignUpPage } from "./sign-up";

const open = () =>
  render(
    <MemoryRouter>
      <SignUpPage />
    </MemoryRouter>,
  );

const fill = () => {
  fireEvent.change(screen.getByLabelText("Full name"), {
    target: { value: "Ada Lovelace" },
  });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "ada@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "correct horse battery" },
  });
};

afterEach(() => {
  mocks.key = null;
  cleanup();
  vi.clearAllMocks();
});

describe("the sign-up form", () => {
  it("sends once however often it is submitted, and holds the button while it does", async () => {
    mocks.signUpEmail.mockReturnValue(new Promise(() => undefined));
    open();
    fill();
    const form = screen.getByRole("button", { name: "Create account" });
    fireEvent.click(form);
    fireEvent.click(form);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Creating account..." }),
      ).toHaveProperty("disabled", true),
    );
    expect(mocks.signUpEmail).toHaveBeenCalledTimes(1);
  });

  it("says why it failed and keeps what was typed", async () => {
    mocks.signUpEmail.mockResolvedValue({
      error: { message: "Email already in use" },
    });
    open();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Email already in use"),
    );
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe(
      "ada@example.com",
    );
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).toHaveProperty("disabled", false);
  });

  it("sends no token and has no check when no site key is set", async () => {
    mocks.signUpEmail.mockResolvedValue({ error: null });
    open();
    expect(screen.queryByText("Solve check")).toBeNull();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(mocks.signUpEmail).toHaveBeenCalledTimes(1));
    expect(mocks.signUpEmail.mock.calls[0]?.[1]).toBeUndefined();
  });

  it("holds the button until the check is solved, then sends its token", async () => {
    mocks.key = "site-key-1";
    mocks.signUpEmail.mockResolvedValue({ error: null });
    open();
    fill();
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByText("Solve check"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(mocks.signUpEmail).toHaveBeenCalledTimes(1));
    expect(mocks.signUpEmail.mock.calls[0]?.[1]).toEqual({
      headers: { "x-captcha-response": "token-1" },
    });
  });
});
