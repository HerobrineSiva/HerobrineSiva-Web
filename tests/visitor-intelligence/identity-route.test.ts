import { beforeEach, describe, expect, it, vi } from "vitest";

const configuration = vi.hoisted(() => ({
  cookieSecret: "i".repeat(32) as string | null,
  authState: {
    status: "unauthenticated",
  } as import("@/features/auth/types").AuthState,
}));

vi.mock("@/features/visitor-intelligence/server/service-client", () => ({
  getVisitorCookieSecret: () => configuration.cookieSecret,
}));

vi.mock("@/features/auth/server/provider", () => ({
  getAuthState: async () => configuration.authState,
}));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/visitor/identity/route";
import {
  signVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";

function request(cookie: string, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/visitor/identity", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin,
      "sec-fetch-site": "same-origin",
      cookie,
    },
  });
}

describe("Visitor identity bootstrap", () => {
  beforeEach(() => {
    configuration.cookieSecret = "i".repeat(32);
    configuration.authState = { status: "unauthenticated" };
  });

  it("does not initialize or record an owner or admin browser", async () => {
    for (const role of ["owner", "admin"] as const) {
      configuration.authState = {
        status: "authenticated",
        session: {
          subject: "test-owner",
          role,
          expiresAt: "2099-01-01T00:00:00.000Z",
        },
      };
      const response = await POST(
        request(`${VISITOR_CONSENT_COOKIE}=accepted`),
      );
      expect(response.status).toBe(204);
      expect(response.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();
    }
  });

  it("issues a signed, HttpOnly visitor cookie for the default first-visit preference", async () => {
    const response = await POST(request(`${VISITOR_CONSENT_COOKIE}=accepted`));
    const visitorCookie = response.cookies.get(VISITOR_ID_COOKIE);

    expect(response.status).toBe(200);
    expect(visitorCookie?.value).toBeTruthy();
    expect(visitorCookie?.httpOnly).toBe(true);
    expect(visitorCookie?.sameSite).toBe("lax");
    expect(
      signVisitorCookie("visitor", visitorCookie?.value?.split(".")[0] ?? ""),
    ).toBe(visitorCookie?.value);
  });

  it("reuses verified identities, initializes new visitors, and preserves declined consent", async () => {
    const visitorId = "a1111111-1111-4111-8111-111111111111";
    const signedCookie = signVisitorCookie("visitor", visitorId);
    const existing = await POST(
      request(
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signedCookie}`,
      ),
    );
    expect(existing.status).toBe(200);
    expect(existing.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();

    const newVisitor = await POST(request(""));
    expect(newVisitor.status).toBe(200);
    expect(newVisitor.cookies.get(VISITOR_ID_COOKIE)?.value).toBeTruthy();

    const declined = await POST(request(`${VISITOR_CONSENT_COOKIE}=declined`));
    expect(declined.status).toBe(204);
    expect(declined.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();

    const crossOrigin = await POST(
      request(`${VISITOR_CONSENT_COOKIE}=accepted`, "https://attacker.example"),
    );
    expect(crossOrigin.status).toBe(403);
    expect(crossOrigin.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();
  });

  it("fails closed with 503 when the visitor cookie signing secret is unavailable", async () => {
    configuration.cookieSecret = null;

    const response = await POST(request(`${VISITOR_CONSENT_COOKIE}=accepted`));

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();
  });
});
