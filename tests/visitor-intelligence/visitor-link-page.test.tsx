import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authState: null as unknown,
  cookieValues: {} as Record<string, string>,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mocks.cookieValues[name];
      return value ? { value } : undefined;
    },
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/features/auth/server/provider", () => ({
  getAuthState: async () => mocks.authState,
}));

vi.mock("@/features/visitor-intelligence/server/service-client", () => ({
  getVisitorCookieSecret: () => "v".repeat(32),
}));

import VisitorLinkPage from "@/app/visitor/link/page";
import {
  signVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";

const visitorId = "a1111111-1111-4111-8111-111111111111";

beforeEach(() => {
  mocks.authState = { status: "unauthenticated" };
  mocks.cookieValues = {
    [VISITOR_CONSENT_COOKIE]: "accepted",
    [VISITOR_ID_COOKIE]: signVisitorCookie("visitor", visitorId) ?? "",
  };
});

describe("Visitor-link page recovery", () => {
  it("shows sign-in again when the browser returns to the page unauthenticated", async () => {
    const page = await VisitorLinkPage({
      searchParams: Promise.resolve({}),
    });
    render(page);

    expect(
      screen.getByRole("button", { name: "Continue with Google" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Link this visitor history" }),
    ).not.toBeInTheDocument();
  });

  it("keeps an unauthenticated visitor able to retry after OAuth cancellation", async () => {
    const page = await VisitorLinkPage({
      searchParams: Promise.resolve({ notice: "cancelled" }),
    });
    render(page);

    expect(
      screen.getByText(/Google sign-in was cancelled/),
    ).toBeInTheDocument();
    const button = screen.getByRole("button", {
      name: "Continue with Google",
    });
    expect(button.closest("form")).toHaveAttribute(
      "action",
      "/visitor/link/oauth",
    );
    expect(button.closest("form")).toHaveAttribute("method", "post");
    expect(
      screen.queryByRole("button", { name: "Link this visitor history" }),
    ).not.toBeInTheDocument();
  });

  it("shows a retryable message for an incomplete OAuth callback", async () => {
    const page = await VisitorLinkPage({
      searchParams: Promise.resolve({ notice: "oauth-error" }),
    });
    render(page);

    expect(
      screen.getByText(/Google sign-in could not be completed/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continue with Google" }),
    ).toBeInTheDocument();
  });
});
