import Link from "next/link";
import type { Achievement } from "@/features/achievements/types";

type AchievementCardProps = {
  achievement: Achievement;
};

export function AchievementCard({ achievement }: AchievementCardProps) {
  return (
    <article
      className="achievement-card archive-surface"
      aria-labelledby={`achievement-${achievement.slug}-title`}
    >
      <div className="achievement-card__artifact" aria-hidden="true">
        <span className="achievement-card__artifact-mark">THE LEGACY</span>
      </div>
      <div className="achievement-card__content">
        <div className="achievement-card__meta">
          <span>{achievement.category}</span>
          <span
            className={`achievement-rarity achievement-rarity--${achievement.rarity.toLowerCase()}`}
          >
            {achievement.rarity}
          </span>
        </div>
        <p className="achievement-card__eyebrow">ACHIEVEMENT UNLOCKED</p>
        <h2 id={`achievement-${achievement.slug}-title`}>{achievement.title}</h2>
        <p className="achievement-card__description">
          {achievement.shortDescription}
        </p>
        <dl className="achievement-card__metadata">
          <div>
            <dt>Importance</dt>
            <dd>{achievement.importance}</dd>
          </div>
          {(achievement.year || achievement.date) && (
            <div>
              <dt>Recorded</dt>
              <dd>{achievement.date ?? achievement.year}</dd>
            </div>
          )}
        </dl>
        <Link
          className="achievement-card__link"
          href={`/achievements/${achievement.slug}`}
        >
          View evidence <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}