import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AchievementDetail } from "@/features/achievements/components/achievement-detail";
import { getAchievementBySlug } from "@/features/achievements/data/achievements";

type AchievementRouteProps = PageProps<"/achievements/[slug]">;

export async function generateMetadata({ params }: AchievementRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const achievement = await getAchievementBySlug(slug);

  return {
    title: achievement
      ? `${achievement.title} — Achievements — HEROBRINE — THE LEGACY ARCHIVE`
      : "Achievement not found — HEROBRINE — THE LEGACY ARCHIVE",
    description: achievement?.shortDescription,
    ...(achievement ? {
      alternates: { canonical: `/achievements/${encodeURIComponent(slug)}` },
    } : {}),
  };
}

export default async function AchievementPage({
  params,
}: AchievementRouteProps) {
  const { slug } = await params;
  const achievement = await getAchievementBySlug(slug);

  if (!achievement) {
    notFound();
  }

  return <AchievementDetail achievement={achievement} />;
}
