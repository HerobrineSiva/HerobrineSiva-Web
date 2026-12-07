import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import VisitorDetailsPage from "@/app/admin/guestbook/[visitorId]/page";

const mocks = vi.hoisted(() => ({
  getVisitorDetails: vi.fn(),
  deleteVisitorHistoryAction: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
}));

vi.mock("@/features/visitor-intelligence/server/admin-repository", () => ({
  getVisitorDetails: mocks.getVisitorDetails,
}));

vi.mock("@/features/visitor-intelligence/server/actions", () => ({
  deleteVisitorHistoryAction: mocks.deleteVisitorHistoryAction,
}));

describe("Visitor detail timeline", () => {
  it("shows ordered page activity, identity state, and a separate confirmed delete form", async () => {
    mocks.getVisitorDetails.mockResolvedValue({
      status: "ready",
      visitor: {
        id: "a1111111-1111-4111-8111-111111111111",
        identityStatus: "account_linked",
        firstSeenAt: "2026-12-01T10:00:00Z",
        lastSeenAt: "2026-12-06T10:00:00Z",
        totalSessions: 2,
        totalPageViews: 2,
        deviceCategory: "desktop",
        browserName: "Chrome",
        browserVersion: "124",
        operatingSystem: "Windows",
        linkedAccount: {
          provider: "google",
          linkedAt: "2026-12-06T09:00:00Z",
        },
        sessions: [
          {
            id: "b2222222-2222-4222-8222-222222222222",
            startedAt: "2026-12-06T09:00:00Z",
            lastActivityAt: "2026-12-06T09:05:00Z",
            endedAt: "2026-12-06T09:05:00Z",
            isActive: false,
            browserName: "Chrome",
            browserVersion: "124",
            operatingSystem: "Windows",
            deviceCategory: "desktop",
            referrerSource: null,
            pageViewCount: 2,
            pageViews: [
              {
                id: "c3333333-3333-4333-8333-333333333333",
                sequenceNumber: 1,
                pagePath: "/",
                pageTitle: "Home",
                previousPagePath: null,
                viewedAt: "2026-12-06T09:00:00Z",
              },
              {
                id: "d4444444-4444-4444-8444-444444444444",
                sequenceNumber: 2,
                pagePath: "/projects/[project]",
                pageTitle: "Project details",
                previousPagePath: "/",
                viewedAt: "2026-12-06T09:05:00Z",
              },
            ],
          },
          {
            id: "e5555555-5555-4555-8555-555555555555",
            startedAt: "2026-12-07T09:00:00Z",
            lastActivityAt: "2026-12-07T09:05:00Z",
            endedAt: null,
            isActive: true,
            browserName: "Firefox",
            browserVersion: "133",
            operatingSystem: "Linux",
            deviceCategory: "desktop",
            referrerSource: null,
            pageViewCount: 0,
            pageViews: [],
          },
        ],
      },
    });

    render(
      await VisitorDetailsPage({
        params: Promise.resolve({
          visitorId: "a1111111-1111-4111-8111-111111111111",
        }),
      }),
    );

    expect(screen.getByText("Account linked")).toBeInTheDocument();
    expect(screen.getByText(/^google · /)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Navigation timeline" }))
      .toBeInTheDocument();
    expect(screen.getByText(/2 page views/)).toBeInTheDocument();
    expect(screen.getByText("/projects/[project]")).toBeInTheDocument();
    expect(screen.getByText("From /")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText(/^Ended /)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Delete visitor history" }))
      .toBeInTheDocument();
    expect(screen.getByLabelText("Type DELETE to confirm")).toHaveAttribute(
      "pattern",
      "DELETE",
    );
  });
});
