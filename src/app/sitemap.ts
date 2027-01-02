import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-config";
import { getPublicKnowledgeTree } from "@/features/knowledge/server/public-repository";
import {
  listPublicArchiveRecords,
  type PublicArchiveQueryResult,
} from "@/services/database/public-archive";

const BASE_URL = SITE_URL;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const dynamic = "force-dynamic";
export const revalidate = 0;

type SitemapEntry = MetadataRoute.Sitemap[number];

function isValidSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 120 &&
    SLUG_PATTERN.test(value)
  );
}

function lastModifiedFrom(value: unknown): Date | undefined {
  if (typeof value !== "string") return undefined;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function archiveEntries(
  route: string,
  result: PublicArchiveQueryResult,
): MetadataRoute.Sitemap {
  if (result.status !== "ready") {
    if (result.status === "error") {
      console.error(`Unable to load public ${route} sitemap entries.`);
    }
    return [];
  }

  return result.rows.flatMap((record): SitemapEntry[] => {
    if (!isValidSlug(record.slug)) return [];

    const lastModified = lastModifiedFrom(record.updated_at);
    return [
      {
        url: `${BASE_URL}/${route}/${encodeURIComponent(record.slug)}`,
        changeFrequency: "monthly",
        priority: 0.6,
        ...(lastModified ? { lastModified } : {}),
      },
    ];
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [
    achievements,
    certificates,
    projects,
    skills,
    knowledge,
  ] = await Promise.all([
    listPublicArchiveRecords("achievements"),
    listPublicArchiveRecords("certificates"),
    listPublicArchiveRecords("projects"),
    listPublicArchiveRecords("skills"),
    getPublicKnowledgeTree(),
  ]);

  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, changeFrequency: "weekly", priority: 1 },
    {
      url: `${BASE_URL}/achievements`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    { url: `${BASE_URL}/projects`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/skills`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/knowledge`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/profile`, changeFrequency: "monthly", priority: 0.6 },
    {
      url: `${BASE_URL}/certificates`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/hall-of-fame`,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    { url: `${BASE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const knowledgeEntries: MetadataRoute.Sitemap =
    knowledge.status === "ready"
      ? knowledge.nodes.flatMap((node): SitemapEntry[] => {
          if (!isValidSlug(node.slug)) return [];

          const lastModified = lastModifiedFrom(node.updatedAt);
          return [
            {
              url: `${BASE_URL}/knowledge/${encodeURIComponent(node.slug)}`,
              changeFrequency: "monthly",
              priority: 0.6,
              ...(lastModified ? { lastModified } : {}),
            },
          ];
        })
      : [];

  if (knowledge.status === "error") {
    console.error("Unable to load public knowledge sitemap entries.");
  }

  return [
    ...staticPages,
    ...archiveEntries("achievements", achievements),
    ...archiveEntries("certificates", certificates),
    ...archiveEntries("projects", projects),
    ...archiveEntries("skills", skills),
    ...knowledgeEntries,
  ];
}
