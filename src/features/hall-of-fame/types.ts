export type HallOfFamePublicationState = "draft" | "published";

export type HallOfFameImage = {
  url: string;
  altText: string;
};

export type HallOfFamePost = {
  id: string;
  title: string | null;
  body: string;
  publishedAt: string;
  images: readonly HallOfFameImage[];
};

export type HallOfFameCursor = {
  publishedAt: string;
  id: string;
};

export type HallOfFamePostInput = {
  id?: string;
  title: string | null;
  body: string;
  publicationState: HallOfFamePublicationState;
  mediaIds: readonly string[];
};
