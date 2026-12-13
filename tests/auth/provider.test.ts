import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  getSupabaseAuthConfig: vi.fn(),
}));

vi.mock("@/features/auth/server/supabase-server", () => ({
  createSupabaseServerClient: collaborators.createSupabaseServerClient,
  getSupabaseAuthConfig: collaborators.getSupabaseAuthConfig,
}));

import {
  getAuthProvider,
  getAuthState,
} from "@/features/auth/server/provider";

const userId = "a1111111-1111-4111-8111-111111111111";

type UserRole = string;
type UserRow = { role: UserRole; disabled_at: string | null } | null;
type ProviderOptions = {
  row?: UserRow;
  queryError?: Error | null;
  queryException?: Error;
  metadataRole?: string;
  aal?: "aal1" | "aal2";
  sessionAvailable?: boolean;
};

function createAuthClient(options: ProviderOptions = {}) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn(async () => {
      if (options.queryException) {
        throw options.queryException;
      }
      return {
        data: options.row === undefined ? { role: "visitor", disabled_at: null } : options.row,
        error: options.queryError ?? null,
      };
    }),
  };

  return {
    auth: {
      getUser: vi.fn(async () => ({
        data: {
          user: {
            id: userId,
            app_metadata:
              options.metadataRole === undefined
                ? {}
                : { role: options.metadataRole },
          },
        },
        error: null,
      })),
      getSession: vi.fn(async () => ({
        data: {
          session:
            options.sessionAvailable === false
              ? null
              : { expires_at: 1_900_000_000, user: { id: userId } },
        },
      })),
      mfa: {
        getAuthenticatorAssuranceLevel: vi.fn(async () => ({
          data: {
            currentLevel: options.aal ?? "aal2",
            currentAuthenticationMethods: [{ method: "totp" }],
          },
          error: null,
        })),
      },
    },
    from: vi.fn(() => query),
  };
}

function useAuthClient(options: ProviderOptions = {}) {
  const client = createAuthClient(options);
  collaborators.createSupabaseServerClient.mockResolvedValue(client);
  return client;
}

beforeEach(() => {
  collaborators.createSupabaseServerClient.mockReset();
  collaborators.getSupabaseAuthConfig.mockReset().mockReturnValue({
    url: "https://supabase.example.test",
    anonKey: "sb_publishable_test_key",
  });
});

describe("canonical database authentication roles", () => {
  it("does not treat a user without a persistent Supabase session as authenticated", async () => {
    useAuthClient({ sessionAvailable: false });

    await expect(getAuthProvider()?.getSession()).resolves.toBeNull();
    await expect(getAuthState()).resolves.toEqual({
      status: "unauthenticated",
    });
  });

  it.each(["admin", "owner"] as const)(
    "keeps an active database visitor as visitor with stale %s metadata",
    async (metadataRole) => {
      useAuthClient({ metadataRole });

      await expect(getAuthProvider()?.getSession()).resolves.toMatchObject({
        role: "visitor",
        mfaRequired: false,
      });
    },
  );

  it("keeps a demoted visitor nonprivileged when privileged metadata remains", async () => {
    useAuthClient({
      row: { role: "visitor", disabled_at: null },
      metadataRole: "admin",
    });

    await expect(getAuthProvider()?.getSession()).resolves.toMatchObject({
      role: "visitor",
    });
  });

  it.each(["admin", "owner"] as const)(
    "denies a missing user row despite %s metadata",
    async (metadataRole) => {
      useAuthClient({ row: null, metadataRole });

      await expect(getAuthProvider()?.getSession()).resolves.toBeNull();
      await expect(getAuthState()).resolves.toEqual({
        status: "unauthenticated",
      });
    },
  );

  it("returns an explicit auth error when the role query returns an error", async () => {
    useAuthClient({
      queryError: new Error("database unavailable"),
      metadataRole: "admin",
    });

    await expect(getAuthState()).resolves.toEqual({ status: "error" });
  });

  it("returns an explicit auth error when the role query throws", async () => {
    useAuthClient({
      queryException: new Error("connection failed"),
      metadataRole: "owner",
    });

    await expect(getAuthState()).resolves.toEqual({ status: "error" });
  });

  it("denies rows with an unexpected role", async () => {
    useAuthClient({
      row: { role: "superadmin", disabled_at: null },
      metadataRole: "owner",
    });

    await expect(getAuthProvider()?.getSession()).resolves.toBeNull();
  });

  it.each(["owner", "admin"] as const)(
    "denies a disabled canonical %s despite privileged metadata",
    async (role) => {
      useAuthClient({
        row: { role, disabled_at: "2026-12-09T00:00:00.000Z" },
        metadataRole: role,
      });

      await expect(getAuthProvider()?.getSession()).resolves.toBeNull();
    },
  );

  it.each(["owner", "admin"] as const)(
    "uses the active canonical %s role",
    async (role) => {
      useAuthClient({
        row: { role, disabled_at: null },
        metadataRole: "visitor",
      });

      await expect(getAuthProvider()?.getSession()).resolves.toMatchObject({
        role,
        mfaRequired: true,
        mfaVerified: true,
      });
    },
  );

  it("preserves MFA gating for canonical privileged sessions", async () => {
    useAuthClient({
      row: { role: "owner", disabled_at: null },
      aal: "aal1",
    });

    await expect(getAuthState()).resolves.toMatchObject({
      status: "mfa_required",
      session: { role: "owner", mfaRequired: true, mfaVerified: false },
    });
  });

  it("keeps an active canonical owner eligible for the existing MFA-gated bootstrap", async () => {
    useAuthClient({
      row: { role: "owner", disabled_at: null },
      aal: "aal2",
    });

    await expect(getAuthState()).resolves.toMatchObject({
      status: "authenticated",
      session: { role: "owner", mfaRequired: true, mfaVerified: true },
    });
  });
});
