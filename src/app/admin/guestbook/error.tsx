"use client";

export default function VisitorAnalyticsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="admin-panel" role="alert">
      <p className="page-eyebrow">COMMUNITY / VISITOR INTELLIGENCE</p>
      <h2>Visitor analytics could not be loaded</h2>
      <p>No visitor data was changed. Try the request again.</p>
      <button type="button" className="admin-action-button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
