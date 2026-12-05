import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { STORAGE_BUCKET } from "@/services/storage/server";
import { getAdminSupabaseClient } from "@/services/database/server";

const hallOfFameImagePathPattern =
  /^gallery\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

export type HallOfFameAdminImage = {
  mediaId: string;
  url: string;
  altText: string;
  filename: string;
};

export type HallOfFameAdminPost = {
  id: string;
  title: string | null;
  body: string;
  publicationState: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  images: readonly HallOfFameAdminImage[];
};

export type HallOfFameAdminData =
  | {
      status: "ready";
      posts: readonly HallOfFameAdminPost[];
    }
  | {
      status: "forbidden" | "unavailable" | "migration_missing" | "error";
    };

type PageResult<Row> = {
  data: Row[] | null;
  error: unknown;
  count: number | null;
};

async function loadAllRows<Row>(
  getPage: (from: number, to: number) => PromiseLike<PageResult<Row>>,
): Promise<{ success: true; rows: Row[] } | { success: false; error: unknown }> {
  const pageSize = 1000;
  const rows: Row[] = [];
  let expectedCount: number | null = null;
  let from = 0;

  while (true) {
    const result = await getPage(from, from + pageSize - 1);
    if (
      result.error ||
      result.count === null ||
      result.count < 0 ||
      !Number.isInteger(result.count)
    ) {
      return { success: false, error: result.error };
    }

    if (expectedCount === null) expectedCount = result.count;
    else if (result.count !== expectedCount) return { success: false, error: null };

    const page = result.data ?? [];
    const expectedPageSize = Math.min(pageSize, expectedCount - from);
    if (page.length !== expectedPageSize) return { success: false, error: null };

    rows.push(...page);
    if (rows.length === expectedCount) return { success: true, rows };
    from += pageSize;
  }
}

function isMissingMigration(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "42P01";
}

export async function getHallOfFameAdminData(): Promise<HallOfFameAdminData> {
  const session = await requireAdmin("/admin/hall-of-fame");
  if (session.role !== "owner") return { status: "forbidden" };

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const postsResult = await loadAllRows<Record<string, unknown>>((from, to) =>
    database.client
      .from("hall_of_fame_posts")
      .select(
        "id,title,body,publication_state,published_at,created_at,updated_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
  );

  if (!postsResult.success) {
    const missing = isMissingMigration(postsResult.error);
    return { status: missing ? "migration_missing" : "error" };
  }

  const postRows = postsResult.rows;

  const mediaResult = await loadAllRows<Record<string, unknown>>((from, to) =>
    database.client
      .from("hall_of_fame_post_media")
      .select(
        "post_id,media_id,sort_order,media:media_id(id,storage_bucket,storage_path,alt_text,original_filename,media_type,state)",
        { count: "exact" },
      )
      .order("post_id")
      .order("sort_order")
      .order("media_id")
      .range(from, to),
  );
  if (!mediaResult.success) {
    return {
      status: isMissingMigration(mediaResult.error)
        ? "migration_missing"
        : "error",
    };
  }

  const mediaByPostId = new Map<string, Record<string, unknown>[]>();
  for (const relation of mediaResult.rows) {
    if (typeof relation.post_id !== "string") return { status: "error" };
    const relations = mediaByPostId.get(relation.post_id) ?? [];
    relations.push(relation);
    mediaByPostId.set(relation.post_id, relations);
  }

  const mappedPosts = await Promise.all(
    postRows.map(async (row): Promise<HallOfFameAdminPost | null> => {
      if (
        typeof row.id !== "string" ||
        typeof row.body !== "string" ||
        typeof row.created_at !== "string" ||
        typeof row.updated_at !== "string"
      ) {
        return null;
      }

      const images = await Promise.all(
        (mediaByPostId.get(row.id) ?? []).map(async (relation) => {
          const media = relation.media as Record<string, unknown> | null;
          if (
            !media ||
            typeof relation.media_id !== "string" ||
            media.storage_bucket !== STORAGE_BUCKET ||
            media.media_type !== "image" ||
            media.state !== "ready" ||
            typeof media.storage_path !== "string" ||
            !hallOfFameImagePathPattern.test(media.storage_path)
          ) {
            return null;
          }
          const signed = await database.client.storage
            .from(STORAGE_BUCKET)
            .createSignedUrl(media.storage_path, 900);
          if (signed.error || !signed.data?.signedUrl) return null;
          return {
            mediaId: relation.media_id,
            url: signed.data.signedUrl,
            altText: typeof media.alt_text === "string" ? media.alt_text : "",
            filename:
              typeof media.original_filename === "string"
                ? media.original_filename
                : "Photograph",
          };
        }),
      );
      return {
        id: row.id,
        title: typeof row.title === "string" ? row.title : null,
        body: row.body,
        publicationState:
          typeof row.publication_state === "string"
            ? row.publication_state
            : "draft",
        publishedAt:
          typeof row.published_at === "string" ? row.published_at : null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        images: images.filter(
          (image): image is HallOfFameAdminImage => image !== null,
        ),
      };
    }),
  );
  const posts = mappedPosts.filter(
    (post): post is HallOfFameAdminPost => post !== null,
  );
  if (posts.length !== postRows.length) return { status: "error" };

  return {
    status: "ready",
    posts,
  };
}
