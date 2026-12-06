import { describe, expect, it } from "vitest";
import {
  isProjectUuid,
  normalizeProjectSlug,
  parseTechnologiesInput,
  validateProjectInput,
} from "@/features/projects/server/validation";

const projectId = "a1111111-1111-4111-8111-111111111111";
const mediaId = "b2222222-2222-4222-8222-222222222222";

describe("Projects validation", () => {
  it("normalizes slugs, technologies, and valid project payloads", () => {
    expect(normalizeProjectSlug("  Legacy Archive: v2! ")).toBe(
      "legacy-archive-v2",
    );
    expect(parseTechnologiesInput("Next.js, TypeScript, next.js,  PostgreSQL ")).toEqual([
      "Next.js",
      "TypeScript",
      "PostgreSQL",
    ]);

    const result = validateProjectInput({
      title: "Legacy Archive",
      slug: "",
      summary: "Personal digital archive.",
      overview: "Full-stack portfolio and archive.",
      status: "complete",
      year: "2026",
      sourceUrl: "https://github.com/herobrinesiva/archive",
      demoUrl: "https://archive.example.com",
      visibility: "public",
      publicationState: "published",
      featured: true,
      sortOrder: "1",
      categories: ["web", "learning"],
      technologies: "Next.js, Supabase",
      mediaIds: [mediaId.toUpperCase()],
    });

    expect(result).toEqual({
      success: true,
      values: {
        slug: "legacy-archive",
        title: "Legacy Archive",
        summary: "Personal digital archive.",
        overview: "Full-stack portfolio and archive.",
        status: "complete",
        year: 2026,
        sourceUrl: "https://github.com/herobrinesiva/archive",
        demoUrl: "https://archive.example.com/",
        visibility: "public",
        publicationState: "published",
        featured: true,
        sortOrder: 1,
        categories: ["web", "learning"],
        technologies: ["Next.js", "Supabase"],
        challenge: null,
        approach: null,
        outcome: null,
        lessonsLearned: null,
        mediaIds: [mediaId],
      },
    });
  });

  it("rejects published projects with private visibility, unsafe URLs, and duplicate media", () => {
    const result = validateProjectInput({
      id: "bad-id",
      title: "Draft Leak",
      slug: "BAD SLUG!",
      summary: "Summary",
      overview: "Overview",
      status: "in_progress",
      year: "1800",
      sourceUrl: "javascript:alert(1)",
      demoUrl: "ftp://example.com",
      visibility: "private",
      publicationState: "published",
      sortOrder: "-5",
      categories: ["invalid-cat"],
      mediaIds: [mediaId, mediaId],
    });

    expect(result).toMatchObject({
      success: false,
      fieldErrors: {
        id: expect.any(String),
        slug: expect.any(String),
        year: expect.any(String),
        sourceUrl: expect.any(String),
        demoUrl: expect.any(String),
        visibility: expect.any(String),
        sortOrder: expect.any(String),
        categories: expect.any(String),
        mediaIds: expect.any(String),
      },
    });
    expect(isProjectUuid(projectId)).toBe(true);
    expect(isProjectUuid("bad-id")).toBe(false);
  });
});
