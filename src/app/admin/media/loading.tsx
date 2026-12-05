export default function MediaLibraryLoading() {
  return (
    <section className="admin-panel" aria-labelledby="media-loading-title">
      <p className="page-eyebrow">MODULE / MEDIA LIBRARY</p>
      <h2 id="media-loading-title">Loading media records</h2>
      <p aria-live="polite" role="status">
        Checking the authenticated media archive…
      </p>
    </section>
  );
}
