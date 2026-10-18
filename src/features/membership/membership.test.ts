import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../../../next.config";
import { acceptOutcome, membershipErrorKey } from "./errors";
import { INVITE_COOKIE, inviteLinkResponse } from "./invite-cookie";

vi.mock("server-only", () => ({}));

const TOKEN = "WM3PGorpB5MfTgnBdhnA1GHuoX7ZwQss8vTz4YFDnIs";

describe("the invitation link response", () => {
  it("moves the token into an httpOnly cookie and redirects to the clean page", () => {
    const response = inviteLinkResponse(TOKEN);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/invite");

    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${INVITE_COOKIE}=${TOKEN}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=86400/);
  });

  it("keeps the token out of referrers, caches and search engines", () => {
    const response = inviteLinkResponse(TOKEN);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
    expect(response.headers.get("location")).not.toContain(TOKEN);
  });

  it("stores nothing for a malformed token (the page then shows the generic error)", () => {
    const response = inviteLinkResponse("not-a-token");
    expect(response.status).toBe(303);
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).not.toContain("not-a-token");
    expect(cookie).toMatch(/Max-Age=0/);
  });
});

describe("the invitation cookie in production", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("is Secure and uses the __Host- prefix (bound to this exact origin)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const production = await import("./invite-cookie");
    expect(production.INVITE_COOKIE).toBe("__Host-invite");
    const cookie =
      production.inviteLinkResponse(TOKEN).headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^__Host-invite=/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).not.toMatch(/Domain=/i);
  });

  it("is removed with the same attributes (browsers ignore anything else)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const production = await import("./invite-cookie");
    const cookie =
      production.inviteLinkResponse("bad").headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^__Host-invite=;/);
    expect(cookie).toMatch(/Max-Age=0/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/Path=\//);
  });
});

describe("request logging", () => {
  it("never logs invitation links (their path holds the token)", () => {
    const logging = nextConfig.logging;
    const ignore =
      logging && typeof logging.incomingRequests === "object"
        ? (logging.incomingRequests.ignore ?? [])
        : [];
    expect(ignore.some((pattern) => pattern.test(`/invite/${TOKEN}`))).toBe(
      true,
    );
    expect(ignore.some((pattern) => pattern.test("/invite"))).toBe(false);
  });
});

describe("membership errors", () => {
  it.each([
    ["trip_not_found", "notFound"],
    ["not_owner", "notOwner"],
    ["trip_deletion_in_progress", "deletionInProgress"],
    ["invite_limit_reached", "inviteLimit"],
    ["invite_not_found", "inviteNotFound"],
    ["member_not_found", "memberNotFound"],
    ["owner_must_transfer", "ownerMustTransfer"],
  ])("maps %s to a message key", (message, key) => {
    expect(membershipErrorKey({ message })).toBe(key);
  });

  it("never shows raw database text", () => {
    expect(membershipErrorKey({ message: "relation does not exist" })).toBe(
      "unexpected",
    );
    expect(membershipErrorKey({ message: "constructor" })).toBe("unexpected");
    expect(membershipErrorKey({})).toBe("unexpected");
  });
});

describe("accept answers", () => {
  it("joins for joined and already_member", () => {
    expect(acceptOutcome("joined")).toBe("joined");
    expect(acceptOutcome("already_member")).toBe("joined");
  });

  it("gives every failure but the rate limit the same generic answer", () => {
    expect(acceptOutcome("invalid")).toBe("invalid");
    expect(acceptOutcome("trip_full")).toBe("invalid");
    expect(acceptOutcome("anything else")).toBe("invalid");
    expect(acceptOutcome("rate_limited")).toBe("rateLimited");
  });
});
