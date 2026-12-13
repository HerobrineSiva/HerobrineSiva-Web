import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPublicSupabaseClient: vi.fn(),
}));

vi.mock("@/services/database/server", () => ({
  getPublicSupabaseClient: mocks.getPublicSupabaseClient,
}));

import {
  getPublicSkillBySlug,
  getPublicSkills,
} from "@/features/skills/server/public-repository";

type SkillRow = Record<string, unknown>;

const publishedSkill = (overrides: SkillRow = {}): SkillRow => ({
  id: "skill-1",
  slug: "systems-design",
  title: "Systems Design",
  short_description: "A short summary.",
  full_description: "A longer capability description.",
  category: "Technical",
  level: "advanced",
  importance: "core",
  verification: "verified",
  visibility: "public",
  publication_state: "published",
  featured: true,
  sort_order: 2,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-02-01T00:00:00.000Z",
  ...overrides,
});

function createClient(rows: SkillRow[], error: unknown = null) {
  const calls: {
    table: string;
    columns: string;
    filters: Record<string, unknown>;
    orders: string[];
  }[] = [];

  const client = {
    from(table: string) {
      let columns = "";
      const filters: Record<string, unknown> = {};
      const orders: string[] = [];
      const builder = {
        select(value: string) {
          columns = value;
          return builder;
        },
        eq(column: string, value: unknown) {
          filters[column] = value;
          return builder;
        },
        order(column: string) {
          orders.push(column);
          return builder;
        },
        in() {
          return builder;
        },
        maybeSingle() {
          calls.push({ table, columns, filters: { ...filters }, orders: [...orders] });
          const row = rows.find((item) =>
            Object.entries(filters).every(([key, value]) => item[key] === value),
          );
          return Promise.resolve({ data: row ?? null, error });
        },
        then(resolve: (result: unknown) => unknown, reject?: (reason: unknown) => unknown) {
          calls.push({ table, columns, filters: { ...filters }, orders: [...orders] });
          const data = table === "skills"
            ? rows.filter((item) =>
                Object.entries(filters).every(([key, value]) => item[key] === value),
              )
            : [];
          return Promise.resolve({ data, error }).then(resolve, reject);
        },
      };
      return builder;
    },
  };

  return { client, calls };
}

function setPublicClient(mock: ReturnType<typeof createClient>) {
  mocks.getPublicSupabaseClient.mockReturnValue({
    status: "available",
    client: mock.client,
  });
}

beforeEach(() => {
  mocks.getPublicSupabaseClient.mockReset();
});

describe("public skills repository", () => {
  it("returns all verified, public, published skills in archive order", async () => {
    const rows = [
      publishedSkill({ id: "skill-1", slug: "systems-design", sort_order: 1 }),
      publishedSkill({ id: "skill-2", slug: "typescript", title: "TypeScript", sort_order: 2 }),
      publishedSkill({ id: "skill-3", slug: "visual-design", title: "Visual Design", sort_order: 3 }),
      publishedSkill({ id: "unverified", verification: "pending_verification" }),
      publishedSkill({ id: "private", visibility: "private" }),
      publishedSkill({ id: "unpublished", publication_state: "draft" }),
    ];
    const mock = createClient(rows);
    setPublicClient(mock);

    const result = await getPublicSkills();

    expect(result).toMatchObject({
      status: "ready",
      skills: [
        { id: "skill-1", status: "Verified", visibility: "Public" },
        { id: "skill-2", status: "Verified", visibility: "Public" },
        { id: "skill-3", status: "Verified", visibility: "Public" },
      ],
    });
    expect(mock.calls[0]).toMatchObject({
      table: "skills",
      columns: "id,slug,title,short_description,full_description,category,level,importance,verification,visibility,publication_state,featured,sort_order,created_at,updated_at",
      filters: {
        verification: "verified",
        visibility: "public",
        publication_state: "published",
      },
      orders: ["sort_order", "title", "id"],
    });
  });

  it.each([
    ["unverified", { verification: "pending_verification" }],
    ["private", { visibility: "private" }],
    ["unpublished", { publication_state: "draft" }],
  ])("excludes %s skills from both archive and detail routes", async (_label, status) => {
    const mock = createClient([publishedSkill(status)]);
    setPublicClient(mock);

    await expect(getPublicSkills()).resolves.toEqual({
      status: "ready",
      skills: [],
    });
    await expect(getPublicSkillBySlug("systems-design")).resolves.toEqual({
      status: "not_found",
    });
  });

  it("returns a public skill detail with the same status gates and view fields", async () => {
    const mock = createClient([publishedSkill()]);
    setPublicClient(mock);

    await expect(getPublicSkillBySlug("systems-design")).resolves.toMatchObject({
      status: "ready",
      skill: {
        id: "skill-1",
        slug: "systems-design",
        title: "Systems Design",
        level: "Advanced",
        importance: "Core",
        status: "Verified",
        visibility: "Public",
        publicationState: "published",
        relatedProjects: [],
        relatedAchievements: [],
      },
    });
    expect(mock.calls[0].filters).toEqual({
      verification: "verified",
      visibility: "public",
      publication_state: "published",
      slug: "systems-design",
    });
  });

  it("returns safe unavailable and error results", async () => {
    mocks.getPublicSupabaseClient.mockReturnValue({ status: "unavailable" });
    await expect(getPublicSkills()).resolves.toEqual({ status: "unavailable" });

    const mock = createClient([], { code: "42501", message: "Internal database message" });
    setPublicClient(mock);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getPublicSkills()).resolves.toEqual({ status: "error" });
    expect(errorLog).toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
