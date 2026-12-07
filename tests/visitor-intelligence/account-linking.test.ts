import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: {} as Record<string, string>,
  authState: null as unknown,
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mocks.cookies[name];
      return value ? { value } : undefined;
    },
  }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: vi.fn(),
}));

vi.mock("@/features/auth/server/provider", () => ({
  getAuthProvider: vi.fn(),
  getAuthState: () => mocks.authState,
}));

vi.mock("@/features/visitor-intelligence/server/service-client", () => ({
  getVisitorCookieSecret: () => "v".repeat(32),
  getVisitorServiceClient: () => ({ rpc: mocks.rpc }),
}));

vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: vi.fn(),
}));

import { linkVisitorHistoryAction } from "@/features/visitor-intelligence/server/actions";
import {
  signVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";

const visitorId = "a1111111-1111-4111-8111-111111111111";

function confirmedFormData() {
  const formData = new FormData();
  formData.set("confirmLink", "on");
  return formData;
}

beforeEach(() => {
  mocks.cookies = {
    [VISITOR_CONSENT_COOKIE]: "accepted",
    [VISITOR_ID_COOKIE]: signVisitorCookie("visitor", visitorId) ?? "",
  };
  mocks.authState = {
    status: "authenticated",
    session: {
      subject: "b2222222-2222-4222-8222-222222222222",
      role: "visitor",
      provider: "google",
      mfaVerified: false,
    },
  };
  mocks.rpc.mockReset().mockResolvedValue({ data: "linked", error: null });
  mocks.revalidatePath.mockClear();
});

describe("Voluntary account linking", () => {
  it("requires explicit confirmation and consent", async () => {
    const unconfirmed = await linkVisitorHistoryAction(
      { status: "idle", message: "" },
      new FormData(),
    );
    expect(unconfirmed.status).toBe("error");
    expect(mocks.rpc).not.toHaveBeenCalled();

    delete mocks.cookies[VISITOR_CONSENT_COOKIE];
    const noConsent = await linkVisitorHistoryAction(
      { status: "idle", message: "" },
      confirmedFormData(),
    );
    expect(noConsent.status).toBe("error");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("does not link history for unauthenticated or unverified admin accounts", async () => {
    mocks.authState = { status: "unauthenticated" };
    const unauthenticated = await linkVisitorHistoryAction(
      { status: "idle", message: "" },
      confirmedFormData(),
    );
    expect(unauthenticated.status).toBe("error");

    mocks.authState = {
      status: "authenticated",
      session: {
        subject: "b2222222-2222-4222-8222-222222222222",
        role: "admin",
        provider: "google",
        mfaVerified: false,
      },
    };
    const unverifiedAdmin = await linkVisitorHistoryAction(
      { status: "idle", message: "" },
      confirmedFormData(),
    );
    expect(unverifiedAdmin.status).toBe("error");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("links only the signed visitor id to the authenticated subject after confirmation", async () => {
    const result = await linkVisitorHistoryAction(
      { status: "idle", message: "" },
      confirmedFormData(),
    );

    expect(result.status).toBe("success");
    expect(mocks.rpc).toHaveBeenCalledWith("link_visitor_account", {
      p_visitor_id: visitorId,
      p_account_id: "b2222222-2222-4222-8222-222222222222",
      p_provider: "google",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/guestbook");
  });
});
