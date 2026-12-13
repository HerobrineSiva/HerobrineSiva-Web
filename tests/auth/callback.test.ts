import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("@/features/auth/server/supabase-server", () => ({
  createSupabaseServerClient: collaborators.createSupabaseServerClient,
}));

import { GET } from "@/app/auth/callback/route";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://0.0.0.0:3000");
  vi.stubEnv("APP_ALLOWED_ORIGINS", "");
  const roleQuery = {
    select: vi.fn(() => roleQuery),
    eq: vi.fn(() => roleQuery),
    maybeSingle: collaborators.maybeSingle,
  };
  collaborators.exchangeCodeForSession.mockReset().mockResolvedValue({
    error: null,
  });
  collaborators.getUser.mockReset().mockResolvedValue({
    data: { user: { id: "owner-id" } },
    error: null,
  });
  collaborators.getSession.mockReset().mockResolvedValue({
    data: {
      session: {
        expires_at: 1_900_000_000,
        user: { id: "owner-id" },
      },
    },
    error: null,
  });
  collaborators.maybeSingle.mockReset().mockResolvedValue({
    data: { role: "owner", disabled_at: null },
    error: null,
  });
  collaborators.createSupabaseServerClient.mockReset().mockResolvedValue({
    auth: {
      exchangeCodeForSession: collaborators.exchangeCodeForSession,
      getUser: collaborators.getUser,
      getSession: collaborators.getSession,
    },
    from: vi.fn(() => roleQuery),
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("OAuth callback redirects", () => {
  it("defaults successful normal sign-in to the public Archive", async () => {
    const request = new Request(
      "http://localhost:3000/auth/callback?code=test-code&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/");
    expect(location.pathname).not.toBe("/admin");
    expect(location.pathname).not.toBe("/auth/result");
  });

  it("redirects verified authentication directly to the intended destination", async () => {
    const request = new Request(
      "http://0.0.0.0:3000/auth/callback?code=test-code&returnTo=%2Fadmin&appOrigin=http%3A%2F%2F172.16.100.64%3A3000",
    );

    const response = await GET(request);
    const location = response.headers.get("location");

    expect(response.status).toBe(307);
    const result = new URL(location ?? "");
    expect(result.origin).toBe("http://172.16.100.64:3000");
    expect(result.pathname).toBe("/admin");
    expect(result.pathname).not.toBe("/auth/result");
    expect(location).not.toContain("0.0.0.0");
  });

  it("returns an authentication failure without exposing provider error details", async () => {
    const request = new Request(
      "http://localhost:3000/auth/callback?error=access_denied&error_description=private-provider-detail&returnTo=%2Fadmin&appOrigin=http%3A%2F%2Flocalhost%3A3000",
      { headers: { "x-request-id": "auth-req-123" } },
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/auth/result");
    expect(location.searchParams.get("status")).toBe("authentication-failed");
    expect(location.searchParams.get("reason")).toBe("oauth-return-error");
    expect(location.searchParams.get("requestId")).toBe("auth-req-123");
    expect(location.toString()).not.toContain("private-provider-detail");
  });

  it("reports a missing session when the exchange succeeds but no session is available", async () => {
    collaborators.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });
    const request = new Request(
      "http://localhost:3000/auth/callback?code=valid-code&returnTo=%2Fadmin&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/auth/result");
    expect(location.searchParams.get("status")).toBe("session-missing");
    expect(location.searchParams.get("reason")).toBe("session-unavailable");
  });

  it("reports a valid session with no active database role as unauthorized", async () => {
    collaborators.maybeSingle.mockResolvedValueOnce({
      data: null,
      error: null,
    });
    const request = new Request(
      "http://localhost:3000/auth/callback?code=valid-code&returnTo=%2Fadmin&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/auth/result");
    expect(location.searchParams.get("status")).toBe("unauthorized");
    expect(location.searchParams.get("reason")).toBeNull();
  });

  it("reports an active visitor session as unauthorized for the admin archive", async () => {
    collaborators.maybeSingle.mockResolvedValueOnce({
      data: { role: "visitor", disabled_at: null },
      error: null,
    });
    const request = new Request(
      "http://localhost:3000/auth/callback?code=valid-code&returnTo=%2Fadmin&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.searchParams.get("status")).toBe("unauthorized");
  });

  it("does not grant access when role verification is unavailable", async () => {
    collaborators.maybeSingle.mockResolvedValueOnce({
      data: null,
      error: new Error("database details must not be exposed"),
    });
    const request = new Request(
      "http://localhost:3000/auth/callback?code=valid-code&returnTo=%2Fadmin&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/auth/result");
    expect(location.searchParams.get("status")).toBe(
      "authentication-failed",
    );
    expect(location.searchParams.get("reason")).toBe(
      "verification-unavailable",
    );
    expect(location.toString()).not.toContain("database details");
  });

  it("returns OAuth cancellation to the retryable visitor-link page", async () => {
    const request = new Request(
      "http://localhost:3000/auth/callback?error=access_denied&error_description=cancelled&returnTo=%2Fvisitor%2Flink&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.origin).toBe("http://localhost:3000");
    expect(location.pathname).toBe("/visitor/link");
    expect(location.searchParams.get("notice")).toBe("cancelled");
    expect(collaborators.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(collaborators.createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("returns an incomplete visitor-link callback to the page without authenticating", async () => {
    const request = new Request(
      "http://localhost:3000/auth/callback?returnTo=%2Fvisitor%2Flink&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/visitor/link");
    expect(location.searchParams.get("notice")).toBe("oauth-error");
    expect(collaborators.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(collaborators.createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("returns expired or invalid OAuth state to the visitor-link page", async () => {
    collaborators.exchangeCodeForSession.mockResolvedValueOnce({
      error: { message: "flow state not found" },
    });
    const request = new Request(
      "http://localhost:3000/auth/callback?code=expired-code&returnTo=%2Fvisitor%2Flink&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/visitor/link");
    expect(location.searchParams.get("notice")).toBe("oauth-error");
    expect(collaborators.exchangeCodeForSession).toHaveBeenCalledWith(
      "expired-code",
    );
  });

  it("recovers from a thrown callback exchange failure", async () => {
    collaborators.exchangeCodeForSession.mockRejectedValueOnce(
      new Error("OAuth state expired"),
    );
    const request = new Request(
      "http://localhost:3000/auth/callback?code=expired-code&returnTo=%2Fvisitor%2Flink&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/visitor/link");
    expect(location.searchParams.get("notice")).toBe("oauth-error");
  });

  it("keeps successful visitor-link callbacks unaffiliated with account linking", async () => {
    const request = new Request(
      "http://localhost:3000/auth/callback?code=valid-code&returnTo=%2Fvisitor%2Flink&appOrigin=http%3A%2F%2Flocalhost%3A3000",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe("/visitor/link");
    expect(location.search).toBe("");
    expect(collaborators.getSession).toHaveBeenCalled();
    expect(collaborators.exchangeCodeForSession).toHaveBeenCalledWith(
      "valid-code",
    );
  });
});
