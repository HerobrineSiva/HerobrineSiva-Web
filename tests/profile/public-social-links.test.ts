import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  getPublicSupabaseClient: vi.fn(),
}));

vi.mock("@/services/database/server", () => ({
  getPublicSupabaseClient: collaborators.getPublicSupabaseClient,
}));

import { listPublicSocialLinks } from "@/features/profile/server/public-social-links";

type QueryCall = {
  table: string;
  columns: string;
  filters: [string, unknown][];
  orders: [string, unknown][];
  limit?: number;
};
type QueryResponse = { data: unknown; error: unknown };
type Responder = (call: QueryCall) => QueryResponse;

function createClient(responder: Responder) {
  const calls: QueryCall[] = [];
  const query = (table: string, columns: string) => {
    const filters: [string, unknown][] = [];
    const orders: [string, unknown][] = [];
    let limit: number | undefined;
    const finish = () => {
      const call: QueryCall = { table, columns, filters: [...filters], orders: [...orders], limit };
      calls.push(call);
      return responder(call);
    };
    const chain = {
      eq: (column: string, value: unknown) => {
        filters.push([column, value]);
        return chain;
      },
      order: (column: string, options: unknown) => {
        orders.push([column, options]);
        return chain;
      },
      limit: (value: number) => {
        limit = value;
        return chain;
      },
      maybeSingle: () => Promise.resolve(finish()),
      then: <T>(resolve: (value: QueryResponse) => T, reject?: (reason: unknown) => T) =>
        Promise.resolve(finish()).then(resolve, reject),
    };
    return chain;
  };
  const client = {
    from: vi.fn((table: string) => ({
      select: (columns: string) => query(table, columns),
    })),
  };
  return { client, calls };
}

function setAvailable(mock: ReturnType<typeof createClient>) {
  collaborators.getPublicSupabaseClient.mockReturnValue({
    status: "available",
    client: mock.client,
  });
}

beforeEach(() => collaborators.getPublicSupabaseClient.mockReset());

describe("public profile social links", () => {
  it("loads links only for the published public profile and respects configured order", async () => {
    const github = {
      id: "github-id",
      label: "GitHub",
      platform: "github.com",
      url: "https://github.com/HerobrineSiva",
      sort_order: 1,
    };
    const linkedIn = {
      id: "linkedin-id",
      label: "LinkedIn",
      platform: "linkedin.com",
      url: "https://www.linkedin.com/in/herobrinesiva",
      sort_order: 2,
    };
    const mock = createClient((call) =>
      call.table === "profiles"
        ? {
            data: {
              id: "profile-id",
              slug: "herobrinesiva",
              display_name: "HerobrineSiva",
            },
            error: null,
          }
        : { data: [github, linkedIn], error: null },
    );
    setAvailable(mock);

    await expect(listPublicSocialLinks()).resolves.toEqual({
      status: "ready",
      links: [
        {
          id: "github-id",
          label: "GitHub",
          platform: "github.com",
          url: "https://github.com/HerobrineSiva",
          sortOrder: 1,
        },
        {
          id: "linkedin-id",
          label: "LinkedIn",
          platform: "linkedin.com",
          url: "https://www.linkedin.com/in/herobrinesiva",
          sortOrder: 2,
        },
      ],
    });

    expect(mock.calls[0]).toMatchObject({
      table: "profiles",
      columns: "id,slug,display_name",
      filters: [
        ["slug", "herobrinesiva"],
        ["visibility", "public"],
        ["publication_state", "published"],
      ],
    });
    expect(mock.calls[1]).toMatchObject({
      table: "identity_links",
      columns: "id,label,platform,url,sort_order",
      filters: [["profile_id", "profile-id"]],
      orders: [
        ["sort_order", { ascending: true }],
        ["created_at", { ascending: true }],
      ],
    });
    expect(mock.calls[1]?.columns).not.toContain("visibility");
  });

  it("filters unsafe URLs and returns an empty list when no eligible profile exists", async () => {
    const mock = createClient((call) =>
      call.table === "profiles"
        ? {
            data: {
              id: "profile-id",
              slug: "herobrinesiva",
              display_name: "HerobrineSiva",
            },
            error: null,
          }
        : {
            data: [
              {
                id: "safe",
                label: "Code",
                platform: "GitHub",
                url: "https://github.com/example",
                sort_order: 1,
              },
              {
                id: "unsafe",
                label: "Unsafe",
                platform: "Other",
                url: "javascript:alert(1)",
                sort_order: 2,
              },
            ],
            error: null,
          },
    );
    setAvailable(mock);
    await expect(listPublicSocialLinks()).resolves.toMatchObject({
      status: "ready",
      links: [expect.objectContaining({ id: "safe" })],
    });

    const missingProfile = createClient(() => ({ data: null, error: null }));
    setAvailable(missingProfile);
    await expect(listPublicSocialLinks()).resolves.toEqual({
      status: "ready",
      links: [],
    });
    expect(missingProfile.client.from).toHaveBeenCalledTimes(1);
  });

  it("surfaces public query failures and unavailable database access", async () => {
    const failed = createClient(() => ({
      data: null,
      error: { message: "query failed" },
    }));
    setAvailable(failed);
    await expect(listPublicSocialLinks()).resolves.toEqual({ status: "error" });

    collaborators.getPublicSupabaseClient.mockReturnValue({ status: "unavailable" });
    await expect(listPublicSocialLinks()).resolves.toEqual({
      status: "unavailable",
    });
  });
});
