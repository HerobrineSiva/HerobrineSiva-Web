import { PageContainer } from "@/components/site-shell/page-container";
import { AchievementCard } from "@/features/achievements/components/achievement-card";
import { getFeaturedAchievements } from "@/features/achievements/data/achievements";

export async function FeaturedAchievements() {
  const achievements = await getFeaturedAchievements();

  if (achievements.length === 0) {
    return null;
  }

  return (
    <section className="landing-section featured-achievements" aria-labelledby="featured-achievements-title">
      <PageContainer>
        <header className="landing-section__header">
          <div>
            <p className="page-eyebrow">SELECTED RECORDS</p>
            <h2 className="landing-section__title" id="featured-achievements-title">
              Featured achievements
            </h2>
          </div>
        </header>
        <ul className="achievement-list">
          {achievements.map((achievement) => (
            <li key={achievement.id}>
              <AchievementCard achievement={achievement} />
            </li>
          ))}
        </ul>
      </PageContainer>
    </section>
  );
}