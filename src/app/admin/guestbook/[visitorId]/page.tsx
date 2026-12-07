import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteVisitorHistoryAction } from "@/features/visitor-intelligence/server/actions";
import { getVisitorDetails } from "@/features/visitor-intelligence/server/admin-repository";
import styles from "@/features/visitor-intelligence/components/visitor-details.module.css";

type VisitorDetailsPageProps = {
  params: Promise<{ visitorId: string }>;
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

export default async function VisitorDetailsPage({
  params,
}: VisitorDetailsPageProps) {
  const { visitorId } = await params;
  const result = await getVisitorDetails(visitorId);
  if (result.status === "not_found") notFound();

  if (result.status !== "ready") {
    return (
      <section className="admin-panel" role="alert">
        <h2>Visitor history unavailable</h2>
        <p>
          {result.status === "unavailable"
            ? "The authenticated database is unavailable."
            : "Visitor history could not be loaded."}
        </p>
        <Link href="/admin/guestbook">Return to visitor registry</Link>
      </section>
    );
  }

  const visitor = result.visitor;
  return (
    <div className={styles.detail}>
      <p className="page-eyebrow">VISITOR RECORD / PRIVATE</p>
      <p><Link href="/admin/guestbook">← Visitor registry</Link></p>

      <section className={`admin-panel ${styles.profile}`}>
        <h2>Visitor {visitor.id}</h2>
        <dl>
          <div>
            <dt>Identity status</dt>
            <dd>
              <span
                className={`${styles.identityBadge} ${identityClass(visitor.identityStatus)}`}
              >
                {identityLabel(visitor.identityStatus)}
              </span>
            </dd>
          </div>
          <div><dt>First seen</dt><dd>{formatDate(visitor.firstSeenAt)}</dd></div>
          <div><dt>Last seen</dt><dd>{formatDate(visitor.lastSeenAt)}</dd></div>
          <div><dt>Total sessions</dt><dd>{visitor.totalSessions}</dd></div>
          <div><dt>Total page views</dt><dd>{visitor.totalPageViews}</dd></div>
          <div><dt>Latest device</dt><dd>{visitor.deviceCategory} · {visitor.operatingSystem}</dd></div>
          <div>
            <dt>Latest browser</dt>
            <dd>
              {visitor.browserName}
              {visitor.browserVersion ? ` ${visitor.browserVersion}` : ""}
            </dd>
          </div>
          <div>
            <dt>Account link</dt>
            <dd>
              {visitor.linkedAccount
                ? `${visitor.linkedAccount.provider} · ${formatDate(visitor.linkedAccount.linkedAt)}`
                : "Not linked"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="admin-panel" aria-labelledby="visitor-sessions-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">JOURNEY / SESSION HISTORY</p>
          <h2 id="visitor-sessions-title">Navigation timeline</h2>
        </div>
        {visitor.sessions.length === 0 ? (
          <p className={styles.muted}>No sessions are recorded for this visitor.</p>
        ) : (
          <ol className={styles.sessions}>
            {visitor.sessions.map((session, sessionIndex) => {
              return (
                <li className={styles.session} key={session.id}>
                  <article>
                    <header>
                      <div>
                        <p className="page-eyebrow">
                          SESSION {visitor.sessions.length - sessionIndex}
                        </p>
                        <h3>{formatDate(session.startedAt)}</h3>
                      </div>
                      <span
                        className={`${styles.sessionState} ${
                          session.isActive
                            ? styles.sessionActive
                            : styles.sessionEnded
                        }`}
                      >
                        {session.isActive
                          ? "Active"
                          : session.endedAt
                            ? `Ended ${formatDate(session.endedAt)}`
                            : "Timed out after inactivity"}
                      </span>
                    </header>
                    <p className={styles.sessionMeta}>
                      {session.deviceCategory} · {session.operatingSystem} ·{" "}
                      {session.browserName}
                      {session.browserVersion
                        ? ` ${session.browserVersion}`
                        : ""}
                      {session.referrerSource
                        ? ` · referred by ${session.referrerSource}`
                        : " · direct or internal referral"}
                      {` · ${session.pageViewCount} page views`}
                    </p>
                    {session.pageViews.length === 0 ? (
                      <p className={styles.muted}>No page views recorded.</p>
                    ) : (
                      <ol className={styles.timeline}>
                        {session.pageViews.map((view) => (
                          <li key={view.id}>
                            <span className={styles.sequence}>
                              {view.sequenceNumber}
                            </span>
                            <div>
                              <strong>{view.pageTitle || "Untitled page"}</strong>
                              <code>{view.pagePath}</code>
                              {view.previousPagePath && (
                                <small>From {view.previousPagePath}</small>
                              )}
                            </div>
                            <time dateTime={view.viewedAt}>
                              {formatDate(view.viewedAt)}
                            </time>
                          </li>
                        ))}
                      </ol>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className={`admin-panel ${styles.deletePanel}`}>
        <h2>Delete visitor history</h2>
        <p>
          Permanently deletes this visitor, sessions, page views, and account
          link. This cannot be undone.
        </p>
        <form action={deleteVisitorHistoryAction}>
          <input type="hidden" name="visitorId" value={visitor.id} />
          <label>
            Type DELETE to confirm
            <input name="confirmation" required pattern="DELETE" />
          </label>
          <button type="submit">Delete visitor record</button>
        </form>
      </section>
    </div>
  );
}
