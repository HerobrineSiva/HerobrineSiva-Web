import "server-only";
import type {
  Certificate,
  CertificateArchiveState,
} from "@/features/certificates/types";
import {
  listPublicArchiveRecords,
  listPublicCertificateRelations,
} from "@/services/database/public-archive";

type AchievementRelationRow = {
  certificate_id: string;
  achievements?: { id: string; slug: string; title: string } | null;
};

type SkillRelationRow = {
  certificate_id: string;
  skills?: { id: string; slug: string; title: string } | null;
};

type ProjectRelationRow = {
  certificate_id: string;
  projects?: { id: string; slug: string; title: string } | null;
};

function mapCertificate(
  row: Record<string, unknown>,
  achievementRows: readonly AchievementRelationRow[],
  skillRows: readonly SkillRelationRow[],
  projectRows: readonly ProjectRelationRow[],
): Certificate {
  const issuedOn = typeof row.issued_on === "string" ? row.issued_on : null;
  const verification =
    row.verification === "verified"
      ? "Verified"
      : row.verification === "pending_verification"
        ? "Pending verification"
        : "Draft";

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    issuer: String(row.issuer),
    issued_on: issuedOn,
    year: issuedOn ? Number(issuedOn.slice(0, 4)) : null,
    description: String(row.description),
    media: null,
    relatedAchievements: achievementRows.flatMap((rel) =>
      rel.achievements
        ? [
            {
              id: rel.achievements.id,
              label: rel.achievements.title,
              href: `/achievements/${rel.achievements.slug}`,
            },
          ]
        : [],
    ),
    relatedSkills: skillRows.flatMap((rel) =>
      rel.skills
        ? [
            {
              id: rel.skills.id,
              label: rel.skills.title,
              href: `/skills/${rel.skills.slug}`,
            },
          ]
        : [],
    ),
    relatedProjects: projectRows.flatMap((rel) =>
      rel.projects
        ? [
            {
              id: rel.projects.id,
              label: rel.projects.title,
              href: `/projects/${rel.projects.slug}`,
            },
          ]
        : [],
    ),
    visibility:
      row.visibility === "public"
        ? "Public"
        : row.visibility === "unlisted"
          ? "Unlisted"
          : "Private",
    featured: row.featured === true,
    status: verification,
  };
}

async function getPublicCertificateRecords() {
  const query = await listPublicArchiveRecords("certificates");
  if (query.status !== "ready") {
    return query;
  }

  const relations = await listPublicCertificateRelations(
    query.rows.map((row) => String(row.id)),
  );
  if (relations.status !== "ready") {
    return { status: "error" as const, reason: "query_failed" as const };
  }

  const achievementRows =
    relations.achievements as unknown as readonly AchievementRelationRow[];
  const skillRows =
    relations.skills as unknown as readonly SkillRelationRow[];
  const projectRows =
    relations.projects as unknown as readonly ProjectRelationRow[];

  const records = query.rows.map((row) =>
    mapCertificate(
      row,
      achievementRows.filter((rel) => rel.certificate_id === row.id),
      skillRows.filter((rel) => rel.certificate_id === row.id),
      projectRows.filter((rel) => rel.certificate_id === row.id),
    ),
  );

  return { status: "ready" as const, records };
}

export type PublicCertificatesResult =
  | { status: "ready"; records: readonly Certificate[] }
  | { status: "error"; message: string };

export async function getPublicCertificates(): Promise<PublicCertificatesResult> {
  const result = await getPublicCertificateRecords();
  if (result.status !== "ready") {
    return {
      status: "error",
      message: "The public certificate archive is temporarily unavailable.",
    };
  }

  return { status: "ready", records: result.records };
}

export type FeaturedCertificatesResult =
  | { status: "ready"; records: readonly Certificate[] }
  | { status: "error"; message: string };

export async function getFeaturedCertificates(): Promise<FeaturedCertificatesResult> {
  const result = await getPublicCertificates();
  if (result.status !== "ready") {
    return result;
  }

  return {
    status: "ready",
    records: result.records.filter((certificate) => certificate.featured),
  };
}

export type CertificateDetailResult =
  | { status: "ready"; certificate: Certificate }
  | { status: "not_found" }
  | { status: "error"; message: string };

export async function getCertificateDetail(
  slug: string,
): Promise<CertificateDetailResult> {
  const result = await getPublicCertificates();
  if (result.status !== "ready") {
    return {
      status: "error",
      message: "The certificate record is temporarily unavailable.",
    };
  }

  const certificate = result.records.find((item) => item.slug === slug);
  if (!certificate) {
    return { status: "not_found" };
  }

  return { status: "ready", certificate };
}

export async function getCertificateBySlug(
  slug: string,
): Promise<Certificate | undefined> {
  const result = await getCertificateDetail(slug);
  return result.status === "ready" ? result.certificate : undefined;
}

export async function getCertificateArchiveState(): Promise<CertificateArchiveState> {
  const result = await getPublicCertificates();

  if (result.status !== "ready") {
    return {
      status: "error",
      message: "The public certificate archive is temporarily unavailable.",
    };
  }

  return result.records.length > 0
    ? { status: "success", records: result.records }
    : { status: "empty" };
}
