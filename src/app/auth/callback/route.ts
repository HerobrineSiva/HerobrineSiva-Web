import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/features/auth/server/supabase-server";
import { validateAdminReturnTo } from "@/features/auth/lib/return-to";
import { resolvePublicAppOrigin } from "@/features/auth/lib/public-origin";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const returnTo = requestUrl.searchParams.get("returnTo");
  const validated = validateAdminReturnTo(returnTo);
  const destination = validated.valid
    ? validated.destination
    : returnTo === "/visitor/link"
      ? "/visitor/link"
      : "/admin";
  const isVisitorLinkReturn = destination === "/visitor/link";
  const oauthError =
    requestUrl.searchParams.get("error") ??
    requestUrl.searchParams.get("error_code") ??
    requestUrl.searchParams.get("error_description");
  const hasOAuthError = [
    "error",
    "error_code",
    "error_description",
  ].some((name) => requestUrl.searchParams.has(name));

  let appOrigin: string;
  try {
    appOrigin = resolvePublicAppOrigin(
      requestUrl.searchParams.get("appOrigin"),
    );
  } catch {
    return NextResponse.json(
      { error: "The OAuth callback origin is not configured." },
      { status: 503 },
    );
  }

  if (isVisitorLinkReturn && (!code || hasOAuthError)) {
    const cancellationCodes = new Set([
      "access_denied",
      "user_cancelled",
      "user_cancel",
    ]);
    const notice =
      oauthError && cancellationCodes.has(oauthError.toLowerCase())
        ? "cancelled"
        : "oauth-error";
    return NextResponse.redirect(
      new URL(`/visitor/link?notice=${notice}`, appOrigin),
    );
  }

  if (code && !hasOAuthError) {
    try {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) {
          return NextResponse.redirect(new URL(destination, appOrigin));
        }
      }
    } catch {
      // Failed or expired OAuth state must return to the retryable visitor-link page.
    }
  }

  if (isVisitorLinkReturn) {
    return NextResponse.redirect(
      new URL("/visitor/link?notice=oauth-error", appOrigin),
    );
  }

  return NextResponse.redirect(
    new URL(
      `/auth/sign-in?returnTo=${encodeURIComponent(destination)}&notice=error`,
      appOrigin,
    ),
  );
}
