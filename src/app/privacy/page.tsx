import type { Metadata } from "next";
import { PageContainer } from "@/components/site-shell/page-container";
import styles from "@/app/privacy/privacy-page.module.css";

export const metadata: Metadata = {
  title: "Privacy Notice — HEROBRINE — THE LEGACY ARCHIVE",
  alternates: { canonical: "/privacy" },
  description:
    "Privacy information and controls for optional first-party visitor analytics.",
};

export default function PrivacyPage() {
  const retentionDays = Number(
    process.env.VISITOR_ANALYTICS_RETENTION_DAYS ?? 180,
  );
  const safeRetentionDays =
    Number.isInteger(retentionDays) &&
    retentionDays >= 30 &&
    retentionDays <= 730
      ? retentionDays
      : 180;

  return (
    <main className={styles.page}>
      <PageContainer>
        <header className={styles.header}>
          <p className="page-eyebrow">PRIVACY / VISITOR ANALYTICS</p>
          <h1 className="page-title">Your privacy choices</h1>
          <p>
            You can browse the public archive without registering or signing in.
            First-party analytics are enabled for new visitors by default, and
            you can turn them off at any time.
          </p>
        </header>
        <div className={styles.content}>
          <section>
            <h2>First-party analytics and your choices</h2>
            <p>
              Analytics starts by default on public pages unless this browser
              has a saved decline. The Allow Analytics preference is enabled by
              default; changes take effect when you save them. Declining does
              not limit site access. A first-party cookie stores a random
              pseudonymous visitor identifier; a separate cookie identifies an
              activity session.
            </p>
          </section>
          <section>
            <h2>What is recorded</h2>
            <p>
              When analytics is enabled, the server records page path without
              query strings, page title, visit timestamps, the order of pages
              in a session, browser family and major version, operating system,
              device category, and referring domain when available. It does not
              store raw IP addresses, full referrer URLs, precise location,
              form contents, keystrokes, or raw user-agent strings.
            </p>
          </section>
          <section>
            <h2>Session and retention</h2>
            <p>
              A new session begins after 30 minutes of inactivity. Session end
              time reflects the last activity recorded before the server
              observes that timeout. Visitor records and linked history are removed
              after {safeRetentionDays} days without activity. The operator can
              configure the retention period from 30 to 730 days.
            </p>
          </section>
          <section>
            <h2>Voluntary account linking</h2>
            <p>
              Signing in does not link browsing history. Account linking is a
              separate action requiring a verified sign-in and explicit
              confirmation. Only the account identifier, authentication
              provider, and link timestamp are stored; email and Google profile
              details are not copied into analytics.
            </p>
          </section>
          <section>
            <h2>Change your choice or remove history</h2>
            <p>
              Use the Privacy Preferences page to change your choice.
              “Withdraw and delete history” immediately disables tracking and
              requests deletion of this browser’s visitor record, its sessions,
              page views, and any account link. An administrator can also remove
              an individual visitor record from the protected analytics
              dashboard.
            </p>
          </section>
          <p>
            The analytics controls are part of this website; no third-party
            analytics provider receives visitor activity.
          </p>
        </div>
      </PageContainer>
    </main>
  );
}
