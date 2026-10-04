import { PageContainer } from "@/components/site-shell/page-container";
import type { Achievement } from "@/features/achievements/types";
import Link from "next/link";

type AchievementDetailProps = {
  achievement: Achievement;
};

const relationshipGroups = [
  ["Related skills", "relatedSkills"],
  ["Related projects", "relatedProjects"],
  ["Related certificates", "relatedCertificates"],
  ["Related missions", "relatedMissions"],
  ["Related resume versions", "relatedResumeVersions"],
] as const;

export function AchievementDetail({ achievement }: AchievementDetailProps) {
  const relations = relationshipGroups.flatMap(([label, key]) => {
    const items = achievement[key];
    return items.length > 0 ? [{ label, items }] : [];
  });

  return (
    <main className="achievement-page achievement-detail-page">
      <PageContainer>
        <Link className="achievement-back-link" href="/achievements">
          <span aria-hidden="true">←</span> All achievements
        </Link>
        <div className="achievement-detail">
          <header className="achievement-detail__hero archive-surface">
            <p className="achievement-detail__eyebrow">ACHIEVEMENT UNLOCKED</p>
            <h1>{achievement.title}</h1>
            <p className="achievement-detail__summary">
              {achievement.shortDescription}
            </p>
            <div
              className={`achievement-rarity achievement-rarity--${achievement.rarity.toLowerCase()}`}
            >
              {achievement.rarity}
            </div>
            <dl className="achievement-detail__metadata">
              <div>
                <dt>Category</dt>
                <dd>{achievement.category}</dd>
              </div>
              <div>
                <dt>Importance</dt>
                <dd>{achievement.importance}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{achievement.status}</dd>
              </div>
              {(achievement.date || achievement.year) && (
                <div>
                  <dt>Recorded</dt>
                  <dd>{achievement.date ?? achievement.year}</dd>
                </div>
              )}
            </dl>
          </header>
          <div className="achievement-detail__record">
            <section aria-labelledby="achievement-description-title">
              <p className="page-eyebrow">THE RECORD</p>
              <h2 id="achievement-description-title">Full description</h2>
              <p>{achievement.fullDescription}</p>
            </section>
            {achievement.evidence.length > 0 && (
              <section aria-labelledby="achievement-evidence-title">
                <p className="page-eyebrow">EVIDENCE</p>
                <h2 id="achievement-evidence-title">Supporting record</h2>
                <ul className="achievement-evidence-list">
                  {achievement.evidence.map((evidence) => (
                    <li key={evidence.id}>
                      {evidence.href ? (
                        <a href={evidence.href} aria-label={evidence.alt}>
                          {evidence.label}
                        </a>
                      ) : (
                        <span>{evidence.label}</span>
                      )}
                      <span>{evidence.mediaType}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {relations.map(({ label, items }) => (
              <section key={label} aria-label={label}>
                <p className="page-eyebrow">CONNECTED RECORDS</p>
                <h2>{label}</h2>
                <ul className="achievement-relations-list">
                  {items.map((item) => (
                    <li key={item.id}>
                      {item.href ? <a href={item.href}>{item.label}</a> : item.label}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </PageContainer>
    </main>
  );
}