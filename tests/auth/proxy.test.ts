import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type CookieEntry = {
  name: string;
  value: string;
  options: {
    httpOnly?: boolean;
    path?: string;
    sameSite?: "lax" | "strict" | "none";
  };
};

type ProxyClientOptions = {
  cookies: {
    getAll: () => Array<{ name: string; value: string }>;
    setAll: (cookies: CookieEntry[], headers: Record<string, string>) => void;
  };
};

const authMocks = vi.hoisted(() => ({
  getSupabaseAuthConfig: vi.fn(),
  getClaims: vi.fn(),
  getAll: undefined as unknown as ProxyClientOptions["cookies"]["getAll"],
  setAll: undefined as unknown as ProxyClientOptions["cookies"]["setAll"],
}));

vi.mock("@/features/auth/server/supabase-server", () => ({
  getSupabaseAuthConfig: authMocks.getSupabaseAuthConfig,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    options: ProxyClientOptions,
  ) => {
    authMocks.getAll = options.cookies.getAll;
    authMocks.setAll = options.cookies.setAll;
    return { auth: { getClaims: authMocks.getClaims } };
  },
}));

import { proxy } from "@/proxy";

describe("Supabase session refresh proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.getSupabaseAuthConfig.mockReturnValue({
      url: "https://supabase.example",
      anonKey: "public-test-key",
    });
    authMocks.getClaims.mockImplementation(async () => {
      authMocks.setAll(
        [
          {
            name: "sb-session",
            value: "refreshed-session",
            options: { httpOnly: true, path: "/", sameSite: "lax" },
          },
        ],
        {
          "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
          Expires: "0",
          Pragma: "no-cache",
        },
      );
      authMocks.setAll(
        [
          {
            name: "sb-refresh",
            value: "refreshed-refresh",
            options: { httpOnly: true, path: "/", sameSite: "lax" },
          },
        ],
        {},
      );
      return { data: { claims: {} }, error: null };
    });
  });

  it("forwards refreshed cookies and preserves Supabase headers across cookie writes", async () => {
    const request = new NextRequest("https://archive.example/admin", {
      headers: { cookie: "sb-session=stale" },
    });

    const response = await proxy(request);

    expect(authMocks.getClaims).toHaveBeenCalledOnce();
    expect(authMocks.getAll()).toEqual(
      expect.arrayContaining([
        { name: "sb-session", value: "refreshed-session" },
        { name: "sb-refresh", value: "refreshed-refresh" },
      ]),
    );
    expect(response.cookies.get("sb-session")).toMatchObject({
      value: "refreshed-session",
      httpOnly: true,
      path: "/",
      sameSite: "lax",
    });
    expect(response.cookies.get("sb-refresh")?.value).toBe("refreshed-refresh");
    expect(response.headers.get("Cache-Control")).toBe(
      "private, no-cache, no-store, must-revalidate, max-age=0",
    );
    expect(response.headers.get("Expires")).toBe("0");
    expect(response.headers.get("Pragma")).toBe("no-cache");
  });
});
