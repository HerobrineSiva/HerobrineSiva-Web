export const knowledgeVisibilities = ["private", "unlisted", "public"] as const;
export type KnowledgeVisibility = (typeof knowledgeVisibilities)[number];

export const knowledgePublicationStates = [
  "draft",
  "published",
  "archived",
] as const;
export type KnowledgePublicationState =
  (typeof knowledgePublicationStates)[number];

export const knowledgeResourceTypes = [
  "documentation",
  "article",
  "video",
  "repository",
  "paper",
  "course",
  "tool",
  "other",
] as const;
export type KnowledgeResourceType = (typeof knowledgeResourceTypes)[number];

export const knowledgeIconIds = [
  "folder",
  "book",
  "code",
  "layers",
  "compass",
  "terminal",
  "database",
  "sparkles",
] as const;
export type KnowledgeIconId = (typeof knowledgeIconIds)[number];

export type KnowledgeReferenceRecord = {
  id: string;
  knowledgeNoteId: string;
  title: string;
  url: string;
  resourceType: KnowledgeResourceType;
  sortOrder: number;
};

export type KnowledgeNoteRecord = {
  id: string;
  parentId: string | null;
  slug: string;
  title: string;
  description: string | null;
  icon: KnowledgeIconId | null;
  body: string;
  visibility: KnowledgeVisibility;
  publicationState: KnowledgePublicationState;
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  references: KnowledgeReferenceRecord[];
};

export type KnowledgeTreeNode = KnowledgeNoteRecord & {
  children: KnowledgeTreeNode[];
};

export type KnowledgeReferenceInput = {
  id?: string;
  title: string;
  url: string;
  resourceType: KnowledgeResourceType;
  sortOrder: number;
};

export type KnowledgeNoteSaveInput = {
  id?: string;
  parentId: string | null;
  slug: string;
  title: string;
  description: string | null;
  icon: KnowledgeIconId | null;
  body: string;
  visibility: KnowledgeVisibility;
  publicationState: KnowledgePublicationState;
  sortOrder: number;
  references: KnowledgeReferenceInput[];
};
