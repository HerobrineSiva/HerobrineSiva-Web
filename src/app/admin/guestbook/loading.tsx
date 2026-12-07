export default function LoadingVisitorAnalytics() {
  return (
    <section
      className="admin-panel"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className="page-eyebrow">COMMUNITY / VISITOR INTELLIGENCE</p>
      <h2>Loading visitor overview</h2>
      <p>Fetching consented visitor records and recent activity.</p>
    </section>
  );
}
