import { adminHealthChecks, adminOverviewStats, adminQuickActions } from "@/features/admin/data";

export function AdminDashboard() {
  return (
    <div className="admin-dashboard">
      <section className="admin-panel" aria-labelledby="admin-overview-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">ARCHIVE OVERVIEW</p>
          <h2 id="admin-overview-title">Records at a glance</h2>
        </div>

        <div className="admin-overview-grid" aria-live="polite">
          {adminOverviewStats.map(({ label, value, detail }) => (
            <article key={label} className="admin-stat-card archive-surface">
              <p className="admin-stat-card__label">{label}</p>
              <p className="admin-stat-card__value">{value}</p>
              <p className="admin-stat-card__detail">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-health-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">CONTENT HEALTH</p>
          <h2 id="admin-health-title">Progress checks</h2>
        </div>

        <ul className="admin-list">
          {adminHealthChecks.map(({ title, state, detail }) => (
            <li key={title} className="admin-list__item archive-surface">
              <div className="admin-list__meta">
                <span className="admin-status-badge admin-status-badge--small">{state}</span>
              </div>
              <div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="admin-panel" aria-labelledby="admin-activity-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">RECENT ACTIVITY</p>
          <h2 id="admin-activity-title">Archive activity</h2>
        </div>

        <div className="admin-empty-state archive-surface" role="status">
          <p>No activity recorded yet.</p>
          <span>The archive is ready for the first published update.</span>
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-quick-actions-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">QUICK ACTIONS</p>
          <h2 id="admin-quick-actions-title">Add to the legacy</h2>
        </div>

        <div className="admin-action-list" aria-live="polite">
          {adminQuickActions.map(({ label, status }) => (
            <button
              key={label}
              type="button"
              className="admin-action-button"
              disabled
              aria-label={`${label} — ${status}`}
            >
              <span>{label}</span>
              <small>{status}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
