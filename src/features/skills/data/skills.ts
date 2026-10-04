import type { Skill, SkillArchiveState } from "@/features/skills/types";

export const skills: readonly Skill[] = [];

export function getPublicSkills() {
  return skills.filter(
    (skill) => skill.status === "Verified" && skill.visibility === "Public",
  );
}

export function getFeaturedSkills() {
  return getPublicSkills().filter((skill) => skill.featured);
}

export function getSkillBySlug(slug: string) {
  return getPublicSkills().find((skill) => skill.slug === slug);
}

export function getSkillArchiveState(): SkillArchiveState {
  const records = getPublicSkills();

  return records.length > 0 ? { status: "success", records } : { status: "empty" };
}