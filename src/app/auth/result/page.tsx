import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { validateAdminReturnTo } from "@/features/auth/lib/return-to";
import { signOutAction } from "@/features/auth/server/actions";
import { createSupabaseServerClient } from "@/features/auth/server/supabase-server";
import {
  getOAuthSessionResult,
  type OAuthResultStatus,
} from "@/features/auth/server/oauth-session-result";

type AuthResultPageProps = {
  searchParams: Promise<{
    status?: string | string[];
    reason?: string | string[];
    requestId?: string | string[];
    returnTo?: string | string[];
  }>;
};

const RESULT_COPY: Record<
  OAuthResultStatus,
  { heading: string; explanation: string }
> = {
  success: {
    heading: "AUTHENTICATION SUCCESSFUL",
    explanation:
      "Google sign-in is complete and your Supabase session is active. Continue to sign in to the archive; owner and administrator accounts may still need to complete MFA.",
  },
  "authentication-failed": {
    heading: "AUTHENTICATION FAILED",
    explanation:
      "Google sign-in or Supabase could not complete the authentication check. No access has been granted. Please try signing in again.",
  },
  unauthorized: {
    heading: "ACCESS NOT AUTHORIZED",
    explanation:
      "Your identity was authenticated, but this account does not have an active role permitted for this area. Contact an administrator if you believe this is incorrect.",
  },
  "session-missing": {
    heading: "SESSION NOT ESTABLISHED",
    explanation:
      "Google returned to the archive, but Supabase could not establish a valid session. Try signing in again.",
  },
};

const SAFE_REASONS: Record<string, string> = {
  "oauth-return-error":
    "The provider did not complete the sign-in request. The provider's raw error details are not shown here.",
  "exchange-failed":
    "Supabase could not exchange the sign-in response. The response may have expired; start a new sign-in attempt.",
  "session-unavailable":
    "No active Supabase session was available after the callback.",
  "verification-unavailable":
    "The session was established, but access verification is temporarily unavailable. Please try again later.",
};

function firstString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isAuthResultStatus(
  value: string | undefined,
): value is OAuthResultStatus {
  return (
    value === "success" ||
    value === "authentication-failed" ||
    value === "unauthorized" ||
    value === "session-missing"
  );
}

export const metadata: Metadata = {
  title: "Authentication Result — HEROBRINE — THE LEGACY ARCHIVE",
  robots: { index: false, follow: false },
};

export default async function AuthResultPage({
  searchParams,
}: AuthResultPageProps) {
  const query = await searchParams;
  const statusValue = firstString(query.status);
  let status: OAuthResultStatus = isAuthResultStatus(statusValue)
    ? statusValue
    : "authentication-failed";
  const returnTo = validateAdminReturnTo(firstString(query.returnTo));
  let reason = firstString(query.reason);
  if (status === "success") {
    try {
      const supabase = await createSupabaseServerClient();
      const result = supabase
        ? await getOAuthSessionResult(supabase)
        : { status: "session-missing" as const, reason: "session-unavailable" as const };
      status = result.status;
      reason = result.reason;
    } catch {
      status = "session-missing";
      reason = "session-unavailable";
    }
  }
  const copy = RESULT_COPY[status];
  const safeReason = reason ? SAFE_REASONS[reason] : undefined;
  const requestId = firstString(query.requestId);
  const safeRequestId =
    requestId && /^[A-Za-z0-9._:-]{1,128}$/.test(requestId)
      ? requestId
      : undefined;

  return (
    <main className="auth-page">
      <PageContainer>
        <section
          className="auth-denied archive-surface"
          aria-labelledby="auth-result-title"
        >
          <p className="page-eyebrow">AUTHENTICATION / RESULT</p>
          <h1 className="page-title" id="auth-result-title">
            {copy.heading}
          </h1>
          <p>{copy.explanation}</p>
          {safeReason && (
            <p className="auth-notice" role="status">
              {safeReason}
            </p>
          )}
          {safeRequestId && (
            <p>
              Request ID: <code>{safeRequestId}</code>
            </p>
          )}
          <div className="auth-result__actions">
            {status === "success" && (
              <Link
                className="auth-submit auth-submit--google"
                href={`/auth/sign-in?returnTo=${encodeURIComponent(returnTo.destination)}`}
              >
                Continue to Archive
              </Link>
            )}
            <form action={signOutAction}>
              <button className="auth-submit auth-submit--google" type="submit">
                Retry Sign In
              </button>
            </form>
            <Link className="auth-public-link" href="/">
              Return Home
            </Link>
          </div>
        </section>
      </PageContainer>
    </main>
  );
}
