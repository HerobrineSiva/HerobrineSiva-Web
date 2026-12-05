import type { SkillAdminRecord } from "@/features/skills/server/admin-repository";

export type SkillAdminFilters = {
  search: string;
  category: string;
  level: string;
  verification: string;
  publicationState: string;
  sortBy: "order" | "title" | "updated";
};

export function filterAndSortSkills(
  records: readonly SkillAdminRecord[],
  filters: SkillAdminFilters,
): SkillAdminRecord[] {
  const search = filters.search.trim().toLocaleLowerCase();

  return [...records]
    .filter((record) => !search || record.title.toLocaleLowerCase().includes(search))
    .filter((record) => !filters.category || record.category === filters.category)
    .filter((record) => !filters.level || record.level === filters.level)
    .filter(
      (record) =>
        !filters.verification || record.verification === filters.verification,
    )
    .filter(
      (record) =>
        !filters.publicationState ||
        record.publication_state === filters.publicationState,
    )
    .sort((left, right) => {
      if (filters.sortBy === "title") return left.title.localeCompare(right.title);
      if (filters.sortBy === "updated") {
        return right.updated_at.localeCompare(left.updated_at);
      }
      return left.sort_order - right.sort_order || left.title.localeCompare(right.title);
    });
}
