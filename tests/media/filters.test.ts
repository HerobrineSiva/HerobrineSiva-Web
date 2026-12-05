import { describe, expect, it } from "vitest";
import {
  filterAndSortMedia,
  type MediaAdminFilters,
} from "@/features/media/components/media-filters";
import type { MediaAdminRecord } from "@/features/media/server/admin-repository";

const defaults: MediaAdminFilters = {
  search: "",
  type: "",
  state: "",
  visibility: "",
  sortBy: "newest",
};

function media(
  id: string,
  filename: string,
  overrides: Partial<MediaAdminRecord> = {},
): MediaAdminRecord {
  return {
    id,
    original_filename: filename,
    media_type: "image",
    mime_type: "image/png",
    byte_size: 128,
    alt_text: null,
    state: "ready",
    visibility: "private",
    uploaded_by: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    usages: [],
    ...overrides,
  };
}

describe("filterAndSortMedia", () => {
  const records = [
    media("one", "Archive cover.png", {
      created_at: "2026-03-01T00:00:00.000Z",
      visibility: "public",
    }),
    media("two", "Evidence.pdf", {
      media_type: "document",
      mime_type: "application/pdf",
      state: "pending",
      created_at: "2026-02-01T00:00:00.000Z",
    }),
    media("three", "Private scan.png", {
      state: "quarantined",
      created_at: "2026-01-01T00:00:00.000Z",
    }),
  ];

  it("searches filenames and combines type, state, and visibility filters", () => {
    expect(
      filterAndSortMedia(records, {
        ...defaults,
        search: "ARCHIVE",
        type: "image",
        state: "ready",
        visibility: "public",
      }).map(({ id }) => id),
    ).toEqual(["one"]);
    expect(filterAndSortMedia(records, { ...defaults, search: "missing" })).toEqual([]);
  });

  it("sorts by upload date or filename without mutating the source list", () => {
    expect(filterAndSortMedia(records, defaults).map(({ id }) => id)).toEqual([
      "one",
      "two",
      "three",
    ]);
    expect(
      filterAndSortMedia(records, { ...defaults, sortBy: "oldest" }).map(({ id }) => id),
    ).toEqual(["three", "two", "one"]);
    expect(
      filterAndSortMedia(records, { ...defaults, sortBy: "filename" }).map(({ id }) => id),
    ).toEqual(["one", "two", "three"]);
    expect(records.map(({ id }) => id)).toEqual(["one", "two", "three"]);
  });
});
