import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";

const adminPageSize = 1000;

type CertificateDatabaseRow = {
  id: string;
  slug: string;
  title: string;
  issuer: string;
  description: string;
  issued_on: string | null;
  verification: "draft" | "pending_verification" | "verified";
  visibility: "private" | "unlisted" | "public";
  publication_state: "draft" | "published" | "archived";
  featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type CertificatePrivateMetadataRow = {
  certificate_id: string;
  credential_reference: string | null;
  private_notes: string | null;
};

type CertificateRelationRow = { certificate_id: string };
type CertificateAchievementRow = CertificateRelationRow & { achievement_id: string };
type CertificateSkillRow = CertificateRelationRow & { skill_id: string };
type CertificateProjectRow = CertificateRelationRow & { project_id: string };
type CertificateMediaRow = CertificateRelationRow & { media_id: string; media_role: "primary" | "evidence" };
type NamedOptionRow = { id: string; title: string };
type MediaOptionRow = {
  id: string;
  original_filename: string;
  state: "pending" | "ready" | "quarantined";
  mime_type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  byte_size: number;
};

export type CertificateAdminDocument = {
  id: string;
  filename: string;
  state: "pending" | "ready" | "quarantined";
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  byteSize: number;
  role: "primary" | "evidence";
};

type PagedResult<Row> = {
  data: Row[] | null;
  error: unknown;
  count: number | null;
};

type LoadAllRowsResult<Row> =
  | { success: true; rows: Row[] }
  | { success: false };

export type CertificateAdminRow = {
  id: string;
  slug: string;
  title: string;
  issuer: string;
  description: string;
  issued_on: string | null;
  verification: "draft" | "pending_verification" | "verified";
  visibility: "private" | "unlisted" | "public";
  publication_state: "draft" | "published" | "archived";
  featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  credential_reference: string | null;
  private_notes: string | null;
  achievement_ids: string[];
  skill_ids: string[];
  project_ids: string[];
  media_ids: string[];
  documents: CertificateAdminDocument[];
};

export type CertificateAdminOption = { id: string; label: string };

export type CertificateAdminMediaOption = CertificateAdminOption & {
  state: "pending" | "ready" | "quarantined";
};

export type CertificateAdminData =
  | {
      status: "ready";
      records: readonly CertificateAdminRow[];
      achievements: readonly CertificateAdminOption[];
      skills: readonly CertificateAdminOption[];
      projects: readonly CertificateAdminOption[];
      media: readonly CertificateAdminMediaOption[];
    }
  | { status: "unavailable" | "error" };

const certificateColumns =
  "id,slug,title,issuer,description,issued_on,verification,visibility,publication_state,featured,sort_order,created_at,updated_at";

async function loadAllRows<Row>(
  getPage: (from: number, to: number) => PromiseLike<PagedResult<Row>>,
): Promise<LoadAllRowsResult<Row>> {
  const rows: Row[] = [];
  let expectedCount: number | null = null;
  let from = 0;

  while (true) {
    const result = await getPage(from, from + adminPageSize - 1);
    if (result.error || result.count === null || result.count < 0 || !Number.isInteger(result.count)) return { success: false };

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

function groupRelationIds<Row extends CertificateRelationRow>(
  rows: readonly Row[],
  getRelatedId: (row: Row) => string,
): ReadonlyMap<string, string[]> {
  const idsByCertificateId = new Map<string, string[]>();

  for (const row of rows) {
    const ids = idsByCertificateId.get(row.certificate_id);
    if (ids) ids.push(getRelatedId(row));
    else idsByCertificateId.set(row.certificate_id, [getRelatedId(row)]);
  }

  return idsByCertificateId;
}

export async function getAdminCertificateData(): Promise<CertificateAdminData> {
  await requireAdmin("/admin/certificates");
  const database = await getAdminSupabaseClient();

  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const [
    certificateResult,
    achievementResult,
    skillResult,
    projectResult,
    mediaResult,
    privateMetadataResult,
    achievementLinks,
    skillLinks,
    projectLinks,
    mediaLinks,
  ] = await Promise.all([
    loadAllRows<CertificateDatabaseRow>((from, to) => database.client.from("certificates").select(certificateColumns, { count: "exact" }).order("updated_at", { ascending: false }).order("id").range(from, to)),
    loadAllRows<NamedOptionRow>((from, to) => database.client.from("achievements").select("id,title", { count: "exact" }).order("title").order("id").range(from, to)),
    loadAllRows<NamedOptionRow>((from, to) => database.client.from("skills").select("id,title", { count: "exact" }).order("title").order("id").range(from, to)),
    loadAllRows<NamedOptionRow>((from, to) => database.client.from("projects").select("id,title", { count: "exact" }).order("title").order("id").range(from, to)),
    loadAllRows<MediaOptionRow>((from, to) => database.client.from("media").select("id,original_filename,state,mime_type,byte_size", { count: "exact" }).order("original_filename").order("id").range(from, to)),
    loadAllRows<CertificatePrivateMetadataRow>((from, to) => database.client.from("certificate_private_metadata").select("certificate_id,credential_reference,private_notes", { count: "exact" }).order("certificate_id").range(from, to)),
    loadAllRows<CertificateAchievementRow>((from, to) => database.client.from("certificate_achievements").select("certificate_id,achievement_id", { count: "exact" }).order("certificate_id").order("achievement_id").range(from, to)),
    loadAllRows<CertificateSkillRow>((from, to) => database.client.from("certificate_skills").select("certificate_id,skill_id", { count: "exact" }).order("certificate_id").order("skill_id").range(from, to)),
    loadAllRows<CertificateProjectRow>((from, to) => database.client.from("certificate_projects").select("certificate_id,project_id", { count: "exact" }).order("certificate_id").order("project_id").range(from, to)),
    loadAllRows<CertificateMediaRow>((from, to) => database.client.from("certificate_media").select("certificate_id,media_id,media_role", { count: "exact" }).order("certificate_id").order("media_id").range(from, to)),
  ]);

  if (
    !certificateResult.success ||
    !achievementResult.success ||
    !skillResult.success ||
    !projectResult.success ||
    !mediaResult.success ||
    !privateMetadataResult.success ||
    !achievementLinks.success ||
    !skillLinks.success ||
    !projectLinks.success ||
    !mediaLinks.success
  ) {
    return { status: "error" };
  }

  // certificate_id is the primary key of certificate_private_metadata, so each certificate has at most one row.
  const privateMetadataByCertificateId = new Map(
    privateMetadataResult.rows.map((metadata) => [
      metadata.certificate_id,
      metadata,
    ]),
  );
  const achievementIdsByCertificateId = groupRelationIds(achievementLinks.rows, (row) => row.achievement_id);
  const skillIdsByCertificateId = groupRelationIds(skillLinks.rows, (row) => row.skill_id);
  const projectIdsByCertificateId = groupRelationIds(projectLinks.rows, (row) => row.project_id);
  const mediaIdsByCertificateId = groupRelationIds(mediaLinks.rows, (row) => row.media_id);
  const mediaById = new Map(mediaResult.rows.map((media) => [media.id, media]));

  const records: CertificateAdminRow[] = certificateResult.rows.map((record) => {
    const privateMetadata = privateMetadataByCertificateId.get(record.id);

    return {
      id: record.id,
      slug: record.slug,
      title: record.title,
      issuer: record.issuer,
      description: record.description,
      issued_on: record.issued_on,
      verification: record.verification,
      visibility: record.visibility,
      publication_state: record.publication_state,
      featured: record.featured,
      sort_order: record.sort_order,
      created_at: record.created_at,
      updated_at: record.updated_at,
      credential_reference: privateMetadata?.credential_reference ?? null,
      private_notes: privateMetadata?.private_notes ?? null,
      achievement_ids: achievementIdsByCertificateId.get(record.id) ?? [],
      skill_ids: skillIdsByCertificateId.get(record.id) ?? [],
      project_ids: projectIdsByCertificateId.get(record.id) ?? [],
      media_ids: mediaIdsByCertificateId.get(record.id) ?? [],
      documents: mediaLinks.rows.flatMap((link) => {
        if (link.certificate_id !== record.id) return [];
        const media = mediaById.get(link.media_id);
        return media ? [{ id: media.id, filename: media.original_filename, state: media.state, mimeType: media.mime_type, byteSize: media.byte_size, role: link.media_role }] : [];
      }).sort((left, right) => left.role === right.role ? left.filename.localeCompare(right.filename) : left.role === "primary" ? -1 : 1),
    };
  });

  return {
    status: "ready",
    records,
    achievements: achievementResult.rows.map((item) => ({ id: item.id, label: item.title })),
    skills: skillResult.rows.map((item) => ({ id: item.id, label: item.title })),
    projects: projectResult.rows.map((item) => ({ id: item.id, label: item.title })),
    media: mediaResult.rows
      .filter((item) => item.state === "ready")
      .map((item) => ({ id: item.id, label: item.original_filename, state: item.state })),
  };
}

export { certificateColumns };
