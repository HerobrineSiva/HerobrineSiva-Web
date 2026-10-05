import { AchievementManager } from "@/features/achievements/components/achievement-manager";
import { getAdminAchievementData } from "@/features/achievements/server/admin-repository";

type AdminAchievementsPageProps = {
  searchParams: Promise<{ edit?: string | string[]; notice?: string | string[] }>;
};

export default async function AdminAchievementsPage({ searchParams }: AdminAchievementsPageProps) {
  const query = await searchParams;
  const data = await getAdminAchievementData();

  if (data.status !== "ready") {
    return (
      <section className="admin-panel" aria-labelledby="achievement-unavailable-title">
        <p className="page-eyebrow">MODULE / ACHIEVEMENTS</p>
        <h2 id="achievement-unavailable-title">Achievement storage unavailable</h2>
        <p role="alert">
          {data.status === "unavailable"
            ? "The Supabase database or authenticated admin database token is not configured. No records were created or changed."
            : "Achievement records could not be loaded. No records were changed."}
        </p>
      </section>
    );
  }

  const editValue = Array.isArray(query.edit) ? query.edit[0] : query.edit;
  const noticeValue = Array.isArray(query.notice) ? query.notice[0] : query.notice;

  return (
    <AchievementManager
      data={data}
      initialEditId={editValue}
      notice={noticeValue}
    />
  );
}
