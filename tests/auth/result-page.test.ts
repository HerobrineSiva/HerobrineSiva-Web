import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const collaborators = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  getOAuthSessionResult: vi.fn(),
}));

vi.mock("@/features/auth/server/supabase-server", () => ({
  createSupabaseServerClient: collaborators.createSupabaseServerClient,
}));

vi.mock("@/features/auth/server/oauth-session-result", () => ({
  getOAuthSessionResult: collaborators.getOAuthSessionResult,
}));

import AuthResultPage from "@/app/auth/result/page";

beforeEach(() => {
  collaborators.createSupabaseServerClient.mockReset().mockResolvedValue({});
  collaborators.getOAuthSessionResult.mockReset().mockResolvedValue({
    status: "success",
  });
});

async function renderResultPage(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const element = await AuthResultPage({
    searchParams: Promise.resolve(searchParams),
  });
  return renderToStaticMarkup(element);
}

describe("authentication result page", () => {
  it.each([
    ["success", "AUTHENTICATION SUCCESSFUL"],
    ["authentication-failed", "AUTHENTICATION FAILED"],
    ["unauthorized", "ACCESS NOT AUTHORIZED"],
    ["session-missing", "SESSION NOT ESTABLISHED"],
  ])("shows the %s status and navigation actions", async (status, heading) => {
    const markup = await renderResultPage({ status });

    expect(markup).toContain(heading);
    expect(markup).toContain("Retry Sign In");
    expect(markup).toContain("Return Home");
    expect(markup).toContain("<form");
    if (status === "success") {
      expect(markup).toContain(
        'href="/auth/sign-in?returnTo=%2Fadmin"',
      );
      expect(markup).toContain("Continue to Archive");
    }
    expect(markup).toContain('href="/"');
  });

  it("rechecks a successful callback against the session on the result request", async () => {
    collaborators.getOAuthSessionResult.mockResolvedValueOnce({
      status: "session-missing",
      reason: "session-unavailable",
    });

    const markup = await renderResultPage({ status: "success" });

    expect(markup).toContain("SESSION NOT ESTABLISHED");
    expect(collaborators.createSupabaseServerClient).toHaveBeenCalled();
    expect(collaborators.getOAuthSessionResult).toHaveBeenCalledWith(
      {},
    );
  });

  it("does not render unrecognized error details from query parameters", async () => {
    const markup = await renderResultPage({
      status: "authentication-failed",
      reason: "database password leaked",
      requestId: "request-42",
    });

    expect(markup).toContain("Request ID:");
    expect(markup).toContain("request-42");
    expect(markup).not.toContain("database password leaked");
  });
});
