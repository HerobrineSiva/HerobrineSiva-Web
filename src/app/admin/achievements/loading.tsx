export default function AdminAchievementsLoading() {
  return (
    <section className="admin-panel" aria-labelledby="achievement-loading-title" aria-busy="true">
      <p className="page-eyebrow">ARCHIVE / EVIDENCE</p>
      <h2 id="achievement-loading-title">Loading achievement records</h2>
      <p className="achievement-admin-hint" role="status">
        Checking the protected archive store…
      </p>
    </section>
  );
}