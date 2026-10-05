import { PageContainer } from "@/components/site-shell/page-container";
import { AchievementCard } from "@/features/achievements/components/achievement-card";
import { AchievementEmptyState } from "@/features/achievements/components/achievement-empty-state";
import { getAchievementArchiveState } from "@/features/achievements/data/achievements";

export async function AchievementArchive() {
  const state = await getAchievementArchiveState();

  return (
    <main className="achievement-page">
      <PageContainer>
        <header className="achievement-page__header">
          <p className="page-eyebrow">ARCHIVE / EVIDENCE</p>
          <h1 className="page-title">Achievements</h1>
          <p className="achievement-page__intro">
            A record of verified progress, preserved as part of HerobrineSiva’s
            evolving archive.
          </p>
        </header>
        <section aria-labelledby="achievement-collection-title">
          <div className="achievement-collection-heading">
            <div>
              <p className="page-eyebrow">THE LEGACY</p>
              <h2 id="achievement-collection-title">Evidence archive</h2>
            </div>
            <p>Only verified records are shown here.</p>
          </div>
          {state.status === "loading" ? (
            <p className="achievement-state-message" role="status">
              Loading the archive...
            </p>
          ) : state.status === "error" ? (
            <p className="achievement-state-message" role="alert">
              {state.message}
            </p>
          ) : state.status === "empty" ? (
            <AchievementEmptyState />
          ) : (
            <ul className="achievement-list">
              {state.records.map((achievement) => (
                <li key={achievement.id}>
                  <AchievementCard achievement={achievement} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageContainer>
    </main>
  );
}