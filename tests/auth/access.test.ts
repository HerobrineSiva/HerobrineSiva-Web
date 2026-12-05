import { describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  getAuthState: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`redirect:${location}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: collaborators.redirect }));
vi.mock("@/features/auth/server/provider", () => ({
  getAuthState: collaborators.getAuthState,
}));

import { requireAdmin } from "@/features/auth/server/access";

describe("requireAdmin MFA assurance", () => {
  it("does not grant admin actions to AAL1 sessions", async () => {
    collaborators.getAuthState.mockResolvedValue({
      status: "mfa_required",
      session: {
        subject: "admin-user",
        role: "owner",
        expiresAt: "",
        aal: 1,
        mfaVerified: false,
      },
    });

    await expect(requireAdmin("/admin/skills")).rejects.toThrow(
      "redirect:/auth/mfa?returnTo=%2Fadmin%2Fskills",
    );
    expect(collaborators.redirect).toHaveBeenCalledOnce();
  });
});
