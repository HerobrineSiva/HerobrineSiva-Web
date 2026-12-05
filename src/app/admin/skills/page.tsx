import { SkillManager } from "@/features/skills/components/skill-manager";
import { getAdminSkillData } from "@/features/skills/server/admin-repository";

type AdminSkillsPageProps = {
  searchParams: Promise<{ edit?: string | string[] }>;
};

export default async function AdminSkillsPage({
  searchParams,
}: AdminSkillsPageProps) {
  const query = await searchParams;
  const data = await getAdminSkillData();

  if (data.status !== "ready") {
    return (
      <section className="admin-panel" aria-labelledby="skills-unavailable-title">
        <p className="page-eyebrow">MODULE / SKILLS</p>
        <h2 id="skills-unavailable-title">Skill storage unavailable</h2>
        <p role="alert">
          {data.status === "unavailable"
            ? "The authenticated Supabase database is unavailable. No skill records were changed."
            : "Skill records could not be loaded. No records were changed."}
        </p>
      </section>
    );
  }

  const editValue = Array.isArray(query.edit) ? query.edit[0] : query.edit;
  return <SkillManager data={data} initialEditId={editValue} />;
}
