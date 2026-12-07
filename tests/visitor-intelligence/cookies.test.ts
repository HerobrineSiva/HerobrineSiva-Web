import { afterEach, describe, expect, it } from "vitest";
import {
  signVisitorCookie,
  verifyVisitorCookie,
} from "@/features/visitor-intelligence/server/cookies";

const visitorId = "a1111111-1111-4111-8111-111111111111";

describe("Signed visitor identity cookies", () => {
  const previousSecret = process.env.VISITOR_ANALYTICS_COOKIE_SECRET;

  afterEach(() => {
    if (previousSecret === undefined) {
      delete process.env.VISITOR_ANALYTICS_COOKIE_SECRET;
    } else {
      process.env.VISITOR_ANALYTICS_COOKIE_SECRET = previousSecret;
    }
  });

  it("signs and verifies a visitor id while binding the signature to its cookie purpose", () => {
    process.env.VISITOR_ANALYTICS_COOKIE_SECRET = "a".repeat(32);
    const signed = signVisitorCookie("visitor", visitorId);

    expect(signed).not.toBeNull();
    expect(verifyVisitorCookie("visitor", signed ?? undefined)).toBe(visitorId);
    expect(verifyVisitorCookie("session", signed ?? undefined)).toBeNull();
    expect(
      verifyVisitorCookie(
        "visitor",
        `${"b1111111-1111-4111-8111-111111111111"}.${signed?.split(".")[1]}`,
      ),
    ).toBeNull();
  });

  it("fails closed for missing or weak signing secrets and malformed ids", () => {
    process.env.VISITOR_ANALYTICS_COOKIE_SECRET = "too-short";
    expect(signVisitorCookie("visitor", visitorId)).toBeNull();
    expect(verifyVisitorCookie("visitor", `${visitorId}.invalid`)).toBeNull();

    process.env.VISITOR_ANALYTICS_COOKIE_SECRET = "b".repeat(32);
    expect(verifyVisitorCookie("visitor", "not-a-uuid.signature")).toBeNull();
  });
});
