export default function SkillsAdminLoading() {
  return (
    <section className="admin-panel" aria-labelledby="skills-loading-title">
      <p className="page-eyebrow">MODULE / SKILLS</p>
      <h2 id="skills-loading-title">Loading skill records</h2>
      <p aria-live="polite" role="status">
        Checking the authenticated skills archive…
      </p>
    </section>
  );
}
