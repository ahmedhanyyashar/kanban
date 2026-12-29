import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(
  (): {
    signInEmail: ReturnType<typeof vi.fn>;
    demo: { email: string; password: string } | null;
    localDemoPassword: string | null;
  } => ({
    signInEmail: vi.fn(),
    demo: { email: "alex@example.com", password: "password1234" },
    localDemoPassword: null,
  }),
);

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null }),
    signIn: { email: mocks.signInEmail },
  },
}));
vi.mock("@/env", () => ({
  env: {
    get demo() {
      return mocks.demo;
    },
    get localDemoPassword() {
      return mocks.localDemoPassword;
    },
  },
}));

import { SignInPage } from "./sign-in";

const open = () =>
  render(
    <MemoryRouter>
      <SignInPage />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the demo sign-in", () => {
  it("offers the demo button only while a demo account is set", () => {
    open();
    expect(screen.queryByRole("button", { name: "Try the demo" })).toBeTruthy();
    cleanup();
    mocks.demo = null;
    open();
    expect(screen.queryByRole("button", { name: "Try the demo" })).toBeNull();
    mocks.demo = { email: "alex@example.com", password: "password1234" };
  });

  it("signs in once however often the button is pressed, and holds the form while it does", async () => {
    mocks.signInEmail.mockReturnValue(new Promise(() => undefined));
    open();
    const demo = screen.getByRole("button", { name: "Try the demo" });
    fireEvent.click(demo);
    fireEvent.click(demo);
    await waitFor(() => expect(demo).toHaveProperty("disabled", true));
    expect(mocks.signInEmail).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Signing in..." }),
    ).toHaveProperty("disabled", true);
  });
});

describe("the local demo sign-ins", () => {
  it("offers none unless the local demo is running", () => {
    open();
    expect(screen.queryByRole("button", { name: /Sign in as/ })).toBeNull();
  });

  it("signs in as the role that was pressed", () => {
    mocks.localDemoPassword = "password1234";
    mocks.signInEmail.mockReturnValue(new Promise(() => undefined));
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in as the admin (Maya)" }),
    );
    expect(mocks.signInEmail).toHaveBeenCalledWith({
      email: "maya@example.com",
      password: "password1234",
    });
    mocks.localDemoPassword = null;
  });
});

describe("the sign-in form", () => {
  it("sends once however often it is submitted, and holds the button while it does", async () => {
    mocks.signInEmail.mockReturnValue(new Promise(() => undefined));
    open();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "correct horse battery" },
    });
    const submit = screen.getByRole("button", { name: "Sign In" });
    fireEvent.click(submit);
    fireEvent.click(submit);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Signing in..." }),
      ).toHaveProperty("disabled", true),
    );
    expect(mocks.signInEmail).toHaveBeenCalledTimes(1);
  });
});
