import { describe, expect, it } from "vitest";
import {
  validateMediaMetadata,
  validateMediaMetadataFields,
} from "@/features/media/server/validation";

const mediaId = "a1111111-1111-4111-8111-111111111111";

function metadataForm(
  overrides: Partial<Record<"id" | "alt_text" | "visibility", string>> = {},
) {
  const form = new FormData();
  form.set("id", mediaId);
  form.set("alt_text", "  Archive preview  ");
  form.set("visibility", "private");
  for (const [key, value] of Object.entries(overrides)) form.set(key, value);
  return form;
}

describe("media metadata validation", () => {
  it("normalizes the record UUID and optional text", () => {
    const form = metadataForm({ id: mediaId.toUpperCase(), alt_text: "  Image of the archive  " });
    expect(validateMediaMetadata(form)).toEqual({
      success: true,
      values: {
        id: mediaId,
        alt_text: "Image of the archive",
        visibility: "private",
      },
    });

    expect(
      validateMediaMetadataFields(metadataForm({ alt_text: "   " })),
    ).toMatchObject({ success: true, values: { alt_text: null } });
  });

  it("rejects malformed or repeated IDs, invalid visibility, oversized text, and duplicate fields", () => {
    expect(validateMediaMetadata(metadataForm({ id: "not-a-uuid" } )).success).toBe(false);
    expect(validateMediaMetadata(metadataForm({ visibility: "listed" })).success).toBe(false);
    expect(
      validateMediaMetadata(metadataForm({ alt_text: "x".repeat(501) })).success,
    ).toBe(false);

    const repeated = metadataForm();
    repeated.append("visibility", "public");
    expect(validateMediaMetadata(repeated)).toMatchObject({
      success: false,
      fieldErrors: { visibility: expect.any(String) },
    });

    const repeatedId = metadataForm();
    repeatedId.append("id", mediaId);
    expect(validateMediaMetadata(repeatedId)).toMatchObject({
      success: false,
      fieldErrors: { id: expect.any(String) },
    });
  });
});
