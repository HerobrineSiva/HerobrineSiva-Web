import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
}));

vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: mocks.getAdminSupabaseClient,
}));

import { getAdminOverviewData } from "@/features/admin/server/overview";

type CountResult = {
  data: null;
  error: unknown;
  count: number | null;
};

type QueryCall = {
  table: string;
  columns: string;
  options: { count?: string; head?: boolean } | undefined;
};

function createClient(results: Record<string, CountResult>) {
  const calls: QueryCall[] = [];
  const from = vi.fn((table: string) => ({
    select: (
      columns: string,
      options?: { count?: string; head?: boolean },
    ) => {
      calls.push({ table, columns, options });
      return {
        then(
          resolve: (value: CountResult) => unknown,
          reject?: (reason: unknown) => unknown,
        ) {
          return Promise.resolve(results[table]).then(resolve, reject);
        },
      };
    },
  }));

  return { client: { from }, calls, from };
}

function countResult(count: number): CountResult {
  return { data: null, error: null, count };
}

function setAvailableClient(mock: ReturnType<typeof createClient>) {
  mocks.getAdminSupabaseClient.mockResolvedValue({
    status: "available",
    client: mock.client,
  });
}

beforeEach(() => {
  mocks.requireAdmin.mockReset().mockResolvedValue({
    subject: "owner-id",
    role: "owner",
  });
  mocks.getAdminSupabaseClient.mockReset();
});

describe("admin dashboard overview", () => {
  it("counts saved records in all four tables without public-only filters", async () => {
    const savedCounts = {
      achievements: 1,
      certificates: 2,
      projects: 3,
      skills: 4,
    };
    const mock = createClient({
      achievements: countResult(savedCounts.achievements),
      certificates: countResult(savedCounts.certificates),
      projects: countResult(savedCounts.projects),
      skills: countResult(savedCounts.skills),
    });
    setAvailableClient(mock);

    await expect(getAdminOverviewData()).resolves.toEqual({
      status: "ready",
      stats: [
        {
          label: "Achievements",
          value: 1,
          detail: "Recorded milestones in your archive.",
        },
        {
          label: "Certificates",
          value: 2,
          detail: "Credentials recorded in your archive.",
        },
        {
          label: "Projects",
          value: 3,
          detail: "Build log entries in your archive.",
        },
        {
          label: "Skills",
          value: 4,
          detail: "Capabilities listed in your archive.",
        },
      ],
    });

    expect(mocks.requireAdmin).toHaveBeenCalledWith("/admin");
    expect(mock.calls).toEqual([
      { table: "achievements", columns: "id", options: { count: "exact", head: true } },
      { table: "certificates", columns: "id", options: { count: "exact", head: true } },
      { table: "projects", columns: "id", options: { count: "exact", head: true } },
      { table: "skills", columns: "id", options: { count: "exact", head: true } },
    ]);
  });

  it("returns an error instead of showing zero when a count query fails", async () => {
    const mock = createClient({
      achievements: { data: null, error: { message: "denied" }, count: null },
      certificates: countResult(0),
      projects: countResult(0),
      skills: countResult(0),
    });
    setAvailableClient(mock);

    await expect(getAdminOverviewData()).resolves.toEqual({ status: "error" });
  });

  it("does not query the database when authorization rejects", async () => {
    const mock = createClient({
      achievements: countResult(0),
      certificates: countResult(0),
      projects: countResult(0),
      skills: countResult(0),
    });
    setAvailableClient(mock);
    mocks.requireAdmin.mockRejectedValueOnce(new Error("Unauthorized"));

    await expect(getAdminOverviewData()).rejects.toThrow("Unauthorized");
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("reports an unavailable authenticated database", async () => {
    mocks.getAdminSupabaseClient.mockResolvedValueOnce({
      status: "unavailable",
    });

    await expect(getAdminOverviewData()).resolves.toEqual({
      status: "unavailable",
    });
  });
});
