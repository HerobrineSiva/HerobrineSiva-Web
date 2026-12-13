import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import type { Skill, SkillRelation } from "@/features/skills/types";

type SkillDetailProps = {
  skill: Skill;
};

const relationshipGroups = [
  ["Projects", "relatedProjects"],
  ["Achievements", "relatedAchievements"],
  ["Certificates", "relatedCertificates"],
  ["Missions", "relatedMissions"],
  ["Learning entries / knowledge notes", "relatedKnowledgeEntries"],
] as const;

function SkillRelationships({
  label,
  records,
}: {
  label: string;
  records: readonly SkillRelation[];
}) {
  return (
    <section className="skill-detail__relationship" aria-label={label}>
      <p className="page-eyebrow">CONNECTED RECORDS</p>
      <h2>{label}</h2>
      {records.length > 0 ? (
        <ul>
          {records.map((record) => (
            <li key={record.id}>
              {record.href ? (
                <Link href={record.href}>{record.label}</Link>
              ) : (
                record.label
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="skill-detail__relationship-empty">
          No verified {label.toLowerCase()} are connected to this skill yet.
        </p>
      )}
    </section>
  );
}

export function SkillDetail({ skill }: SkillDetailProps) {
  return (
    <main className="skill-page skill-detail-page">
      <PageContainer>
        <Link className="skill-back-link" href="/skills">
          <span aria-hidden="true">←</span> All skills
        </Link>
        <article className="skill-detail">
          <header className="skill-detail__hero archive-surface">
            <p className="page-eyebrow">
              CAPABILITY RECORD / {skill.category.toUpperCase()}
            </p>
            <h1 className="page-title">{skill.title}</h1>
            <p className="skill-detail__summary">{skill.shortDescription}</p>
            <dl className="skill-detail__metadata">
              <div>
                <dt>Level</dt>
                <dd>{skill.level}</dd>
              </div>
              <div>
                <dt>Importance</dt>
                <dd>{skill.importance}</dd>
              </div>
              <div>
                <dt>Record status</dt>
                <dd>{skill.status}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>
                  <time dateTime={skill.createdAt}>{skill.createdAt}</time>
                </dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>
                  <time dateTime={skill.updatedAt}>{skill.updatedAt}</time>
                </dd>
              </div>
            </dl>
            {skill.tags.length > 0 && (
              <ul className="skill-card__tags" aria-label="Skill tags">
                {skill.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            )}
          </header>
          <div className="skill-detail__record">
            <section aria-labelledby="skill-description-title">
              <p className="page-eyebrow">THE PRACTICE</p>
              <h2 id="skill-description-title">Capability record</h2>
              <p>{skill.fullDescription}</p>
            </section>
            {relationshipGroups.map(([label, key]) => (
              <SkillRelationships
                key={key}
                label={label}
                records={skill[key]}
              />
            ))}
          </div>
        </article>
      </PageContainer>
    </main>
  );
}