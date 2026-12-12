import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authState: null as unknown,
  cookieValues: {} as Record<string, string>,
  provider: null as null | { signInWithGoogle: ReturnType<typeof vi.fn> },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mocks.cookieValues[name];
      return value ? { value } : undefined;
    },
  }),
}));

vi.mock("@/features/auth/server/provider", () => ({
  getAuthProvider: () => mocks.provider,
  getAuthState: async () => mocks.authState,
}));

vi.mock("@/features/visitor-intelligence/server/service-client", () => ({
  getVisitorCookieSecret: () => "v".repeat(32),
}));

import { NextRequest } from "next/server";
import { POST } from "@/app/visitor/link/oauth/route";
import {
  signVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";

const visitorId = "a1111111-1111-4111-8111-111111111111";

function request(
  origin = "http://localhost:3000",
  host = "localhost:3000",
) {
  return new NextRequest("http://localhost:3000/visitor/link/oauth", {
    method: "POST",
    headers: {
      host,
      origin,
      "sec-fetch-site": "same-origin",
    },
  });
}

function location(response: Response) {
  return new URL(response.headers.get("location") ?? "http://localhost");
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
  vi.stubEnv("APP_ALLOWED_ORIGINS", "");
  mocks.cookieValues = {
    [VISITOR_CONSENT_COOKIE]: "accepted",
    [VISITOR_ID_COOKIE]: signVisitorCookie("visitor", visitorId) ?? "",
  };
  mocks.authState = { status: "unauthenticated" };
  mocks.provider = {
    signInWithGoogle: vi
      .fn()
      .mockResolvedValue("https://accounts.google.com/o/oauth2/auth"),
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Visitor-link OAuth initiation", () => {
  it("starts the existing Google OAuth flow through a stable POST endpoint", async () => {
    const response = await POST(request());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "https://accounts.google.com/o/oauth2/auth",
    );
    expect(mocks.provider?.signInWithGoogle).toHaveBeenCalledWith(
      "/visitor/link",
      "http://localhost:3000",
    );
  });

  it("returns to the usable link page when OAuth initiation throws", async () => {
    mocks.provider = {
      signInWithGoogle: vi.fn().mockRejectedValue(new Error("provider failed")),
    };

    const response = await POST(request());
    const destination = location(response);

    expect(destination.pathname).toBe("/visitor/link");
    expect(destination.searchParams.get("notice")).toBe("unavailable");
  });

  it("returns safely when the OAuth provider is unavailable", async () => {
    mocks.provider = null;

    const response = await POST(request());
    const destination = location(response);

    expect(destination.pathname).toBe("/visitor/link");
    expect(destination.searchParams.get("notice")).toBe("unavailable");
  });

  it("requires consent and a verified visitor cookie before starting OAuth", async () => {
    mocks.cookieValues = {};

    const response = await POST(request());
    const destination = location(response);

    expect(destination.pathname).toBe("/visitor/link");
    expect(destination.searchParams.get("notice")).toBe("consent");
    expect(mocks.provider?.signInWithGoogle).not.toHaveBeenCalled();
  });

  it.each([
    { status: "authenticated", session: {} },
    { status: "mfa_required", session: {} },
  ])("does not start a second OAuth flow for an existing auth state", async (state) => {
    mocks.authState = state;
    const signInWithGoogle = mocks.provider?.signInWithGoogle;

    const response = await POST(request());
    const destination = location(response);

    expect(destination.pathname).toBe("/visitor/link");
    expect(destination.search).toBe("");
    expect(signInWithGoogle).not.toHaveBeenCalled();
  });

  it("rejects cross-origin initiation", async () => {
    const response = await POST(request("https://attacker.example"));

    expect(response.status).toBe(403);
    expect(mocks.provider?.signInWithGoogle).not.toHaveBeenCalled();
  });
});
