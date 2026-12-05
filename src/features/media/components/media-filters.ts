import type { MediaAdminRecord } from "@/features/media/server/admin-repository";
import type { MediaState, MediaVisibility } from "@/services/storage/server";

export type MediaAdminFilters = {
  search: string;
  type: "" | "image" | "document";
  state: "" | MediaState;
  visibility: "" | MediaVisibility;
  sortBy: "newest" | "oldest" | "filename";
};

export function filterAndSortMedia(
  records: readonly MediaAdminRecord[],
  filters: MediaAdminFilters,
): MediaAdminRecord[] {
  const search = filters.search.trim().toLocaleLowerCase();

  return [...records]
    .filter(
      (record) =>
        !search ||
        record.original_filename.toLocaleLowerCase().includes(search),
    )
    .filter((record) => !filters.type || record.media_type === filters.type)
    .filter((record) => !filters.state || record.state === filters.state)
    .filter(
      (record) =>
        !filters.visibility || record.visibility === filters.visibility,
    )
    .sort((left, right) => {
      if (filters.sortBy === "filename") {
        return left.original_filename.localeCompare(right.original_filename);
      }
      const dateOrder =
        new Date(left.created_at).getTime() - new Date(right.created_at).getTime();
      return filters.sortBy === "oldest" ? dateOrder : -dateOrder;
    });
}
