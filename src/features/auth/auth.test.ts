import { describe, expect, it } from "vitest";

import { authErrorKey } from "./errors";
import {
  fieldErrors,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "./schemas";

describe("auth schemas", () => {
  it("normalizes the email", () => {
    const result = signInSchema.parse({
      email: "  Alice@Example.COM ",
      password: "x",
    });
    expect(result.email).toBe("alice@example.com");
  });

  it("rejects an invalid email and an empty password", () => {
    const result = signInSchema.safeParse({
      email: "not-an-email",
      password: "",
    });
    expect(result.success).toBe(false);
    expect(fieldErrors(result.error!)).toEqual({
      email: "emailInvalid",
      password: "passwordRequired",
    });
  });

  it("requires 8 to 72 characters for new passwords", () => {
    expect(
      fieldErrors(
        signUpSchema.safeParse({ email: "a@b.co", password: "short" }).error!,
      ),
    ).toEqual({
      password: "passwordTooShort",
    });
    expect(
      fieldErrors(
        signUpSchema.safeParse({ email: "a@b.co", password: "x".repeat(73) })
          .error!,
      ),
    ).toEqual({ password: "passwordTooLong" });
    expect(
      signUpSchema.safeParse({ email: "a@b.co", password: "long enough" })
        .success,
    ).toBe(true);
  });

  it("requires matching passwords on reset", () => {
    const result = resetPasswordSchema.safeParse({
      password: "long enough",
      confirmPassword: "different!",
    });
    expect(fieldErrors(result.error!)).toEqual({
      confirmPassword: "passwordsDontMatch",
    });
  });
});

describe("authErrorKey", () => {
  it.each([
    [{ code: "invalid_credentials" }, "invalidCredentials"],
    [{ code: "email_not_confirmed" }, "emailNotConfirmed"],
    [{ code: "weak_password" }, "weakPassword"],
    [{ code: "otp_expired" }, "linkInvalid"],
    [{ code: "over_request_rate_limit" }, "rateLimited"],
    [{ status: 429 }, "rateLimited"],
    [{ code: "something_new", status: 500 }, "unexpected"],
    [null, "unexpected"],
  ])("maps %j to %s", (error, key) => {
    expect(authErrorKey(error)).toBe(key);
  });
});
