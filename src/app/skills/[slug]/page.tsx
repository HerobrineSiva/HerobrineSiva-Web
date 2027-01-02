import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { SkillDetail } from "@/features/skills/components/skill-detail";
import { getPublicSkillBySlug } from "@/features/skills/server/public-repository";

type SkillRouteProps = PageProps<"/skills/[slug]">;

export async function generateMetadata({ params }: SkillRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicSkillBySlug(slug);
  const skill = result.status === "ready" ? result.skill : null;

  return {
    ...(skill ? {
      alternates: { canonical: `/skills/${encodeURIComponent(slug)}` },
    } : {}),
    title: skill
      ? `${skill.title} — Skills — HEROBRINE — THE LEGACY ARCHIVE`
      : result.status === "error" || result.status === "unavailable"
        ? "Skills temporarily unavailable — HEROBRINE — THE LEGACY ARCHIVE"
        : "Skill not found — HEROBRINE — THE LEGACY ARCHIVE",
    description: skill?.shortDescription,
  };
}

export default async function SkillDetailPage({ params }: SkillRouteProps) {
  const { slug } = await params;
  const result = await getPublicSkillBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status !== "ready") {
    return (
      <main className="skill-page skill-detail-page">
        <PageContainer>
          <Link className="skill-back-link" href="/skills">
            <span aria-hidden="true">←</span> All skills
          </Link>
          <p className="skill-state-message" role="alert">
            Skill details are temporarily unavailable. Please try again later.
          </p>
        </PageContainer>
      </main>
    );
  }

  return <SkillDetail skill={result.skill} />;
}
