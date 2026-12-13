import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccessDenied } from "@/features/auth/components/access-denied";
import { MfaChallenge } from "@/features/auth/components/mfa-challenge";
import { validateSignInReturnTo } from "@/features/auth/lib/return-to";
import { getAuthProvider, getAuthState } from "@/features/auth/server/provider";

type MfaPageProps = {
  searchParams: Promise<{
    returnTo?: string | string[];
    notice?: string | string[];
  }>;
};

export const metadata: Metadata = {
  title: "Second Factor Required — HEROBRINE — THE LEGACY ARCHIVE",
  robots: { index: false, follow: false },
};

export default async function MfaPage({ searchParams }: MfaPageProps) {
  const query = await searchParams;
  const returnTo = validateSignInReturnTo(query.returnTo);
  const state = await getAuthState();
  const provider = getAuthProvider();

  if (state.status === "unauthenticated") {
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(returnTo.destination)}`);
  }

  if (state.status === "unavailable") {
    return (
      <main className="auth-page">
        <section className="auth-denied archive-surface" aria-labelledby="mfa-unavailable-title">
          <p className="page-eyebrow">AUTHENTICATION / MFA</p>
          <h1 className="page-title" id="mfa-unavailable-title">
            AUTHENTICATION UNAVAILABLE
          </h1>
          <p>
            Google sign-in and Google Authenticator support are not configured for this
            environment yet. Configure Supabase Auth and MFA before owner access can continue.
          </p>
        </section>
      </main>
    );
  }

  if (state.status === "error") {
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(returnTo.destination)}&notice=error`);
  }

  if (state.status === "authenticated") {
    if (state.session.role === "owner" || state.session.role === "admin") {
      redirect(returnTo.destination);
    }

    return <AccessDenied />;
  }

  if (state.status === "mfa_required") {
    const notice = query.notice === "invalid_code" ? "invalid_code" : undefined;
    let enrollment: { qrCode?: string; secret?: string } | null = null;

    if (provider?.beginMfaEnrollment) {
      try {
        enrollment = await provider.beginMfaEnrollment(state.session);
      } catch {
        // Fall back to challenge code entry
      }
    }

    return (
      <main className="auth-page">
        <header className="auth-page__header">
          <p className="page-eyebrow">PRIVATE RECORD / MFA</p>
          <h1 className="page-title">SECOND FACTOR REQUIRED</h1>
          <p>
            {enrollment?.qrCode
              ? "Set up Google Authenticator by scanning the QR code or entering the secret key, then enter your 6-digit verification code below."
              : "The owner account is signed in, but the archive requires a valid Google Authenticator challenge before access is granted."}
          </p>
        </header>

        {provider ? (
          <MfaChallenge returnTo={returnTo.destination} notice={notice} enrollment={enrollment} />
        ) : (
          <section className="auth-denied archive-surface" aria-labelledby="mfa-config-title">
            <p className="page-eyebrow">AUTHENTICATION / MFA</p>
            <h2 id="mfa-config-title">AUTHENTICATION UNAVAILABLE</h2>
            <p>
              MFA enrollment is only available once Supabase Auth and Google OAuth are configured.
            </p>
          </section>
        )}
      </main>
    );
  }

  return <AccessDenied />;
}
