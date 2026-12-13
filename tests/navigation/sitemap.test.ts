import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPublicKnowledgeTree: vi.fn(),
  listPublicArchiveRecords: vi.fn(),
}));

vi.mock("@/features/knowledge/server/public-repository", () => ({
  getPublicKnowledgeTree: mocks.getPublicKnowledgeTree,
}));

vi.mock("@/services/database/public-archive", () => ({
  listPublicArchiveRecords: mocks.listPublicArchiveRecords,
}));

import sitemap from "@/app/sitemap";
import robots from "@/app/robots";

const baseUrl = "https://herobrinesiva-web.vercel.app";

beforeEach(() => {
  mocks.getPublicKnowledgeTree.mockReset();
  mocks.listPublicArchiveRecords.mockReset();
});

describe("sitemap and robots metadata", () => {
  it("includes archive pages and dynamic records returned by the public data sources", async () => {
    mocks.listPublicArchiveRecords.mockImplementation(async (table: string) => ({
      status: "ready",
      rows: [
        { slug: `${table}-record`, updated_at: "2026-12-01T00:00:00Z" },
        ...(table === "projects" ? [{ slug: "invalid/slug" }] : []),
      ],
    }));
    mocks.getPublicKnowledgeTree.mockResolvedValue({
      status: "ready",
      nodes: [
        { slug: "public-branch", updatedAt: "2026-12-02T00:00:00Z" },
        { slug: "invalid/branch", updatedAt: "2026-12-02T00:00:00Z" },
      ],
    });

    const result = await sitemap();
    const urls = result.map(({ url }) => url);

    expect(urls).toEqual(
      expect.arrayContaining([
        baseUrl,
        `${baseUrl}/achievements`,
        `${baseUrl}/projects`,
        `${baseUrl}/skills`,
        `${baseUrl}/knowledge`,
        `${baseUrl}/certificates`,
        `${baseUrl}/hall-of-fame`,
        `${baseUrl}/privacy`,
        `${baseUrl}/achievements/achievements-record`,
        `${baseUrl}/certificates/certificates-record`,
        `${baseUrl}/projects/projects-record`,
        `${baseUrl}/skills/skills-record`,
        `${baseUrl}/knowledge/public-branch`,
      ]),
    );
    expect(urls).not.toEqual(
      expect.arrayContaining([
        `${baseUrl}/admin`,
        `${baseUrl}/auth/sign-in`,
        `${baseUrl}/profile`,
        `${baseUrl}/privacy-preferences`,
        `${baseUrl}/visitor/link`,
      ]),
    );
    expect(urls).not.toContain(`${baseUrl}/projects/invalid%2Fslug`);
    expect(urls).not.toContain(`${baseUrl}/knowledge/invalid%2Fbranch`);
  });

  it("keeps static pages when dynamic public data is unavailable", async () => {
    mocks.listPublicArchiveRecords.mockResolvedValue({
      status: "unavailable",
      reason: "missing_configuration",
    });
    mocks.getPublicKnowledgeTree.mockResolvedValue({ status: "unavailable" });

    const result = await sitemap();
    const urls = result.map(({ url }) => url);

    expect(urls).toContain(baseUrl);
    expect(urls).toContain(`${baseUrl}/achievements`);
    expect(urls).not.toContain(`${baseUrl}/achievements/achievements-record`);
    expect(urls).not.toContain(`${baseUrl}/knowledge/public-branch`);
  });

  it("publishes the sitemap URL in robots metadata", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/" },
      sitemap: `${baseUrl}/sitemap.xml`,
    });
  });
});
