import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import {
  PrivacyPreferencesControls,
  WithdrawAndDeleteHistory,
} from "@/features/visitor-intelligence/components/privacy-preferences-controls";
import styles from "./privacy-preferences-page.module.css";

export const metadata: Metadata = {
  title: "Privacy Preferences — HEROBRINE — THE LEGACY ARCHIVE",
  robots: {
    index: false,
    follow: false,
  },
  description:
    "Manage optional first-party visitor analytics, account linking, and history deletion preferences.",
};

export default function PrivacyPreferencesPage() {
  return (
    <main className={styles.page}>
      <PageContainer>
        <header className={styles.header}>
          <p className="page-eyebrow">PRIVACY PREFERENCE</p>
          <h1 className="page-title">Privacy Preferences</h1>
          <p>
            First-party analytics are enabled by default on public pages until
            you save a declined preference. They record page visits, approximate
            browser/device details, and referral domains. No raw IP addresses or
            URL query parameters are stored. Read the{" "}
            <Link href="/privacy">privacy notice</Link>.
          </p>
        </header>

        <div className={styles.content}>
          <section aria-labelledby="analytics-preference-title">
            <h2 id="analytics-preference-title">ANALYTICS PREFERENCE</h2>
            <PrivacyPreferencesControls />
          </section>

          <section aria-labelledby="account-linking-title">
            <h2 id="account-linking-title">ACCOUNT LINKING</h2>
            <p>
              Account linking is always optional and requires a separate
              sign-in and confirmation.
            </p>
            <Link className={styles.actionLink} href="/visitor/link">
              Review Account Linking
            </Link>
          </section>

          <section aria-labelledby="data-deletion-title">
            <h2 id="data-deletion-title">DATA DELETION</h2>
            <p>
              Remove this browser&apos;s saved visitor history and keep
              analytics disabled. You can retry deletion later if the service
              is temporarily unavailable.
            </p>
            <WithdrawAndDeleteHistory />
          </section>
        </div>
      </PageContainer>
    </main>
  );
}
