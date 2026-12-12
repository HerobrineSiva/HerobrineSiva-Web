import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthProvider, getAuthState } from "@/features/auth/server/provider";
import {
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
  verifyVisitorCookie,
} from "@/features/visitor-intelligence/server/cookies";
import { isSameOrigin } from "@/features/visitor-intelligence/server/request-security";

export const runtime = "nodejs";

function redirectToVisitorLink(request: NextRequest, notice?: string) {
  const origin = request.headers.get("origin");
  const destination = new URL("/visitor/link", origin ?? request.nextUrl.origin);
  if (notice) destination.searchParams.set("notice", notice);
  return NextResponse.redirect(destination, 303);
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { status: "forbidden" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const cookieStore = await cookies();
  const visitorId = verifyVisitorCookie(
    "visitor",
    cookieStore.get(VISITOR_ID_COOKIE)?.value,
  );
  if (
    cookieStore.get(VISITOR_CONSENT_COOKIE)?.value !== "accepted" ||
    !visitorId
  ) {
    return redirectToVisitorLink(request, "consent");
  }

  let authState: Awaited<ReturnType<typeof getAuthState>>;
  try {
    authState = await getAuthState();
  } catch {
    return redirectToVisitorLink(request, "unavailable");
  }

  if (
    authState.status === "authenticated" ||
    authState.status === "mfa_required"
  ) {
    return redirectToVisitorLink(request);
  }
  if (authState.status !== "unauthenticated") {
    return redirectToVisitorLink(request, "unavailable");
  }

  try {
    const provider = getAuthProvider();
    if (!provider?.signInWithGoogle) {
      return redirectToVisitorLink(request, "unavailable");
    }

    const destination = await provider.signInWithGoogle(
      "/visitor/link",
      request.headers.get("origin") ?? undefined,
    );
    if (!destination) {
      return redirectToVisitorLink(request, "unavailable");
    }
    return NextResponse.redirect(destination, 303);
  } catch {
    return redirectToVisitorLink(request, "unavailable");
  }
}
