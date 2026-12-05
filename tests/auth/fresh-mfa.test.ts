import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  getSupabaseAuthConfig: vi.fn(),
}));

vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: collaborators.requireAdmin,
}));
vi.mock("@/features/auth/server/supabase-server", () => ({
  createSupabaseServerClient: collaborators.createSupabaseServerClient,
  getSupabaseAuthConfig: collaborators.getSupabaseAuthConfig,
}));

import { requireFreshAdminMfa } from "@/features/auth/server/fresh-mfa";
import { getAuthProvider } from "@/features/auth/server/provider";

const userId = "a1111111-1111-4111-8111-111111111111";
const factorId = "b2222222-2222-4222-8222-222222222222";
const session = {
  subject: userId,
  role: "owner" as const,
  expiresAt: "2026-11-22T00:00:00.000Z",
  aal: 2,
};
const user = { id: userId };
type TestFactor = {
  id: string;
  factor_type: "totp" | "phone";
  status: "verified" | "unverified";
  created_at: string;
  updated_at: string;
};
const factor: TestFactor = {
  id: factorId,
  factor_type: "totp",
  status: "verified",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

function createAuthClient(options: {
  userIds?: string[];
  factors?: TestFactor[];
  factorError?: { message: string } | null;
  challengeError?: { message: string; status?: number } | null;
  aal?: "aal1" | "aal2";
} = {}) {
  let userIndex = 0;
  const userIds = options.userIds ?? [userId, userId];
  const auth = {
    getUser: vi.fn(async () => ({
      data: { user: { id: userIds[Math.min(userIndex++, userIds.length - 1)] } },
      error: null,
    })),
    mfa: {
      listFactors: vi.fn(async () => ({
        data: { all: options.factors ?? [factor] },
        error: options.factorError ?? null,
      })),
      challengeAndVerify: vi.fn(async () => ({
        data: { user },
        error: options.challengeError ?? null,
      })),
      getAuthenticatorAssuranceLevel: vi.fn(async () => ({
        data: {
          currentLevel: options.aal ?? "aal2",
          nextLevel: "aal2",
          currentAuthenticationMethods: ["password", "totp"],
        },
        error: null,
      })),
    },
  };
  return { auth };
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue(session);
  collaborators.createSupabaseServerClient.mockReset();
  collaborators.getSupabaseAuthConfig.mockReset().mockReturnValue({
    url: "https://supabase.example.test",
    anonKey: "sb_publishable_test_key",
  });
});

describe("fresh TOTP verification", () => {
  it("verifies the authenticated user's verified factor, then confirms identity and AAL2", async () => {
    const client = createAuthClient();
    collaborators.createSupabaseServerClient.mockResolvedValue(client);
    const provider = getAuthProvider();

    await expect(provider?.verifyFreshMfa?.(session, "123456")).resolves.toEqual({
      status: "verified",
    });
    expect(client.auth.mfa.listFactors).toHaveBeenCalledTimes(1);
    expect(client.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId,
      code: "123456",
    });
    expect(client.auth.getUser).toHaveBeenCalledTimes(2);
    expect(client.auth.mfa.getAuthenticatorAssuranceLevel).toHaveBeenCalledTimes(1);
    expect(client.auth.mfa.listFactors.mock.invocationCallOrder[0]).toBeLessThan(
      client.auth.mfa.challengeAndVerify.mock.invocationCallOrder[0],
    );
    expect(client.auth.mfa.challengeAndVerify.mock.invocationCallOrder[0]).toBeLessThan(
      client.auth.mfa.getAuthenticatorAssuranceLevel.mock.invocationCallOrder[0],
    );
  });

  it("requires a fresh challenge even when the supplied session is already AAL2", async () => {
    const client = createAuthClient();
    collaborators.createSupabaseServerClient.mockResolvedValue(client);
    const provider = getAuthProvider();

    await expect(provider?.verifyFreshMfa?.({ ...session, aal: 2 }, "123456")).resolves.toEqual({
      status: "verified",
    });
    expect(client.auth.mfa.challengeAndVerify).toHaveBeenCalledTimes(1);
  });

  it("does not accept an unverified or non-TOTP factor", async () => {
    const client = createAuthClient({
      factors: [
        { ...factor, status: "unverified" },
        { ...factor, id: "phone-factor", factor_type: "phone" },
      ],
    });
    collaborators.createSupabaseServerClient.mockResolvedValue(client);
    const provider = getAuthProvider();

    await expect(provider?.verifyFreshMfa?.(session, "123456")).resolves.toEqual({
      status: "unavailable",
    });
    expect(client.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("rejects a failed challenge and an AAL1 result without reporting success", async () => {
    const rejectedChallenge = createAuthClient({
      challengeError: { message: "Invalid or expired code.", status: 400 },
    });
    collaborators.createSupabaseServerClient.mockResolvedValueOnce(rejectedChallenge);
    await expect(getAuthProvider()?.verifyFreshMfa?.(session, "123456")).resolves.toEqual({
      status: "invalid",
    });
    expect(rejectedChallenge.auth.mfa.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();

    const aal1 = createAuthClient({ aal: "aal1" });
    collaborators.createSupabaseServerClient.mockResolvedValueOnce(aal1);
    await expect(getAuthProvider()?.verifyFreshMfa?.(session, "123456")).resolves.toEqual({
      status: "error",
    });
    expect(aal1.auth.mfa.challengeAndVerify).toHaveBeenCalledTimes(1);
  });

  it("reports challenge service failures as unavailable rather than invalid codes", async () => {
    const unavailableChallenge = createAuthClient({
      challengeError: { message: "Service unavailable.", status: 503 },
    });
    collaborators.createSupabaseServerClient.mockResolvedValueOnce(unavailableChallenge);

    await expect(getAuthProvider()?.verifyFreshMfa?.(session, "123456")).resolves.toEqual({
      status: "unavailable",
    });
    expect(unavailableChallenge.auth.mfa.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
  });

  it("rejects identity changes before or after challenge verification", async () => {
    const wrongInitialUser = createAuthClient({ userIds: ["another-user"] });
    collaborators.createSupabaseServerClient.mockResolvedValueOnce(wrongInitialUser);
    await expect(getAuthProvider()?.verifyFreshMfa?.(session, "123456")).resolves.toEqual({
      status: "error",
    });
    expect(wrongInitialUser.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();

    const changedUser = createAuthClient({ userIds: [userId, "another-user"] });
    collaborators.createSupabaseServerClient.mockResolvedValueOnce(changedUser);
    await expect(getAuthProvider()?.verifyFreshMfa?.(session, "123456")).resolves.toEqual({
      status: "error",
    });
  });

  it("requires exactly one six-digit code and stops when the admin session cannot be established", async () => {
    await expect(
      requireFreshAdminMfa(["123456", "654321"], "/admin/skills"),
    ).resolves.toMatchObject({ status: "invalid" });
    expect(collaborators.createSupabaseServerClient).not.toHaveBeenCalled();

    collaborators.requireAdmin.mockRejectedValueOnce(new Error("AAL1 sessions must complete sign-in MFA."));
    await expect(
      requireFreshAdminMfa(["123456"], "/admin/skills"),
    ).rejects.toThrow("AAL1 sessions");
    expect(collaborators.createSupabaseServerClient).not.toHaveBeenCalled();
  });
});
