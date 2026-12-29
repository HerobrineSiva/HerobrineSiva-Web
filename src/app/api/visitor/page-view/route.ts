import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthState } from "@/features/auth/server/provider";
import {
  clearVisitorCookies,
  getVerifiedCookie,
  setVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
  VISITOR_SESSION_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";
import {
  getVisitorCookieSecret,
  getVisitorRetentionDays,
  getVisitorServiceClient,
} from "@/features/visitor-intelligence/server/service-client";
import {
  getTrustedSiteHostname,
  isSameOrigin,
} from "@/features/visitor-intelligence/server/request-security";
import {
  getReferrerSource,
  parseVisitorUserAgent,
  resolveTrackablePage,
} from "@/features/visitor-intelligence/server/metadata";

export const runtime = "nodejs";

const SESSION_IDLE_MS = 30 * 60 * 1000;
const COOKIE_SESSION_SECONDS = 30 * 60;
const RETENTION_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
let retentionCheckedAt = 0;

function unavailable() {
  return NextResponse.json(
    { status: "unavailable" },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

function setDeclinedConsent(response: NextResponse) {
  response.cookies.set(VISITOR_CONSENT_COOKIE, "declined", {
    httpOnly: false,
    maxAge: 15552000,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  clearVisitorCookies(response);
}

function deletionResponse(status: number) {
  const response = NextResponse.json(
    { status: status === 200 ? "deleted" : "unavailable" },
    { status, headers: { "Cache-Control": "no-store" } },
  );
  setDeclinedConsent(response);
  return response;
}

export async function POST(request: NextRequest) {
  const authState = await getAuthState();
  if (
    (authState.status === "authenticated" || authState.status === "mfa_required") &&
    (authState.session.role === "owner" || authState.session.role === "admin")
  ) {
    return new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ status: "forbidden" }, { status: 403 });
  }
  const consent = request.cookies.get(VISITOR_CONSENT_COOKIE)?.value;
  if (consent !== undefined && consent !== "accepted") {
    return new NextResponse(null, { status: 204 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 4096) {
    return NextResponse.json({ status: "invalid" }, { status: 413 });
  }

  const service = getVisitorServiceClient();
  if (!service || !getVisitorCookieSecret()) return unavailable();

  let input: unknown;
  try {
    const body = await request.text();
    if (body.length > 4096) {
      return NextResponse.json({ status: "invalid" }, { status: 413 });
    }
    input = JSON.parse(body);
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  if (typeof input !== "object" || input === null) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const pageView = resolveTrackablePage(Reflect.get(input, "path"));
  const requestId = Reflect.get(input, "requestId");
  if (
    !pageView ||
    typeof requestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestId,
    )
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const userAgent = request.headers.get("user-agent")?.slice(0, 2048) ?? "";
  const metadata = parseVisitorUserAgent(userAgent);
  const referrer = getReferrerSource(
    request.headers.get("referer"),
    getTrustedSiteHostname(request),
  );

  const visitorId = getVerifiedCookie(request, VISITOR_ID_COOKIE, "visitor");
  if (!visitorId) {
    return NextResponse.json(
      { status: "identity_required" },
      { status: 428, headers: { "Cache-Control": "no-store" } },
    );
  }
  const now = Date.now();
  let sessionId = getVerifiedCookie(request, VISITOR_SESSION_COOKIE, "session");

  try {
    if (now - retentionCheckedAt >= RETENTION_CHECK_INTERVAL_MS) {
      retentionCheckedAt = now;
      const retention = await service.rpc("prune_visitor_analytics", {
        p_retention_days: getVisitorRetentionDays(),
      });
      if (retention.error) {
        retentionCheckedAt = 0;
        console.error(
          "Visitor retention check failed.",
          retention.error.message,
        );
        return unavailable();
      }
    }

    const visitorResult = await service.rpc("ensure_visitor_identity", {
      p_visitor_id: visitorId,
      p_browser_name: metadata.browserName,
      p_browser_version: metadata.browserVersion,
      p_operating_system: metadata.operatingSystem,
      p_device_category: metadata.deviceCategory,
      p_referrer_source: referrer,
    });
    if (visitorResult.error) throw visitorResult.error;
    if (visitorResult.data !== true) {
      return new NextResponse(null, {
        status: 204,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (sessionId) {
      const sessionResult = await service
        .from("visitor_sessions")
        .select("id,last_activity_at,started_at,ended_at")
        .eq("id", sessionId)
        .eq("visitor_id", visitorId)
        .maybeSingle();

      if (sessionResult.error) throw sessionResult.error;
      const lastActivity = sessionResult.data
        ? Date.parse(sessionResult.data.last_activity_at)
        : Number.NaN;
      if (
        !sessionResult.data ||
        sessionResult.data.ended_at !== null ||
        !Number.isFinite(lastActivity) ||
        now - lastActivity >= SESSION_IDLE_MS
      ) {
        if (
          sessionResult.data &&
          sessionResult.data.ended_at === null &&
          Number.isFinite(lastActivity)
        ) {
          const endOldSession = await service
            .from("visitor_sessions")
            .update({
              ended_at: new Date(
                Math.max(lastActivity, Date.parse(sessionResult.data.started_at)),
              ).toISOString(),
            })
            .eq("id", sessionId)
            .eq("visitor_id", visitorId);
          if (endOldSession.error) throw endOldSession.error;
        }
        sessionId = null;
      }
    }

    if (!sessionId) {
      const newSession = await service.rpc("record_visitor_session", {
        p_visitor_id: visitorId,
        p_session_id: randomUUID(),
        p_creation_request_id: requestId,
        p_browser_name: metadata.browserName,
        p_browser_version: metadata.browserVersion,
        p_operating_system: metadata.operatingSystem,
        p_device_category: metadata.deviceCategory,
        p_referrer_source: referrer,
      });
      if (newSession.error) throw newSession.error;
      if (typeof newSession.data !== "string") {
        return new NextResponse(null, {
          status: 204,
          headers: { "Cache-Control": "no-store" },
        });
      }
      sessionId = newSession.data;
    }

    const recorded = await service.rpc("record_visitor_page_view", {
      p_visitor_id: visitorId,
      p_session_id: sessionId,
      p_page_path: pageView.path,
      p_page_title: pageView.title,
      p_request_id: requestId,
    });
    if (recorded.error) throw recorded.error;
    if (
      typeof recorded.data !== "object" ||
      recorded.data === null ||
      Reflect.get(recorded.data, "revoked") === true
    ) {
      return new NextResponse(null, {
        status: 204,
        headers: { "Cache-Control": "no-store" },
      });
    }
    const activeSessionId = Reflect.get(recorded.data, "session_id");
    if (typeof activeSessionId !== "string") {
      throw new Error("Page-view RPC returned an invalid session identifier.");
    }

    const response = NextResponse.json(
      { status: "recorded" },
      { headers: { "Cache-Control": "no-store" } },
    );
    if (
      !setVisitorCookie(response, VISITOR_ID_COOKIE, "visitor", visitorId, 31536000) ||
      !setVisitorCookie(
        response,
        VISITOR_SESSION_COOKIE,
        "session",
        activeSessionId,
        COOKIE_SESSION_SECONDS,
      )
    ) {
      return unavailable();
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("Visitor page-view ingestion failed.", message);
    return unavailable();
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ status: "forbidden" }, { status: 403 });
  }

  const visitorId = getVerifiedCookie(request, VISITOR_ID_COOKIE, "visitor");
  if (!visitorId) return deletionResponse(200);

  const service = getVisitorServiceClient();
  if (!service || !getVisitorCookieSecret()) return deletionResponse(503);

  try {
    const deletion = await service.rpc("withdraw_visitor_analytics", {
      p_visitor_id: visitorId,
    });
    if (deletion.error) {
      console.error("Visitor data deletion failed.", deletion.error.message);
      return deletionResponse(503);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("Visitor data deletion failed.", message);
    return deletionResponse(503);
  }

  return deletionResponse(200);
}
