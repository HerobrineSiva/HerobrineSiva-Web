import { PageContainer } from "@/components/site-shell/page-container";
import { SkillCard } from "@/features/skills/components/skill-card";
import { SkillEmptyState } from "@/features/skills/components/skill-empty-state";
import { getPublicSkills } from "@/features/skills/server/public-repository";
import type { SkillArchiveState } from "@/features/skills/types";

function SkillArchiveContent({ state }: { state: SkillArchiveState }) {
  return (
    <main className="skill-page">
      <PageContainer>
        <header className="skill-page__header">
          <p className="page-eyebrow">ARCHIVE / CAPABILITIES</p>
          <h1 className="page-title">Skills</h1>
          <p className="skill-page__intro">
            Capabilities are recorded as part of an evolving journey, with the
            practice and connected evidence that give each one meaning.
          </p>
        </header>
        <section aria-labelledby="skill-collection-title">
          <div className="skill-collection-heading">
            <div>
              <p className="page-eyebrow">THE RECORD</p>
              <h2 id="skill-collection-title">Capability archive</h2>
            </div>
            <p>Only verified, public records are shown.</p>
          </div>
          {state.status === "loading" ? (
            <p className="skill-state-message" role="status">
              Loading the skills archive...
            </p>
          ) : state.status === "error" ? (
            <p className="skill-state-message" role="alert">
              {state.message}
            </p>
          ) : state.status === "empty" ? (
            <SkillEmptyState />
          ) : (
            <ul className="skill-list">
              {state.records.map((skill) => (
                <li key={skill.id}>
                  <SkillCard skill={skill} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageContainer>
    </main>
  );
}

export function SkillArchiveLoading() {
  return <SkillArchiveContent state={{ status: "loading" }} />;
}

export async function SkillArchive() {
  const result = await getPublicSkills();
  const state: SkillArchiveState =
    result.status === "ready"
      ? result.skills.length > 0
        ? { status: "success", records: result.skills }
        : { status: "empty" }
      : {
          status: "error",
          message: "The skills archive is temporarily unavailable. Please try again later.",
        };

  return <SkillArchiveContent state={state} />;
}