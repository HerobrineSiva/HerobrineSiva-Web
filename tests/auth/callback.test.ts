import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
}));

vi.mock("@/features/auth/server/supabase-server", () => ({
  createSupabaseServerClient: collaborators.createSupabaseServerClient,
}));

import { GET } from "@/app/auth/callback/route";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://0.0.0.0:3000");
  vi.stubEnv("APP_ALLOWED_ORIGINS", "");
  collaborators.createSupabaseServerClient.mockReset().mockResolvedValue({
    auth: {
      exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null }),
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
});
