import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VisitorAnalyticsDashboard } from "@/features/visitor-intelligence/components/visitor-analytics-dashboard";
import type { VisitorAnalyticsSummary } from "@/features/visitor-intelligence/server/admin-repository";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

const emptySummary: VisitorAnalyticsSummary = {
  totalVisitors: 0,
  newVisitors: 0,
  returningVisitors: 0,
  activeSessions: 0,
  totalPageViews: 0,
  topPages: [],
  browsers: [],
  devices: [],
  referrers: [],
  dailyActivity: [],
};

describe("Visitor analytics dashboard", () => {
  it("shows truthful empty states without inventing visitor records", () => {
    render(
      <VisitorAnalyticsDashboard
        data={{
          status: "ready",
          summary: emptySummary,
          visitors: [],
          page: 1,
          pageSize: 25,
          totalCount: 0,
          search: "",
          device: "",
          identity: "",
          browser: "",
        }}
        retentionDays={180}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Consent-based visitor analytics" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "No matching consented visitors" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("No activity recorded yet.")).toHaveLength(4);
    expect(screen.getByText("No historical activity recorded yet."))
      .toBeInTheDocument();
    expect(screen.getByText(/Records are automatically removed after 180 days/i))
      .toBeInTheDocument();
  });

  it("surfaces unavailable and migration error states", () => {
    const { rerender } = render(
      <VisitorAnalyticsDashboard
        data={{ status: "unavailable" }}
        retentionDays={180}
      />,
    );
    expect(
      screen.getByText(/authenticated database is unavailable/i),
    ).toBeInTheDocument();

    rerender(
      <VisitorAnalyticsDashboard data={{ status: "error" }} retentionDays={180} />,
    );
    expect(
      screen.getByText(/Verify that the visitor analytics migration is installed/i),
    ).toBeInTheDocument();
  });

  it("makes visitor identity and activity summaries easy to scan", () => {
    render(
      <VisitorAnalyticsDashboard
        data={{
          status: "ready",
          summary: {
            ...emptySummary,
            totalVisitors: 3,
            newVisitors: 2,
            returningVisitors: 1,
            activeSessions: 1,
            totalPageViews: 12,
            topPages: [{ path: "/projects/[project]", views: 7 }],
          },
          visitors: [
            {
              id: "a1111111-1111-4111-8111-111111111111",
              identityStatus: "anonymous",
              firstSeenAt: "2026-12-01T10:00:00Z",
              lastSeenAt: "2026-12-06T10:00:00Z",
              totalSessions: 1,
              totalPageViews: 2,
              deviceCategory: "desktop",
              browserName: "Chrome",
              browserVersion: "124",
              operatingSystem: "Windows",
            },
            {
              id: "b2222222-2222-4222-8222-222222222222",
              identityStatus: "google_verified",
              firstSeenAt: "2026-12-02T10:00:00Z",
              lastSeenAt: "2026-12-06T10:00:00Z",
              totalSessions: 2,
              totalPageViews: 5,
              deviceCategory: "mobile",
              browserName: "Safari",
              browserVersion: null,
              operatingSystem: "iOS",
            },
            {
              id: "c3333333-3333-4333-8333-333333333333",
              identityStatus: "account_linked",
              firstSeenAt: "2026-12-03T10:00:00Z",
              lastSeenAt: "2026-12-06T10:00:00Z",
              totalSessions: 3,
              totalPageViews: 5,
              deviceCategory: "tablet",
              browserName: "Firefox",
              browserVersion: "132",
              operatingSystem: "Linux",
            },
          ],
          page: 1,
          pageSize: 25,
          totalCount: 3,
          search: "",
          device: "",
          identity: "",
          browser: "",
        }}
        retentionDays={180}
      />,
    );

    const table = screen.getByRole("table");
    expect(within(table).getByText("Google verified")).toBeInTheDocument();
    expect(within(table).getByText("Account linked")).toBeInTheDocument();
    expect(within(table).getByText("Anonymous")).toBeInTheDocument();
    expect(screen.getByText("/projects/[project]")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: /search visitor id/i }))
      .toBeInTheDocument();
  });
});
