import { describe, expect, it } from "vitest";
import {
  isHallOfFameUuid,
  validateHallOfFamePostInput,
} from "@/features/hall-of-fame/server/validation";

const postId = "a1111111-1111-4111-8111-111111111111";
const mediaId = "b2222222-2222-4222-8222-222222222222";

describe("Hall of Fame validation", () => {
  it("accepts a story without a title and normalizes its content", () => {
    expect(
      validateHallOfFamePostInput({
        title: "   ",
        body: "  A moment worth keeping.\r\n",
        publicationState: "draft",
        mediaIds: [mediaId.toUpperCase()],
      }),
    ).toEqual({
      success: true,
      values: {
        title: null,
        body: "A moment worth keeping.",
        publicationState: "draft",
        mediaIds: [mediaId],
      },
    });
  });

  it("rejects invalid identifiers, duplicate images, and oversized stories", () => {
    const result = validateHallOfFamePostInput({
      id: "not-an-id",
      title: "A memory",
      body: "x".repeat(10001),
      publicationState: "published",
      mediaIds: [mediaId, mediaId],
    });

    expect(result).toMatchObject({
      success: false,
      fieldErrors: {
        id: expect.any(String),
        body: expect.any(String),
        mediaIds: expect.any(String),
      },
    });
    expect(isHallOfFameUuid(postId)).toBe(true);
    expect(isHallOfFameUuid("not-an-id")).toBe(false);
  });
});
