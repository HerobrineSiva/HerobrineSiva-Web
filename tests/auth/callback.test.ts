import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}));

vi.mock("@/features/auth/server/supabase-server", () => ({
  createSupabaseServerClient: collaborators.createSupabaseServerClient,
}));

import { GET } from "@/app/auth/callback/route";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://0.0.0.0:3000");
  vi.stubEnv("APP_ALLOWED_ORIGINS", "");
  collaborators.exchangeCodeForSession.mockReset().mockResolvedValue({
    error: null,
  });
  collaborators.createSupabaseServerClient.mockReset().mockResolvedValue({
    auth: {
      exchangeCodeForSession: collaborators.exchangeCodeForSession,
    },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("OAuth callback redirects", () => {
  it("uses the allowlisted callback origin rather than the request host", async () => {
    const request = new Request(
      "http://0.0.0.0:3000/auth/callback?code=test-code&returnTo=%2Fadmin&appOrigin=http%3A%2F%2F172.16.100.64%3A3000",
    );

    const response = await GET(request);
    const location = response.headers.get("location");

    expect(response.status).toBe(307);
    expect(location).toBe("http://172.16.100.64:3000/admin");
    expect(location).not.toContain("0.0.0.0");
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
    expect(collaborators.exchangeCodeForSession).toHaveBeenCalledWith(
      "valid-code",
    );
  });
});
