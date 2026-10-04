import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SkillDetail } from "@/features/skills/components/skill-detail";
import { getSkillBySlug } from "@/features/skills/data/skills";

type SkillRouteProps = PageProps<"/skills/[slug]">;

export async function generateMetadata({ params }: SkillRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const skill = getSkillBySlug(slug);

  return {
    title: skill
      ? `${skill.title} — Skills — HEROBRINE — THE LEGACY ARCHIVE`
      : "Skill not found — HEROBRINE — THE LEGACY ARCHIVE",
    description: skill?.shortDescription,
  };
}

export default async function SkillDetailPage({ params }: SkillRouteProps) {
  const { slug } = await params;
  const skill = getSkillBySlug(slug);

  if (!skill) {
    notFound();
  }

  return <SkillDetail skill={skill} />;
}