export type AchievementCategory =
  | "Learning"
  | "Building"
  | "Community"
  | "Personal";

export type AchievementRarity =
  | "Common"
  | "Uncommon"
  | "Rare"
  | "Epic"
  | "Legendary";

export type AchievementImportance = "Supporting" | "Notable" | "Major";

export type AchievementStatus = "Draft" | "Pending verification" | "Verified";

export type AchievementVisibility = "Public" | "Private" | "Unlisted";

export type AchievementEvidence = {
  id: string;
  label: string;
  mediaType: "Image" | "Document" | "Link";
  href?: string;
  alt?: string;
};

export type AchievementRelation = {
  id: string;
  label: string;
  href?: string;
};

export type Achievement = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  category: AchievementCategory;
  date: string | null;
  year: number | null;
  rarity: AchievementRarity;
  importance: AchievementImportance;
  status: AchievementStatus;
  evidence: readonly AchievementEvidence[];
  relatedSkills: readonly AchievementRelation[];
  relatedProjects: readonly AchievementRelation[];
  relatedCertificates: readonly AchievementRelation[];
  relatedMissions: readonly AchievementRelation[];
  relatedResumeVersions: readonly AchievementRelation[];
  featured: boolean;
  visibility: AchievementVisibility;
};

export type AchievementArchiveState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "empty" }
  | { status: "success"; records: readonly Achievement[] };