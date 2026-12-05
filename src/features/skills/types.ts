export type SkillCategory =
  | "Technical"
  | "Creative"
  | "Process"
  | "Communication"
  | "Other";

export type SkillLevel =
  | "Exploring"
  | "Learning"
  | "Practicing"
  | "Proficient"
  | "Advanced";

export type SkillImportance = "Supporting" | "Notable" | "Core";

export type SkillStatus = "Draft" | "Pending verification" | "Verified";

export type SkillVisibility = "Public" | "Private" | "Unlisted";

export type SkillLevelValue =
  | "exploring"
  | "learning"
  | "practicing"
  | "proficient"
  | "advanced";

export type SkillImportanceValue = "supporting" | "notable" | "core";

export type SkillVerificationState =
  | "draft"
  | "pending_verification"
  | "verified";

export type SkillVisibilityState = "private" | "unlisted" | "public";

export type SkillPublicationState = "draft" | "published" | "archived";

export type SkillRelation = {
  id: string;
  label: string;
  href: string;
};

export type Skill = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  category: SkillCategory;
  level: SkillLevel;
  importance: SkillImportance;
  status: SkillStatus;
  visibility: SkillVisibility;
  publicationState: SkillPublicationState;
  featured: boolean;
  tags: readonly string[];
  relatedProjects: readonly SkillRelation[];
  relatedAchievements: readonly SkillRelation[];
  relatedCertificates: readonly SkillRelation[];
  relatedMissions: readonly SkillRelation[];
  relatedKnowledgeEntries: readonly SkillRelation[];
  createdAt: string;
  updatedAt: string;
};

export type SkillArchiveState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "empty" }
  | { status: "success"; records: readonly Skill[] };