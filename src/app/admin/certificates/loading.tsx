export default function AdminCertificatesLoading() {
  return (
    <section className="admin-panel" aria-busy="true" aria-labelledby="certificate-loading-title">
      <p className="page-eyebrow">ARCHIVE / CREDENTIALS</p>
      <h2 id="certificate-loading-title">Loading certificate records</h2>
      <p className="achievement-admin-hint" role="status">
        Checking the protected archive store…
      </p>
    </section>
  );
}
