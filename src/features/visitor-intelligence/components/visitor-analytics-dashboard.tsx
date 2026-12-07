import Link from "next/link";
import type { VisitorAnalyticsData } from "@/features/visitor-intelligence/server/admin-repository";
import styles from "@/features/visitor-intelligence/components/visitor-analytics-dashboard.module.css";

type Props = {
  data: VisitorAnalyticsData;
  notice?: string;
  retentionDays: number;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function identityLabel(value: string) {
  if (value === "google_verified") return "Google verified";
  if (value === "account_linked") return "Account linked";
  return "Anonymous";
}

function identityClass(value: string) {
  if (value === "google_verified") return styles.identityGoogle;
  if (value === "account_linked") return styles.identityLinked;
  return styles.identityAnonymous;
}

function BarList({
  title,
  values,
  labelKey,
  countKey,
}: {
  title: string;
  values: readonly Record<string, string | number>[];
  labelKey: string;
  countKey: string;
}) {
  const max = Math.max(1, ...values.map((row) => Number(row[countKey]) || 0));
  return (
    <section className={`admin-panel ${styles.chart}`} aria-label={title}>
      <h3>{title}</h3>
      {values.length === 0 ? (
        <p className={styles.muted}>No activity recorded yet.</p>
      ) : (
        <ul>
          {values.map((row) => {
            const label = String(row[labelKey]);
            const count = Number(row[countKey]) || 0;
            return (
              <li key={label}>
                <span>{label}</span>
                <span className={styles.barTrack} aria-hidden="true">
                  <span style={{ width: `${(count / max) * 100}%` }} />
                </span>
                <strong>{count}</strong>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function pageHref(
  current: Extract<VisitorAnalyticsData, { status: "ready" }>,
  page: number,
) {
  const params = new URLSearchParams();
  if (current.search) params.set("search", current.search);
  if (current.device) params.set("device", current.device);
  if (current.identity) params.set("identity", current.identity);
  if (current.browser) params.set("browser", current.browser);
  params.set("page", String(page));
  return `/admin/guestbook?${params.toString()}`;
}

export function VisitorAnalyticsDashboard({
  data,
  notice,
  retentionDays,
}: Props) {
  if (data.status !== "ready") {
    return (
      <section className="admin-panel" role="alert">
        <p className="page-eyebrow">MODULE / VISITOR INTELLIGENCE</p>
        <h2>Visitor records unavailable</h2>
        <p>
          {data.status === "unavailable"
            ? "The authenticated database is unavailable. No visitor records were changed."
            : "Visitor records could not be loaded. Verify that the visitor analytics migration is installed."}
        </p>
      </section>
    );
  }

  const { summary } = data;
  const totalPages = Math.max(1, Math.ceil(data.totalCount / data.pageSize));
  const activityMax = Math.max(
    1,
    ...summary.dailyActivity.map((item) => item.views),
  );
  return (
    <div className={styles.dashboard}>
      <section className="admin-panel">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">COMMUNITY / VISITOR INTELLIGENCE</p>
          <h2>Consent-based visitor analytics</h2>
          <p className={styles.muted}>
            Collection is opt-in. No raw IP addresses or page URL query strings
            are recorded. Records are automatically removed after {retentionDays}{" "}
            days; change the server-side retention setting between 30 and 730
            days to configure this period.
          </p>
        </div>
        {notice === "visitor-deleted" && (
          <p className={styles.notice} role="status">
            Visitor record and its linked history were deleted.
          </p>
        )}
        {notice && notice !== "visitor-deleted" && (
          <p className={styles.notice} role="alert">
            The requested action could not be completed ({notice}).
          </p>
        )}
      </section>

      <section className={styles.metrics} aria-label="Visitor overview">
        {[
          ["Total visitors", summary.totalVisitors],
          ["New visitors · 30 days", summary.newVisitors],
          ["Returning visitors", summary.returningVisitors],
          ["Active sessions · 30 min", summary.activeSessions],
          ["Total page views", summary.totalPageViews],
        ].map(([label, value]) => (
          <article className={styles.metric} key={label}>
            <p>{label}</p>
            <strong>{value}</strong>
          </article>
        ))}
      </section>

      <section className={styles.analytics} aria-label="Visitor analytics">
        <BarList
          title="Most visited pages · 30 days"
          values={summary.topPages}
          labelKey="path"
          countKey="views"
        />
        <BarList
          title="Browser distribution"
          values={summary.browsers}
          labelKey="name"
          countKey="visitors"
        />
        <BarList
          title="Device distribution"
          values={summary.devices}
          labelKey="name"
          countKey="visitors"
        />
        <BarList
          title="Referral domains"
          values={summary.referrers}
          labelKey="source"
          countKey="visits"
        />
      </section>

      <section className="admin-panel" aria-labelledby="visitor-history-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">REGISTRY / CONSENTED BROWSERS</p>
          <h2 id="visitor-history-title">Visitor registry</h2>
        </div>
        <form className={styles.filters} method="get">
          <label>
            Search visitor ID or browser
            <input
              type="search"
              name="search"
              defaultValue={data.search}
              maxLength={80}
            />
          </label>
          <label>
            Identity
            <select name="identity" defaultValue={data.identity}>
              <option value="">All identities</option>
              <option value="anonymous">Anonymous</option>
              <option value="google_verified">Google verified</option>
              <option value="account_linked">Account linked</option>
            </select>
          </label>
          <label>
            Device
            <select name="device" defaultValue={data.device}>
              <option value="">All devices</option>
              <option value="desktop">Desktop</option>
              <option value="mobile">Mobile</option>
              <option value="tablet">Tablet</option>
            </select>
          </label>
          <label>
            Browser
            <input
              type="search"
              name="browser"
              defaultValue={data.browser}
              maxLength={40}
            />
          </label>
          <button type="submit">Apply filters</button>
        </form>

        {data.visitors.length === 0 ? (
          <div className={styles.emptyState} role="status">
            <h3>No matching consented visitors</h3>
            <p>
              Visitor records appear after a person chooses to allow optional
              analytics on the public site. No sample records are displayed.
            </p>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Visitor ID</th>
                  <th scope="col">Identity</th>
                  <th scope="col">First / last seen</th>
                  <th scope="col">Sessions / views</th>
                  <th scope="col">Device</th>
                  <th scope="col">Browser</th>
                </tr>
              </thead>
              <tbody>
                {data.visitors.map((visitor) => (
                  <tr key={visitor.id}>
                    <td>
                      <Link href={`/admin/guestbook/${visitor.id}`}>
                        {visitor.id.slice(0, 8)}…
                      </Link>
                    </td>
                    <td>
                      <span
                        className={`${styles.identityBadge} ${identityClass(visitor.identityStatus)}`}
                      >
                        {identityLabel(visitor.identityStatus)}
                      </span>
                    </td>
                    <td>
                      <span>{formatDate(visitor.firstSeenAt)}</span>
                      <small>{formatDate(visitor.lastSeenAt)}</small>
                    </td>
                    <td>
                      {visitor.totalSessions} / {visitor.totalPageViews}
                    </td>
                    <td>
                      {visitor.deviceCategory}
                      <small>{visitor.operatingSystem}</small>
                    </td>
                    <td>
                      {visitor.browserName}
                      {visitor.browserVersion ? ` ${visitor.browserVersion}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <nav className={styles.pagination} aria-label="Visitor registry pages">
          <span>
            {data.totalCount} record{data.totalCount === 1 ? "" : "s"} · Page{" "}
            {data.page} of {totalPages}
          </span>
          <div>
            {data.page > 1 && <Link href={pageHref(data, data.page - 1)}>Previous</Link>}
            {data.page < totalPages && (
              <Link href={pageHref(data, data.page + 1)}>Next</Link>
            )}
          </div>
        </nav>
      </section>

      <section className={`admin-panel ${styles.history}`} aria-label="Historical visitor activity">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">HISTORY / 30 DAYS</p>
          <h2>Daily page views</h2>
        </div>
        {summary.dailyActivity.length === 0 ? (
          <p className={styles.muted}>No historical activity recorded yet.</p>
        ) : (
          <ol>
            {summary.dailyActivity.map(({ day, views }) => (
              <li key={day}>
                <time dateTime={day}>{day}</time>
                <span className={styles.barTrack} aria-hidden="true">
                  <span style={{ width: `${(views / activityMax) * 100}%` }} />
                </span>
                <strong>{views}</strong>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
