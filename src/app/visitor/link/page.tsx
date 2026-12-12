import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { VisitorLinkForm } from "@/features/visitor-intelligence/components/visitor-link-form";
import { getAuthState } from "@/features/auth/server/provider";
import { cookies } from "next/headers";
import {
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
  verifyVisitorCookie,
} from "@/features/visitor-intelligence/server/cookies";
import styles from "@/features/visitor-intelligence/components/visitor-link.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Link Visitor History — HEROBRINE — THE LEGACY ARCHIVE",
  robots: { index: false, follow: false },
};

type VisitorLinkPageProps = {
  searchParams: Promise<{ notice?: string | string[] }>;
};

export default async function VisitorLinkPage({
  searchParams,
}: VisitorLinkPageProps) {
  const [cookieStore, query, auth] = await Promise.all([
    cookies(),
    searchParams,
    getAuthState(),
  ]);
  const hasConsent =
    cookieStore.get(VISITOR_CONSENT_COOKIE)?.value === "accepted";
  const hasVisitorCookie = Boolean(
    verifyVisitorCookie(
      "visitor",
      cookieStore.get(VISITOR_ID_COOKIE)?.value,
    ),
  );
  const notice = Array.isArray(query.notice) ? query.notice[0] : query.notice;

  return (
    <main className={styles.page}>
      <PageContainer>
        <header className={styles.header}>
          <p className="page-eyebrow">OPTIONAL / ACCOUNT CONNECTION</p>
          <h1 className="page-title">Link visitor history</h1>
          <p>
            Anonymous browsing remains available. Linking is voluntary and
            requires both an authenticated account and your separate
            confirmation.
          </p>
        </header>

        {!hasConsent || !hasVisitorCookie ? (
          <section className={styles.panel} role="status">
            <h2>No consented visitor history is available</h2>
            <p>
              Accept optional analytics first, then browse with analytics
              enabled before choosing whether to connect this browser&apos;s
              history.
            </p>
            <Link href="/privacy">Review the privacy notice</Link>
          </section>
        ) : auth.status === "authenticated" ? (
          <section className={styles.panel}>
            <h2>Confirm the account connection</h2>
            <p>
              This operation links only this browser&apos;s pseudonymous
              history.
              Signing in alone does not link or reveal visitor history.
            </p>
            <VisitorLinkForm />
          </section>
        ) : auth.status === "mfa_required" ? (
          <section className={styles.panel}>
            <h2>Complete account verification first</h2>
            <p>
              This administrator account requires its existing verification
              step. Complete it in the archive, then return here to confirm the
              link.
            </p>
            <Link href="/admin">Continue to account verification</Link>
          </section>
        ) : (
          <section className={styles.panel}>
            <h2>Sign in only if you choose to link</h2>
            <p>
              Continue with Google to authenticate an account. No visitor
              history is linked automatically; you will review and confirm the
              link after sign-in. Account creation depends on the configured
              Supabase Google provider.
            </p>
            {notice === "unavailable" && (
              <p role="alert">
                Google authentication is unavailable. No history was linked.
              </p>
            )}
            {notice === "consent" && (
              <p role="alert">
                Analytics consent and a valid first-party visitor cookie are
                required before linking.
              </p>
            )}
            {notice === "cancelled" && (
              <p role="status">
                Google sign-in was cancelled. No history was linked. You can
                try again whenever you&apos;re ready.
              </p>
            )}
            {notice === "oauth-error" && (
              <p role="alert">
                Google sign-in could not be completed. No history was linked.
                Please try again.
              </p>
            )}
            <form method="post" action="/visitor/link/oauth">
              <button type="submit">Continue with Google</button>
            </form>
          </section>
        )}
      </PageContainer>
    </main>
  );
}
