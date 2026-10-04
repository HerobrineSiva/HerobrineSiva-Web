import type {
  Achievement,
  AchievementArchiveState,
} from "@/features/achievements/types";

export const achievements: readonly Achievement[] = [];

export function getPublicAchievements() {
  return achievements.filter(
    (achievement) =>
      achievement.status === "Verified" && achievement.visibility === "Public",
  );
}

export function getFeaturedAchievements() {
  return getPublicAchievements().filter((achievement) => achievement.featured);
}

export function getAchievementBySlug(slug: string) {
  return getPublicAchievements().find((achievement) => achievement.slug === slug);
}

export function getAchievementArchiveState(): AchievementArchiveState {
  const records = getPublicAchievements();

  return records.length > 0 ? { status: "success", records } : { status: "empty" };
}