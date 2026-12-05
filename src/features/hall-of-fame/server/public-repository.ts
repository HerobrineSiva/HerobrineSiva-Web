import "server-only";
import { getPublicSupabaseClient } from "@/services/database/server";
import { STORAGE_BUCKET } from "@/services/storage/server";
import type {
  HallOfFameCursor,
  HallOfFameImage,
  HallOfFamePost,
} from "@/features/hall-of-fame/types";
import { isHallOfFameUuid } from "@/features/hall-of-fame/server/validation";

const pageSize = 8;
const hallOfFameImagePathPattern =
  /^gallery\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

type FeedRow = {
  id?: unknown;
  title?: unknown;
  body?: unknown;
  published_at?: unknown;
  images?: unknown;
};

export type PublicHallOfFameResult =
  | {
      status: "ready";
      posts: readonly HallOfFamePost[];
      hasMore: boolean;
      nextCursor: HallOfFameCursor | null;
    }
  | { status: "unavailable" | "migration_missing" | "error" };

function isMissingMigration(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST202" || code === "PGRST204" || code === "PGRST205" || code === "42P01";
}

function parseImages(value: unknown): { storagePath: string; altText: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const record = item as Record<string, unknown>;
    if (
      typeof record.storage_path !== "string" ||
      !hallOfFameImagePathPattern.test(record.storage_path)
    ) {
      return [];
    }
    return [{
      storagePath: record.storage_path,
      altText: typeof record.alt_text === "string" ? record.alt_text : "",
    }];
  });
}

export async function getPublicHallOfFameFeed(
  cursor?: HallOfFameCursor | null,
): Promise<PublicHallOfFameResult> {
  if (
    cursor &&
    (!isHallOfFameUuid(cursor.id) ||
      !Number.isFinite(Date.parse(cursor.publishedAt)))
  ) {
    return { status: "error" };
  }

  const database = getPublicSupabaseClient();
  if (database.status !== "available") {
    return { status: "unavailable" };
  }

  const result = await database.client.rpc("get_hall_of_fame_feed", {
    p_before_published_at: cursor?.publishedAt ?? null,
    p_before_id: cursor?.id ?? null,
    p_limit: pageSize + 1,
  });

  if (result.error) {
    return {
      status: isMissingMigration(result.error)
        ? "migration_missing"
        : "error",
    };
  }

  const rows = Array.isArray(result.data) ? (result.data as FeedRow[]) : [];
  const pageRows = rows.slice(0, pageSize);
  const posts: HallOfFamePost[] = [];

  for (const row of pageRows) {
    if (
      typeof row.id !== "string" ||
      typeof row.body !== "string" ||
      typeof row.published_at !== "string"
    ) {
      return { status: "error" };
    }

    const imageRows = parseImages(row.images);
    const images: HallOfFameImage[] = [];
    for (const image of imageRows) {
      const signed = await database.client.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(image.storagePath, 300);
      if (signed.error || !signed.data?.signedUrl) {
        continue;
      }
      images.push({ url: signed.data.signedUrl, altText: image.altText });
    }

    posts.push({
      id: row.id,
      title: typeof row.title === "string" ? row.title : null,
      body: row.body,
      publishedAt: row.published_at,
      images,
    });
  }

  const lastPost = posts.at(-1);
  return {
    status: "ready",
    posts,
    hasMore: rows.length > pageSize,
    nextCursor: lastPost
      ? { publishedAt: lastPost.publishedAt, id: lastPost.id }
      : null,
  };
}
