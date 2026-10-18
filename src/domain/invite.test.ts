import { describe, expect, it } from "vitest";

import {
  INVITE_COOKIE_MAX_AGE_SECONDS,
  INVITE_PATH,
  invitePath,
  isInviteToken,
} from "./invite";

const TOKEN = "WM3PGorpB5MfTgnBdhnA1GHuoX7ZwQss8vTz4YFDnIs";

describe("isInviteToken", () => {
  it("accepts 43 base64url characters (256 bits, no padding)", () => {
    expect(isInviteToken(TOKEN)).toBe(true);
    expect(isInviteToken("-_" + "a".repeat(41))).toBe(true);
  });

  it.each([
    ["too short", TOKEN.slice(1)],
    ["too long", TOKEN + "A"],
    ["padded", TOKEN.slice(1) + "="],
    ["standard base64", "+/" + "a".repeat(41)],
    ["whitespace", ` ${TOKEN.slice(1)}`],
    ["a path", `../${"a".repeat(40)}`],
    ["empty", ""],
  ])("rejects %s", (_label, value) => {
    expect(isInviteToken(value)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(isInviteToken(undefined)).toBe(false);
    expect(isInviteToken(null)).toBe(false);
    expect(isInviteToken(42)).toBe(false);
  });
});

describe("invitation paths", () => {
  it("builds the shareable path under /invite", () => {
    expect(invitePath(TOKEN)).toBe(`/invite/${TOKEN}`);
    expect(INVITE_PATH).toBe("/invite");
  });

  it("remembers an opened link for 24 hours (D42)", () => {
    expect(INVITE_COOKIE_MAX_AGE_SECONDS).toBe(86_400);
  });
});
