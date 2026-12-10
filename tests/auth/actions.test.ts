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

import { continueWithGoogleAction } from "@/features/auth/server/actions";

const redirectError = Object.assign(new Error("redirect"), {
  digest: "NEXT_REDIRECT;push;/admin;307;",
});

beforeEach(() => {
  collaborators.getAuthProvider.mockReset();
  collaborators.redirect.mockReset().mockImplementation(() => {
    throw redirectError;
  });
});

describe("Google OAuth origin", () => {
  it("passes the browser origin into the Google OAuth provider", async () => {
    const signInWithGoogle = vi
      .fn()
      .mockResolvedValue("https://supabase.example.test/auth/v1/authorize");

    collaborators.getAuthProvider.mockReturnValue({ signInWithGoogle });

    const formData = new FormData();
    formData.set("returnTo", "/admin");
    formData.set("appOrigin", "http://172.16.100.64:3000");

    await expect(continueWithGoogleAction(formData)).rejects.toBe(
      redirectError,
    );

    expect(signInWithGoogle).toHaveBeenCalledWith(
      "/admin",
      "http://172.16.100.64:3000",
    );
  });
});