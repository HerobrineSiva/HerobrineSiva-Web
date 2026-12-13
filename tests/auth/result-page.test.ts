import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const collaborators = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  getOAuthSessionResult: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: collaborators.redirect,
}));

vi.mock("@/features/auth/server/supabase-server", () => ({
  createSupabaseServerClient: collaborators.createSupabaseServerClient,
}));

vi.mock("@/features/auth/server/oauth-session-result", () => ({
  getOAuthSessionResult: collaborators.getOAuthSessionResult,
}));

import AuthResultPage from "@/app/auth/result/page";

beforeEach(() => {
  collaborators.redirect.mockReset().mockImplementation((destination: string) => {
    throw new Error(`NEXT_REDIRECT:${destination}`);
  });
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
    ["authentication-failed", "AUTHENTICATION FAILED"],
    ["unauthorized", "ACCESS NOT AUTHORIZED"],
    ["session-missing", "SESSION NOT ESTABLISHED"],
  ])("shows the %s status and navigation actions", async (status, heading) => {
    const markup = await renderResultPage({ status });

    expect(markup).toContain(heading);
    expect(markup).toContain("Retry Sign In");
    expect(markup).toContain("Return Home");
    expect(markup).toContain("<form");
    expect(markup).toContain('href="/"');
  });

  it("redirects verified success instead of rendering a result screen", async () => {
    await expect(renderResultPage({ status: "success" })).rejects.toThrow(
      "NEXT_REDIRECT:/",
    );

    expect(collaborators.createSupabaseServerClient).toHaveBeenCalled();
    expect(collaborators.getOAuthSessionResult).toHaveBeenCalledWith(
      {},
    );
    expect(collaborators.redirect).toHaveBeenCalledWith("/");
  });

  it.each([
    ["authentication-failed", "AUTHENTICATION FAILED"],
    ["unauthorized", "ACCESS NOT AUTHORIZED"],
    ["session-missing", "SESSION NOT ESTABLISHED"],
  ])("keeps %s on the failure result screen", async (status, heading) => {
    const markup = await renderResultPage({ status });

    expect(markup).toContain(heading);
    expect(markup).toContain("Retry Sign In");
    expect(markup).not.toContain("Continue to Archive");
    expect(collaborators.getOAuthSessionResult).not.toHaveBeenCalled();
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
