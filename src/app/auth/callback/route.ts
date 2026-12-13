import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/features/auth/server/supabase-server";
import { validateSignInReturnTo } from "@/features/auth/lib/return-to";
import { resolvePublicAppOrigin } from "@/features/auth/lib/public-origin";
import {
  getOAuthSessionResult,
  type OAuthResultReason,
  type OAuthResultStatus,
} from "@/features/auth/server/oauth-session-result";

function getRequestId(request: Request): string | null {
  const requestId =
    request.headers.get("x-request-id") ??
    request.headers.get("x-correlation-id") ??
    request.headers.get("x-vercel-id");
  return requestId && /^[A-Za-z0-9._:-]{1,128}$/.test(requestId)
    ? requestId
    : null;
}

function redirectToAuthResult(
  appOrigin: string,
  status: OAuthResultStatus,
  returnTo: string,
  requestId: string | null,
  reason?: OAuthResultReason,
) {
  const resultUrl = new URL("/auth/result", appOrigin);
  resultUrl.searchParams.set("status", status);
  resultUrl.searchParams.set("returnTo", returnTo);
  if (requestId) {
    resultUrl.searchParams.set("requestId", requestId);
  }
  if (reason) {
    resultUrl.searchParams.set("reason", reason);
  }
  return NextResponse.redirect(resultUrl);
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const returnTo = requestUrl.searchParams.get("returnTo");
  const validated = validateSignInReturnTo(returnTo);
  const destination = validated.valid
    ? validated.destination
    : returnTo === "/visitor/link"
      ? "/visitor/link"
      : "/";
  const isVisitorLinkReturn = destination === "/visitor/link";
  const requestId = getRequestId(request);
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

  if (!code || hasOAuthError) {
    return redirectToAuthResult(
      appOrigin,
      "authentication-failed",
      destination,
      requestId,
      "oauth-return-error",
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return isVisitorLinkReturn
        ? NextResponse.redirect(
            new URL("/visitor/link?notice=oauth-error", appOrigin),
          )
        : redirectToAuthResult(
            appOrigin,
            "authentication-failed",
            destination,
            requestId,
            "exchange-failed",
          );
    }

    const { error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      return isVisitorLinkReturn
        ? NextResponse.redirect(
            new URL("/visitor/link?notice=oauth-error", appOrigin),
          )
        : redirectToAuthResult(
            appOrigin,
            "authentication-failed",
            destination,
            requestId,
            "exchange-failed",
          );
    }

    const result = await getOAuthSessionResult(supabase, {
      requireAdminAccess: !isVisitorLinkReturn,
    });
    if (isVisitorLinkReturn) {
      return result.status === "success"
        ? NextResponse.redirect(new URL(destination, appOrigin))
        : NextResponse.redirect(
            new URL("/visitor/link?notice=oauth-error", appOrigin),
          );
    }

    if (result.status === "success") {
      return NextResponse.redirect(new URL(destination, appOrigin));
    }

    return redirectToAuthResult(
      appOrigin,
      result.status,
      destination,
      requestId,
      result.reason,
    );
  } catch {
    if (isVisitorLinkReturn) {
      return NextResponse.redirect(
        new URL("/visitor/link?notice=oauth-error", appOrigin),
      );
    }

    return redirectToAuthResult(
      appOrigin,
      "authentication-failed",
      destination,
      requestId,
      "exchange-failed",
    );
  }
}
