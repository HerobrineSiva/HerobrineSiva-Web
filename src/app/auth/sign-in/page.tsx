import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccessDenied } from "@/features/auth/components/access-denied";
import { AuthEntry } from "@/features/auth/components/auth-entry";
import { validateSignInReturnTo } from "@/features/auth/lib/return-to";
import { getAuthState } from "@/features/auth/server/provider";

type SignInPageProps = {
  searchParams: Promise<{
    notice?: string | string[];
    returnTo?: string | string[];
  }>;
};

export const metadata: Metadata = {
  title: "Authorized Access — HEROBRINE — THE LEGACY ARCHIVE",
  robots: { index: false, follow: false },
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const query = await searchParams;
  const returnTo = validateSignInReturnTo(query.returnTo);
  const state = await getAuthState();

  if (state.status === "mfa_required") {
    redirect(`/auth/mfa?returnTo=${encodeURIComponent(returnTo.destination)}`);
  }

  if (state.status === "authenticated") {
    if (state.session.role === "owner" || state.session.role === "admin") {
      redirect(returnTo.destination);
    }

    return <AccessDenied />;
  }

  const notice =
    query.notice === "error" || query.notice === "signed-out"
      ? query.notice
      : undefined;

  return (
    <AuthEntry
      state={state}
      returnTo={returnTo.destination}
      invalidReturnTo={!returnTo.valid}
      notice={notice}
    />
  );
}