import { describe, expect, it } from "vitest";
import {
  filterAndSortSkills,
  type SkillAdminFilters,
} from "@/features/skills/components/skill-admin-filters";
import type { SkillAdminRecord } from "@/features/skills/server/admin-repository";

const defaults: SkillAdminFilters = {
  search: "",
  category: "",
  level: "",
  verification: "",
  publicationState: "",
  sortBy: "order",
};

function skill(
  id: string,
  title: string,
  overrides: Partial<SkillAdminRecord> = {},
): SkillAdminRecord {
  return {
    id,
    slug: title.toLowerCase().replaceAll(" ", "-"),
    title,
    short_description: "",
    full_description: "",
    category: "Technical",
    level: "learning",
    importance: "notable",
    verification: "draft",
    visibility: "private",
    publication_state: "draft",
    featured: false,
    sort_order: 0,
    published_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    achievement_ids: [],
    project_ids: [],
    mission_ids: [],
    knowledge_note_ids: [],
    skill_relationships: [],
    ...overrides,
  };
}

describe("filterAndSortSkills", () => {
  const records = [
    skill("first", "Systems Design", {
      category: "Custom",
      level: "advanced",
      verification: "verified",
      visibility: "public",
      publication_state: "published",
      sort_order: 5,
      updated_at: "2026-04-02T00:00:00.000Z",
    }),
    skill("second", "TypeScript", {
      category: "Technical",
      level: "proficient",
      verification: "pending_verification",
      sort_order: 2,
      updated_at: "2026-04-03T00:00:00.000Z",
    }),
    skill("third", "Visual Design", {
      category: "Creative",
      level: "practicing",
      verification: "draft",
      sort_order: 1,
      updated_at: "2026-04-01T00:00:00.000Z",
    }),
  ];

  it("searches titles case-insensitively and combines filters", () => {
    expect(
      filterAndSortSkills(records, {
        ...defaults,
        search: "systems",
        category: "Custom",
        level: "advanced",
        verification: "verified",
        publicationState: "published",
      }).map(({ id }) => id),
    ).toEqual(["first"]);
    expect(
      filterAndSortSkills(records, { ...defaults, search: "missing" }),
    ).toEqual([]);
  });

  it("sorts by manual order, title, and most recently updated without mutating input", () => {
    expect(
      filterAndSortSkills(records, defaults).map(({ id }) => id),
    ).toEqual(["third", "second", "first"]);
    expect(
      filterAndSortSkills(records, { ...defaults, sortBy: "title" }).map(
        ({ id }) => id,
      ),
    ).toEqual(["first", "second", "third"]);
    expect(
      filterAndSortSkills(records, { ...defaults, sortBy: "updated" }).map(
        ({ id }) => id,
      ),
    ).toEqual(["second", "first", "third"]);
    expect(records.map(({ id }) => id)).toEqual(["first", "second", "third"]);
  });
});
