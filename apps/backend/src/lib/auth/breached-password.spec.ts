import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { assertNotBreached, isBreachedPassword } from "./breached-password";

const suffixOf = (password: string) =>
  createHash("sha1").update(password).digest("hex").toUpperCase().slice(5);

const answer = (body: string, ok = true) =>
  vi.fn().mockResolvedValue({ ok, text: () => Promise.resolve(body) });

describe("isBreachedPassword", () => {
  it("is true when the hash suffix is listed, and sends only five characters", async () => {
    const fetcher = answer(`ABCDEF:3\r\n${suffixOf("password1234")}:9021`);
    expect(await isBreachedPassword("password1234", fetcher)).toBe(true);
    const url = String(fetcher.mock.calls[0]?.[0]);
    expect(url).toMatch(/\/range\/[0-9A-F]{5}$/);
  });

  it("is false when the suffix is absent or listed with a padding count of 0", async () => {
    expect(await isBreachedPassword("x-unique-pass", answer("ABCDEF:3"))).toBe(
      false,
    );
    expect(
      await isBreachedPassword(
        "x-unique-pass",
        answer(`${suffixOf("x-unique-pass")}:0`),
      ),
    ).toBe(false);
  });

  it("lets the password through when the service fails or is unreachable", async () => {
    expect(await isBreachedPassword("a", answer("", false))).toBe(false);
    expect(
      await isBreachedPassword("a", vi.fn().mockRejectedValue(new Error("x"))),
    ).toBe(false);
  });
});

describe("assertNotBreached", () => {
  it("refuses a listed password on sign-up and on a password change", async () => {
    const listed = vi.fn().mockResolvedValue(true);
    await expect(
      assertNotBreached("/sign-up/email", { password: "p" }, listed),
    ).rejects.toThrow(/leaked/);
    await expect(
      assertNotBreached("/change-password", { newPassword: "p" }, listed),
    ).rejects.toThrow(/leaked/);
  });

  it("lets an unlisted password and other paths through without asking", async () => {
    const unlisted = vi.fn().mockResolvedValue(false);
    await expect(
      assertNotBreached("/sign-up/email", { password: "p" }, unlisted),
    ).resolves.toBeUndefined();
    const check = vi.fn().mockResolvedValue(true);
    await assertNotBreached("/sign-in/email", { password: "p" }, check);
    expect(check).not.toHaveBeenCalled();
  });
});
