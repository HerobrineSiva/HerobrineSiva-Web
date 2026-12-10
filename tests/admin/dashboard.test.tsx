import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAdminOverviewData: vi.fn(),
}));

vi.mock("@/features/admin/server/overview", () => ({
  getAdminOverviewData: mocks.getAdminOverviewData,
}));

import { AdminDashboard } from "@/features/admin/components/admin-dashboard";

beforeEach(() => {
  mocks.getAdminOverviewData.mockReset().mockResolvedValue({
    status: "ready",
    stats: [
      { label: "Achievements", value: 1, detail: "Recorded milestones." },
      { label: "Certificates", value: 2, detail: "Credentials." },
      { label: "Projects", value: 3, detail: "Build log." },
      { label: "Skills", value: 4, detail: "Capabilities." },
    ],
  });
});

describe("admin dashboard", () => {
  it("keeps the overview and content health without rendering quick actions", async () => {
    render(await AdminDashboard());

    expect(
      screen.getByRole("heading", { name: "Records at a glance" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Progress checks" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Achievements", { exact: true }),
    ).toBeInTheDocument();
    expect(screen.getByText("1", { exact: true })).toBeInTheDocument();

    expect(screen.queryByText("QUICK ACTIONS")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Add to the legacy" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("coming soon")).not.toBeInTheDocument();
    for (const label of [
      "Add Achievement",
      "Add Project",
      "Add Certificate",
      "Add Skill",
      "Review Drafts",
    ]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });
});
