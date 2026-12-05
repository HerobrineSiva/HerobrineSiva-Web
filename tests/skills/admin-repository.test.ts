import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
}));

vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: collaborators.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: collaborators.getAdminSupabaseClient,
}));

import {
  getAdminSkillData,
  skillColumns,
} from "@/features/skills/server/admin-repository";

type Row = Record<string, unknown>;
type PageResult = { data: Row[] | null; error: unknown; count: number | null };
type QueryCall = {
  table: string;
  columns: string;
  count: unknown;
  orders: string[];
  range: [number, number];
};
type PageHandler = (table: string, from: number, to: number) => PageResult;

function skill(id: string): Row {
  return {
    id,
    slug: `skill-${id}`,
    title: `Skill ${id}`,
    short_description: "Short description",
    full_description: "Full description",
    category: "Custom category",
    level: "learning",
    importance: "notable",
    verification: "pending_verification",
    visibility: "private",
    publication_state: "draft",
    featured: false,
    sort_order: 1,
    published_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-02-01T00:00:00.000Z",
  };
}

function success(data: Row[] = [], count = data.length): PageResult {
  return { data, error: null, count };
}

function createClient(getPage: PageHandler = () => success()) {
  const calls: QueryCall[] = [];
  const from = vi.fn((table: string) => ({
    select: (columns: string, options?: { count?: string }) => {
      const orders: string[] = [];
      const builder = {
        order(column: string) {
          orders.push(column);
          return builder;
        },
        range(fromIndex: number, toIndex: number) {
          calls.push({
            table,
            columns,
            count: options?.count,
            orders: [...orders],
            range: [fromIndex, toIndex],
          });
          return Promise.resolve(getPage(table, fromIndex, toIndex));
        },
      };
      return builder;
    },
  }));
  return { client: { from }, from, calls };
}

function setAvailableClient(mock: ReturnType<typeof createClient>) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({
    status: "available",
    client: mock.client,
  });
}

const expectedTables = [
  "skills",
  "achievements",
  "projects",
  "missions",
  "knowledge_notes",
  "achievement_skills",
  "project_skills",
  "skill_missions",
  "skill_knowledge_notes",
  "skill_relationships",
];

beforeEach(() => {
  collaborators.requireAdmin.mockReset();
  collaborators.getAdminSupabaseClient.mockReset();
  collaborators.requireAdmin.mockResolvedValue({ subject: "admin" });
});

describe("getAdminSkillData", () => {
  it("authorizes and maps skills, selectable records, and every supported relation", async () => {
    const mock = createClient((table) => {
      const rows: Record<string, Row[]> = {
        skills: [skill("skill-1")],
        achievements: [{ id: "achievement-1", title: "Architecture" }],
        projects: [{ id: "project-1", title: "Archive" }],
        missions: [{ id: "mission-1", title: "Build" }],
        knowledge_notes: [{ id: "note-1", title: "Systems" }],
        achievement_skills: [{ skill_id: "skill-1", achievement_id: "achievement-1" }],
        project_skills: [{ skill_id: "skill-1", project_id: "project-1" }],
        skill_missions: [{ skill_id: "skill-1", mission_id: "mission-1" }],
        skill_knowledge_notes: [{ skill_id: "skill-1", knowledge_note_id: "note-1" }],
        skill_relationships: [
          {
            skill_id: "skill-1",
            related_skill_id: "skill-2",
            relationship_type: "used-with",
          },
        ],
      };
      return success(rows[table] ?? []);
    });
    setAvailableClient(mock);

    await expect(getAdminSkillData()).resolves.toEqual({
      status: "ready",
      records: [
        {
          ...skill("skill-1"),
          achievement_ids: ["achievement-1"],
          project_ids: ["project-1"],
          mission_ids: ["mission-1"],
          knowledge_note_ids: ["note-1"],
          skill_relationships: [
            { related_skill_id: "skill-2", relationship_type: "used-with" },
          ],
        },
      ],
      achievements: [{ id: "achievement-1", label: "Architecture" }],
      projects: [{ id: "project-1", label: "Archive" }],
      missions: [{ id: "mission-1", label: "Build" }],
      knowledgeNotes: [{ id: "note-1", label: "Systems" }],
    });
    expect(collaborators.requireAdmin).toHaveBeenCalledWith("/admin/skills");
    expect(mock.calls.map(({ table }) => table)).toEqual(expectedTables);
    expect(mock.calls.find(({ table }) => table === "skills")).toMatchObject({
      columns: skillColumns,
      count: "exact",
      orders: ["sort_order", "title", "id"],
      range: [0, 999],
    });
  });

  it("returns ready empty collections when all tables are empty", async () => {
    const mock = createClient();
    setAvailableClient(mock);
    await expect(getAdminSkillData()).resolves.toEqual({
      status: "ready",
      records: [],
      achievements: [],
      projects: [],
      missions: [],
      knowledgeNotes: [],
    });
  });

  it("does not query the database if authorization rejects", async () => {
    const mock = createClient();
    setAvailableClient(mock);
    collaborators.requireAdmin.mockRejectedValue(new Error("Unauthorized"));
    await expect(getAdminSkillData()).rejects.toThrow("Unauthorized");
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("returns unavailable or error when the authenticated database is unavailable", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValueOnce({ status: "unavailable" });
    await expect(getAdminSkillData()).resolves.toEqual({ status: "unavailable" });
    collaborators.getAdminSupabaseClient.mockResolvedValueOnce({ status: "error" });
    await expect(getAdminSkillData()).resolves.toEqual({ status: "error" });
  });

  it("loads every skill page using exact counts and stable ranges", async () => {
    const firstPage = Array.from({ length: 1000 }, (_, index) =>
      skill(`skill-${index}`),
    );
    const mock = createClient((table, from) => {
      if (table !== "skills") return success();
      return from === 0
        ? success(firstPage, 1001)
        : success([skill("skill-1000")], 1001);
    });
    setAvailableClient(mock);

    const loaded = await getAdminSkillData();
    expect(loaded.status).toBe("ready");
    if (loaded.status !== "ready") throw new Error("Expected ready result.");
    expect(loaded.records).toHaveLength(1001);
    expect(new Set(loaded.records.map(({ id }) => id)).size).toBe(1001);
    expect(
      mock.calls
        .filter(({ table }) => table === "skills")
        .map(({ range }) => range),
    ).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it.each([
    ["missing count", () => ({ data: [], error: null, count: null })],
    ["database error", () => ({ data: null, error: { message: "denied" }, count: null })],
  ])("returns an error when the %s", async (_reason, failedPage) => {
    const mock = createClient((table) =>
      table === "skills" ? failedPage() : success(),
    );
    setAvailableClient(mock);
    await expect(getAdminSkillData()).resolves.toEqual({ status: "error" });
  });
});
