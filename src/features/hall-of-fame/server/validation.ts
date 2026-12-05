import type {
  HallOfFamePostInput,
  HallOfFamePublicationState,
} from "@/features/hall-of-fame/types";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const controlCharactersPattern = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const allowedPublicationStates: readonly HallOfFamePublicationState[] = [
  "draft",
  "published",
];

export type HallOfFamePostValidation =
  | { success: true; values: HallOfFamePostInput }
  | { success: false; message: string; fieldErrors: Record<string, string> };

function cleanText(value: unknown): string {
  return typeof value === "string"
    ? value.replace(controlCharactersPattern, "").replace(/\r\n/g, "\n").trim()
    : "";
}

export function isHallOfFameUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value.trim());
}

export function validateHallOfFamePostInput(
  input: unknown,
): HallOfFamePostValidation {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return {
      success: false,
      message: "Submit a valid Hall of Fame post.",
      fieldErrors: { root: "Post details are missing." },
    };
  }

  const record = input as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};
  const id =
    typeof record.id === "string" && record.id.trim()
      ? record.id.trim().toLowerCase()
      : undefined;
  if (id && !isHallOfFameUuid(id)) {
    fieldErrors.id = "The post identifier is invalid.";
  }

  const titleText = cleanText(record.title);
  if (titleText.length > 160) {
    fieldErrors.title = "Title must be 160 characters or fewer.";
  }

  const body = cleanText(record.body);
  if (!body) {
    fieldErrors.body = "Write a story before saving the post.";
  } else if (body.length > 10000) {
    fieldErrors.body = "Story must be 10,000 characters or fewer.";
  }

  if (!allowedPublicationStates.includes(record.publicationState as HallOfFamePublicationState)) {
    fieldErrors.publicationState = "Choose draft or published.";
  }

  const mediaIds = Array.isArray(record.mediaIds)
    ? record.mediaIds.map((value) =>
        typeof value === "string" ? value.trim().toLowerCase() : "",
      )
    : [];
  if (
    mediaIds.length > 5 ||
    mediaIds.some((value) => !isHallOfFameUuid(value)) ||
    new Set(mediaIds).size !== mediaIds.length
  ) {
    fieldErrors.mediaIds =
      "Choose up to five distinct, valid photographs.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      success: false,
      message: "Review the highlighted post fields.",
      fieldErrors,
    };
  }

  return {
    success: true,
    values: {
      ...(id ? { id } : {}),
      title: titleText || null,
      body,
      publicationState: record.publicationState as HallOfFamePublicationState,
      mediaIds,
    },
  };
}
