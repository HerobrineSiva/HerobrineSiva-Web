import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  getVerifiedCookie,
  setVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";
import { getVisitorCookieSecret } from "@/features/visitor-intelligence/server/service-client";
import { isSameOrigin } from "@/features/visitor-intelligence/server/request-security";
import { getAuthState } from "@/features/auth/server/provider";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const authState = await getAuthState();
  if (
    (authState.status === "authenticated" || authState.status === "mfa_required") &&
    (authState.session.role === "owner" || authState.session.role === "admin")
  ) {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ status: "forbidden" }, { status: 403 });
  }
  const consent = request.cookies.get(VISITOR_CONSENT_COOKIE)?.value;
  if (consent !== undefined && consent !== "accepted") {
    return new NextResponse(null, { status: 204 });
  }
  if (!getVisitorCookieSecret()) {
    return NextResponse.json(
      { status: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const existingVisitorId = getVerifiedCookie(
    request,
    VISITOR_ID_COOKIE,
    "visitor",
  );
  const visitorId = existingVisitorId ?? randomUUID();
  const response = NextResponse.json(
    { status: "ready" },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (
    !existingVisitorId &&
    !setVisitorCookie(response, VISITOR_ID_COOKIE, "visitor", visitorId, 31536000)
  ) {
    return NextResponse.json(
      { status: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  return response;
}
