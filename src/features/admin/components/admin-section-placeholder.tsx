type AdminSectionPlaceholderProps = {
  title: string;
};

export function AdminSectionPlaceholder({ title }: AdminSectionPlaceholderProps) {
  return (
    <section className="admin-panel admin-panel--placeholder" aria-labelledby="admin-section-title">
      <div className="admin-panel__heading">
        <p className="page-eyebrow">MODULE / FUTURE WORK</p>
        <h2 id="admin-section-title">{title}</h2>
      </div>

      <div className="admin-empty-state archive-surface" role="status">
        <p>This archive module is not implemented yet.</p>
        <span>The owner workflow will be added in the next content-management step.</span>
      </div>
    </section>
  );
}
