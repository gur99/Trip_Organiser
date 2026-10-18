import { describe, expect, it } from "vitest";

import {
  redirectsSignedInUsers,
  isGuestOnlyPath,
  isProtectedPath,
  safeNextPath,
  signInPathFor,
} from "./auth-routes";

describe("safeNextPath", () => {
  it.each([
    ["/", "/"],
    ["/settings", "/settings"],
    ["/trips/123?tab=group#top", "/trips/123?tab=group#top"],
    ["/onboarding", "/onboarding"],
    ["/reset-password", "/reset-password"],
  ])("keeps the same-site path %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "https://evil.example",
    "http://evil.example/path",
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "evil.example",
    "/%0d%0aLocation:%20https://evil.example".replace("%0d%0a", "\r\n"),
    "/path\twith-tab",
    "/sign-in",
    "/sign-up?next=/x",
    "/auth/confirm",
    `/${"a".repeat(600)}`,
  ])("rejects unsafe or looping target %j", (input) => {
    expect(safeNextPath(input)).toBe("/");
  });

  it("uses the provided fallback", () => {
    expect(safeNextPath("https://evil.example", "/onboarding")).toBe(
      "/onboarding",
    );
  });
});

describe("route classification", () => {
  it("treats sign-in, sign-up and forgot-password as guest-only", () => {
    expect(isGuestOnlyPath("/sign-in")).toBe(true);
    expect(isGuestOnlyPath("/sign-up")).toBe(true);
    expect(isGuestOnlyPath("/forgot-password")).toBe(true);
    expect(isGuestOnlyPath("/sign-inside")).toBe(false);
  });

  it("protects app pages but not auth or reset pages", () => {
    expect(isProtectedPath("/")).toBe(true);
    expect(isProtectedPath("/settings")).toBe(true);
    expect(isProtectedPath("/onboarding")).toBe(true);
    expect(isProtectedPath("/sign-in")).toBe(false);
    expect(isProtectedPath("/auth/confirm")).toBe(false);
    expect(isProtectedPath("/auth/callback")).toBe(false);
    expect(isProtectedPath("/reset-password")).toBe(false);
  });

  it("keeps invitation links public, so their token is never copied into ?next=", () => {
    expect(isProtectedPath("/invite")).toBe(false);
    expect(isProtectedPath(`/invite/${"A".repeat(43)}`)).toBe(false);
    expect(isProtectedPath("/invitations")).toBe(true);
    expect(isGuestOnlyPath("/invite")).toBe(false);
  });

  it("lets sign-in return to the clean invitation page", () => {
    expect(safeNextPath("/invite")).toBe("/invite");
  });
});

describe("signInPathFor", () => {
  it("adds a next parameter for deep links", () => {
    expect(signInPathFor("/settings")).toBe("/sign-in?next=%2Fsettings");
  });

  it("omits next for the home page", () => {
    expect(signInPathFor("/")).toBe("/sign-in");
  });
});

describe("redirectsSignedInUsers", () => {
  it("keeps the session-ended sign-in page reachable with stale cookies", () => {
    expect(redirectsSignedInUsers("/sign-in", "?reason=session-ended")).toBe(
      false,
    );
    expect(redirectsSignedInUsers("/sign-in", "")).toBe(true);
    expect(redirectsSignedInUsers("/sign-in", "?reason=password-changed")).toBe(
      true,
    );
    expect(redirectsSignedInUsers("/sign-up", "?reason=session-ended")).toBe(
      true,
    );
    expect(redirectsSignedInUsers("/settings", "")).toBe(false);
  });
});
