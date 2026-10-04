import Link from "next/link";
import type { Skill } from "@/features/skills/types";

type SkillCardProps = {
  skill: Skill;
};

export function SkillCard({ skill }: SkillCardProps) {
  return (
    <article className="skill-card archive-surface">
      <div className="skill-card__content">
        <div className="skill-card__metadata-line">
          {skill.featured && <span className="skill-card__featured">FEATURED</span>}
          <span className="skill-card__category">{skill.category}</span>
        </div>
        <h2>{skill.title}</h2>
        <p className="skill-card__description">{skill.shortDescription}</p>
        <dl className="skill-card__facts">
          <div>
            <dt>Level</dt>
            <dd>{skill.level}</dd>
          </div>
          <div>
            <dt>Importance</dt>
            <dd>{skill.importance}</dd>
          </div>
        </dl>
        {skill.tags.length > 0 && (
          <ul className="skill-card__tags" aria-label="Skill tags">
            {skill.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        )}
        <Link className="skill-card__link" href={`/skills/${skill.slug}`}>
          Explore capability record <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="skill-card__artifact" aria-hidden="true">
        <span>SKILL / {skill.slug.toUpperCase()}</span>
        <span className="skill-card__artifact-mark">S</span>
        <span>{skill.level.toUpperCase()}</span>
      </div>
    </article>
  );
}