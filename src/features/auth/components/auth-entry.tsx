import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import type { AuthState } from "@/features/auth/types";

type AuthEntryProps = {
  state: Exclude<AuthState, { status: "authenticated" }>;
  returnTo: string;
  invalidReturnTo: boolean;
  notice?: "error" | "signed-out";
};

export function AuthEntry({
  state,
  returnTo,
  invalidReturnTo,
  notice,
}: AuthEntryProps) {
  return (
    <main className="auth-page">
      <PageContainer>
        <header className="auth-page__header">
          <p className="page-eyebrow">PRIVATE RECORD / ACCESS CONTROL</p>
          <h1 className="page-title">Enter the archive</h1>
          <p>
            Administrative access is separate from the public archive and is
            verified on the server.
          </p>
        </header>
        <section className="auth-panel archive-surface" aria-labelledby="auth-panel-title">
          <div className="auth-panel__artifact" aria-hidden="true">
            <span>AUTHORIZED ACCESS</span>
            <span className="auth-panel__seal">H</span>
            <span>OWNER ARCHIVE</span>
          </div>
          <div className="auth-panel__content">
            <p className="page-eyebrow">ACCESS RECORD</p>
            <h2 id="auth-panel-title">Authorized access</h2>
            {invalidReturnTo && (
              <p className="auth-notice" role="alert">
                That destination was invalid. The protected archive is the only
                permitted return path.
              </p>
            )}
            {notice === "signed-out" && (
              <p className="auth-notice" role="status">
                You have signed out of the archive.
              </p>
            )}
            {notice === "error" && (
              <p className="auth-notice" role="alert">
                The authentication service could not complete that request.
              </p>
            )}
            {state.status === "loading" && (
              <p className="auth-state-message" role="status">
                Checking access status...
              </p>
            )}
            {state.status === "unavailable" && (
              <p className="auth-state-message" role="status">
                No authentication provider is configured. Sign-in is unavailable;
                no credentials are being requested or stored.
              </p>
            )}
            {state.status === "unauthenticated" && (
              <>
                <p className="auth-state-message">
                  Sign in with the configured owner account to continue.
                </p>
                <SignInForm returnTo={returnTo} />
              </>
            )}
            {state.status === "error" && (
              <p className="auth-state-message" role="alert">
                Access could not be verified. Please return later or contact the
                archive administrator.
              </p>
            )}
            <Link className="auth-public-link" href="/">
              Return to the public archive
            </Link>
          </div>
        </section>
      </PageContainer>
    </main>
  );
}