import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";
import type {
  MediaState,
  MediaType,
  MediaVisibility,
} from "@/services/storage/server";

const adminPageSize = 1000;

type MediaDatabaseRow = {
  id: string;
  original_filename: string;
  media_type: MediaType;
  mime_type: string;
  byte_size: number;
  alt_text: string | null;
  state: MediaState;
  visibility: MediaVisibility;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
};

type NamedRecordRow = { id: string; title: string };
type AchievementMediaRow = { media_id: string; achievement_id: string };
type CertificateMediaRow = { media_id: string; certificate_id: string };
type ProjectMediaRow = { media_id: string; project_id: string };

type PagedResult<Row> = {
  data: Row[] | null;
  error: unknown;
  count: number | null;
};

type LoadAllRowsResult<Row> =
  | { success: true; rows: Row[] }
  | { success: false };

export type MediaUsage = {
  kind: "achievement" | "certificate" | "project";
  recordId: string;
  title: string;
};

export type MediaAdminRecord = MediaDatabaseRow & {
  usages: readonly MediaUsage[];
};

export type MediaAdminData =
  | { status: "ready"; records: readonly MediaAdminRecord[] }
  | { status: "unavailable" | "error" };

const mediaColumns =
  "id,original_filename,media_type,mime_type,byte_size,alt_text,state,visibility,uploaded_by,created_at,updated_at";

async function loadAllRows<Row>(
  getPage: (from: number, to: number) => PromiseLike<PagedResult<Row>>,
): Promise<LoadAllRowsResult<Row>> {
  const rows: Row[] = [];
  let expectedCount: number | null = null;
  let from = 0;

  while (true) {
    const result = await getPage(from, from + adminPageSize - 1);
    if (
      result.error ||
      result.count === null ||
      result.count < 0 ||
      !Number.isInteger(result.count)
    ) {
      return { success: false };
    }

    if (expectedCount === null) {
      expectedCount = result.count;
    } else if (result.count !== expectedCount) {
      return { success: false };
    }

    const page = result.data ?? [];
    const expectedPageSize = Math.min(adminPageSize, expectedCount - from);
    if (page.length !== expectedPageSize) return { success: false };

    rows.push(...page);
    if (rows.length === expectedCount) return { success: true, rows };
    from += adminPageSize;
  }
}

function groupUsages<Row extends { media_id: string; record_id: string }>(
  links: readonly Row[],
): ReadonlyMap<string, Row[]> {
  const grouped = new Map<string, Row[]>();
  for (const link of links) {
    const matches = grouped.get(link.media_id);
    if (matches) matches.push(link);
    else grouped.set(link.media_id, [link]);
  }
  return grouped;
}

export async function getAdminMediaData(): Promise<MediaAdminData> {
  await requireAdmin("/admin/media");
  const database = await getAdminSupabaseClient();

  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const [
    mediaResult,
    achievementsResult,
    certificatesResult,
    projectsResult,
    achievementLinks,
    certificateLinks,
    projectLinks,
  ] = await Promise.all([
    loadAllRows<MediaDatabaseRow>((from, to) =>
      database.client
        .from("media")
        .select(mediaColumns, { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    loadAllRows<NamedRecordRow>((from, to) =>
      database.client
        .from("achievements")
        .select("id,title", { count: "exact" })
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<NamedRecordRow>((from, to) =>
      database.client
        .from("certificates")
        .select("id,title", { count: "exact" })
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<NamedRecordRow>((from, to) =>
      database.client
        .from("projects")
        .select("id,title", { count: "exact" })
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<AchievementMediaRow>((from, to) =>
      database.client
        .from("achievement_media")
        .select("media_id,achievement_id", { count: "exact" })
        .order("media_id")
        .order("achievement_id")
        .range(from, to),
    ),
    loadAllRows<CertificateMediaRow>((from, to) =>
      database.client
        .from("certificate_media")
        .select("media_id,certificate_id", { count: "exact" })
        .order("media_id")
        .order("certificate_id")
        .range(from, to),
    ),
    loadAllRows<ProjectMediaRow>((from, to) =>
      database.client
        .from("project_media")
        .select("media_id,project_id", { count: "exact" })
        .order("media_id")
        .order("project_id")
        .range(from, to),
    ),
  ]);

  if (
    !mediaResult.success ||
    !achievementsResult.success ||
    !certificatesResult.success ||
    !projectsResult.success ||
    !achievementLinks.success ||
    !certificateLinks.success ||
    !projectLinks.success
  ) {
    return { status: "error" };
  }

  const achievementLinksByMediaId = groupUsages(
    achievementLinks.rows.map(({ media_id, achievement_id }) => ({
      media_id,
      record_id: achievement_id,
    })),
  );
  const certificateLinksByMediaId = groupUsages(
    certificateLinks.rows.map(({ media_id, certificate_id }) => ({
      media_id,
      record_id: certificate_id,
    })),
  );
  const projectLinksByMediaId = groupUsages(
    projectLinks.rows.map(({ media_id, project_id }) => ({
      media_id,
      record_id: project_id,
    })),
  );
  const achievementTitles = new Map(
    achievementsResult.rows.map(({ id, title }) => [id, title]),
  );
  const certificateTitles = new Map(
    certificatesResult.rows.map(({ id, title }) => [id, title]),
  );
  const projectTitles = new Map(projectsResult.rows.map(({ id, title }) => [id, title]));

  return {
    status: "ready",
    records: mediaResult.rows.map((media) => ({
      ...media,
      usages: [
        ...(achievementLinksByMediaId.get(media.id) ?? []).map(({ record_id }) => ({
          kind: "achievement" as const,
          recordId: record_id,
          title: achievementTitles.get(record_id) ?? "Unavailable achievement",
        })),
        ...(certificateLinksByMediaId.get(media.id) ?? []).map(({ record_id }) => ({
          kind: "certificate" as const,
          recordId: record_id,
          title: certificateTitles.get(record_id) ?? "Unavailable certificate",
        })),
        ...(projectLinksByMediaId.get(media.id) ?? []).map(({ record_id }) => ({
          kind: "project" as const,
          recordId: record_id,
          title: projectTitles.get(record_id) ?? "Unavailable project",
        })),
      ],
    })),
  };
}

export { mediaColumns };
