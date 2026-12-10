import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  getAuthProvider: vi.fn(),
  getAuthState: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: collaborators.revalidatePath,
}));
vi.mock("next/navigation", () => ({
  redirect: collaborators.redirect,
}));
vi.mock("@/features/auth/server/provider", () => ({
  getAuthProvider: collaborators.getAuthProvider,
  getAuthState: collaborators.getAuthState,
}));

import { verifyMfaAction } from "@/features/auth/server/actions";

const redirectError = Object.assign(new Error("redirect"), {
  digest: "NEXT_REDIRECT;push;/admin;307;",
});

beforeEach(() => {
  collaborators.getAuthProvider.mockReset().mockReturnValue({
    verifyMfa: vi.fn().mockResolvedValue(true),
  });
  collaborators.getAuthState.mockReset().mockResolvedValue({
    status: "mfa_required",
    session: {
      subject: "owner-user-1",
      role: "owner",
      expiresAt: "2026-12-10T00:00:00.000Z",
      aal: 1,
      mfaVerified: false,
    },
  });
  collaborators.redirect.mockReset().mockImplementation(() => {
    throw redirectError;
  });
  collaborators.revalidatePath.mockReset();
});

describe("authentication navigation refresh", () => {
  it("revalidates the root layout after MFA succeeds before redirecting", async () => {
    const formData = new FormData();
    formData.set("code", "123456");
    formData.set("returnTo", "/admin");

    await expect(
      verifyMfaAction({ status: "idle" }, formData),
    ).rejects.toBe(redirectError);

    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(
      collaborators.revalidatePath.mock.invocationCallOrder[0],
    ).toBeLessThan(collaborators.redirect.mock.invocationCallOrder[0]);
  });
});