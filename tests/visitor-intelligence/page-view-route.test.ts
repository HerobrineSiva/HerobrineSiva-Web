import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  client: null as unknown,
  retentionDays: vi.fn(() => 180),
  authState: { status: "unauthenticated" } as unknown,
}));

vi.mock("@/features/visitor-intelligence/server/service-client", () => ({
  getVisitorCookieSecret: () => "x".repeat(32),
  getVisitorRetentionDays: collaborators.retentionDays,
  getVisitorServiceClient: () => collaborators.client,
}));

vi.mock("@/features/auth/server/provider", () => ({
  getAuthState: () => collaborators.authState,
}));

import { NextRequest } from "next/server";
import { DELETE, POST } from "@/app/api/visitor/page-view/route";
import {
  signVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
  VISITOR_SESSION_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";

type Result = { data: Record<string, unknown> | null; error: null };
type Query = {
  select: (columns?: string) => Query;
  insert: (values: Record<string, unknown>) => Promise<Result>;
  update: (values: Record<string, unknown>) => Query;
  eq: (column: string, value: unknown) => Query;
  maybeSingle: () => Promise<Result>;
  then: <TResult1 = Result, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) => Promise<TResult1 | TResult2>;
};

function createMemoryClient() {
  const state: {
    visitor: Record<string, unknown> | null;
    visitorRegistrationCount: number;
    sessions: Map<string, Record<string, unknown>>;
    sessionsByRequest: Map<string, string>;
    pageViews: Array<Record<string, unknown>>;
    pageViewsByRequest: Map<string, Record<string, unknown>>;
    revokedVisitors: Set<string>;
    retentionRuns: number;
    failWithdrawal: boolean;
  } = {
    visitor: null,
    visitorRegistrationCount: 0,
    sessions: new Map(),
    sessionsByRequest: new Map(),
    pageViews: [],
    pageViewsByRequest: new Map(),
    revokedVisitors: new Set(),
    retentionRuns: 0,
    failWithdrawal: false,
  };

  function from(table: string): Query {
    let operation = "select";
    let values: Record<string, unknown> = {};
    const filters = new Map<string, unknown>();

    function execute(): Result {
      if (table === "visitors") {
        if (operation === "insert") {
          state.visitor = {
            ...values,
            total_sessions: 0,
            total_page_views: 0,
          };
          return { data: null, error: null };
        }
        if (operation === "update" && state.visitor) {
          Object.assign(state.visitor, values);
          return { data: null, error: null };
        }
        return { data: state.visitor, error: null };
      }

      const sessionId = filters.get("id");
      const session = typeof sessionId === "string"
        ? state.sessions.get(sessionId) ?? null
        : null;
      if (operation === "update" && session) {
        Object.assign(session, values);
        return { data: null, error: null };
      }
      return { data: session, error: null };
    }

    const query: Query = {
      select() {
        operation = "select";
        return query;
      },
      async insert(insertValues) {
        operation = "insert";
        values = insertValues;
        return execute();
      },
      update(updateValues) {
        operation = "update";
        values = updateValues;
        return query;
      },
      eq(column, value) {
        filters.set(column, value);
        return query;
      },
      async maybeSingle() {
        return execute();
      },
      then(onfulfilled, onrejected) {
        return Promise.resolve(execute()).then(onfulfilled, onrejected);
      },
    };
    return query;
  }

  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "prune_visitor_analytics") {
      state.retentionRuns += 1;
      return { data: 0, error: null };
    }
    if (name === "ensure_visitor_identity") {
      const visitorId = String(args.p_visitor_id);
      if (state.revokedVisitors.has(visitorId)) {
        return { data: false, error: null };
      }
      if (!state.visitor) {
        state.visitorRegistrationCount += 1;
        state.visitor = {
          id: visitorId,
          total_sessions: 0,
          total_page_views: 0,
          referrer_source: args.p_referrer_source,
        };
      }
      return { data: true, error: null };
    }
    if (name === "record_visitor_session") {
      const requestId = String(args.p_creation_request_id);
      const existingSessionId = state.sessionsByRequest.get(requestId);
      if (existingSessionId) return { data: existingSessionId, error: null };
      const sessionId = String(args.p_session_id);
      state.sessionsByRequest.set(requestId, sessionId);
      state.sessions.set(sessionId, {
        id: sessionId,
        visitor_id: args.p_visitor_id,
        started_at: new Date().toISOString(),
        last_activity_at: new Date().toISOString(),
        ended_at: null,
      });
      if (state.visitor) {
        state.visitor.total_sessions =
          Number(state.visitor.total_sessions) + 1;
      }
      return { data: sessionId, error: null };
    }
    if (name === "record_visitor_page_view") {
      const requestId = String(args.p_request_id);
      const sessionId = String(args.p_session_id);
      const session = state.sessions.get(sessionId);
      const existing = state.pageViewsByRequest.get(requestId);
      if (existing) {
        if (
          existing.p_visitor_id !== args.p_visitor_id ||
          existing.p_session_id !== args.p_session_id ||
          existing.p_page_path !== args.p_page_path ||
          existing.p_page_title !== args.p_page_title
        ) {
          return {
            data: null,
            error: {
              code: "42501",
              message: "Page-view request does not match its original event.",
            },
          };
        }
        return {
          data: {
            session_id: existing.p_session_id,
            sequence_number: state.pageViews.indexOf(existing) + 1,
            replayed: true,
          },
          error: null,
        };
      }
      if (
        !session ||
        session.visitor_id !== args.p_visitor_id ||
        session.ended_at !== null ||
        Date.now() - Date.parse(String(session.last_activity_at)) >=
          30 * 60 * 1000
      ) {
        return {
          data: null,
          error: {
            code: "42501",
            message: "Visitor session is invalid or expired.",
          },
        };
      }
      session.last_activity_at = new Date().toISOString();
      state.pageViews.push(args);
      state.pageViewsByRequest.set(requestId, args);
      if (state.visitor) {
        state.visitor.total_page_views =
          Number(state.visitor.total_page_views) + 1;
      }
      return {
        data: {
          session_id: sessionId,
          sequence_number: state.pageViews.length,
          replayed: false,
        },
        error: null,
      };
    }
    if (name === "withdraw_visitor_analytics") {
      if (state.failWithdrawal) {
        return {
          data: null,
          error: { code: "XX000", message: "simulated database failure" },
        };
      }
      const visitorId = String(args.p_visitor_id);
      state.revokedVisitors.add(visitorId);
      state.visitor = null;
      state.sessions.clear();
      state.sessionsByRequest.clear();
      state.pageViews = [];
      state.pageViewsByRequest.clear();
      return { data: null, error: null };
    }
    throw new Error(`Unexpected RPC ${name}`);
  });

  return { state, client: { from, rpc } };
}

let requestNumber = 0;
const defaultVisitorId = "a1111111-1111-4111-8111-111111111111";

function request(
  body: Record<string, unknown>,
  cookie = `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", defaultVisitorId)}`,
) {
  requestNumber += 1;
  const requestId =
    `a${requestNumber.toString(16).padStart(7, "0")}-1111-4111-8111-111111111111`;
  const bodyRequestId =
    typeof body.requestId === "string" ? body.requestId : requestId;
  return new NextRequest("http://localhost:3000/api/visitor/page-view", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
      "content-type": "application/json",
      cookie,
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36",
      referer: "https://search.example.org/private?token=hidden",
    },
    body: JSON.stringify({ ...body, requestId: bodyRequestId }),
  });
}

function deletionRequest(cookie: string) {
  return new NextRequest("http://localhost:3000/api/visitor/page-view", {
    method: "DELETE",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
      cookie,
    },
  });
}

beforeEach(() => {
  requestNumber = 0;
  const memory = createMemoryClient();
  collaborators.client = memory.client;
  collaborators.authState = { status: "unauthenticated" };
  collaborators.retentionDays.mockClear();
  activeState = memory.state;
});

let activeState: ReturnType<typeof createMemoryClient>["state"];

describe("Visitor page-view ingestion", () => {
  it.each(["owner", "admin"] as const)(
    "does not record page views for a privileged %s session",
    async (role) => {
      collaborators.authState = {
        status: "authenticated",
        session: { role },
      };

      const response = await POST(
        request({ path: "/", title: "Home" }),
      );

      expect(response.status).toBe(204);
      expect(activeState.visitor).toBeNull();
      expect(activeState.sessions.size).toBe(0);
      expect(activeState.pageViews).toHaveLength(0);
      expect(activeState.retentionRuns).toBe(0);
    },
  );

  it("creates a signed visitor identity, session, and ordered page view after consent", async () => {
    const response = await POST(
      request({ path: "/projects", title: "Alex@example.com — private" }),
    );
    expect(response.status).toBe(200);
    expect(activeState.visitor).not.toBeNull();
    expect(activeState.sessions.size).toBe(1);
    expect(activeState.pageViews).toHaveLength(1);
    expect(activeState.pageViews[0]?.p_page_path).toBe("/projects");
    expect(activeState.pageViews[0]?.p_page_title).toBe("Projects");
    expect(activeState.visitor?.referrer_source).toBe("search.example.org");
    expect(response.cookies.get(VISITOR_ID_COOKIE)?.value).toBeTruthy();
    expect(response.cookies.get(VISITOR_SESSION_COOKIE)?.value).toBeTruthy();
  });

  it.each([
    ["/skills", "Skills", "/skills"],
    ["/skills/typescript", "Skill details", "/skills/[skill]"],
    ["/certificates", "Certificates", "/certificates"],
    [
      "/certificates/aws-architect",
      "Certificate details",
      "/certificates/[certificate]",
    ],
  ])("records the public route %s using its safe route value", async (path, title, expectedPath) => {
    const response = await POST(request({ path, title }));

    expect(response.status).toBe(200);
    expect(activeState.pageViews[0]?.p_page_path).toBe(expectedPath);
    expect(activeState.pageViews[0]?.p_page_title).toBe(title);
  });

  it("recognizes a returning browser and reuses an active session", async () => {
    const first = await POST(request({ path: "/", title: "Home" }));
    const visitorCookie = first.cookies.get(VISITOR_ID_COOKIE)?.value;
    const sessionCookie = first.cookies.get(VISITOR_SESSION_COOKIE)?.value;
    expect(visitorCookie).toBeTruthy();
    expect(sessionCookie).toBeTruthy();

    const second = await POST(
      request(
        { path: "/projects", title: "Projects" },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${visitorCookie}; ${VISITOR_SESSION_COOKIE}=${sessionCookie}`,
      ),
    );

    expect(second.status).toBe(200);
    expect(activeState.sessions.size).toBe(1);
    expect(activeState.visitor?.total_sessions).toBe(1);
    expect(activeState.visitor?.total_page_views).toBe(2);
    expect(activeState.pageViews[1]?.p_session_id).toBe(
      activeState.pageViews[0]?.p_session_id,
    );
  });

  it("starts a new session after thirty minutes of inactivity", async () => {
    const first = await POST(request({ path: "/", title: "Home" }));
    const visitorCookie = first.cookies.get(VISITOR_ID_COOKIE)?.value;
    const sessionCookie = first.cookies.get(VISITOR_SESSION_COOKIE)?.value;
    const previousSession = activeState.sessions.get(
      String(sessionCookie?.split(".")[0]),
    );
    if (previousSession) {
      previousSession.last_activity_at = new Date(Date.now() - 31 * 60 * 1000)
        .toISOString();
    }

    const second = await POST(
      request(
        { path: "/projects", title: "Projects" },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${visitorCookie}; ${VISITOR_SESSION_COOKIE}=${sessionCookie}`,
      ),
    );

    expect(second.status).toBe(200);
    expect(activeState.sessions.size).toBe(2);
    expect(activeState.visitor?.total_sessions).toBe(2);
    expect(
      [...activeState.sessions.values()].some((session) => session.ended_at),
    ).toBe(true);
  });

  it("uses idempotent visitor and session operations for concurrent retries", async () => {
    const visitorId = "a1111111-1111-4111-8111-111111111111";
    const requestId = "b2222222-2222-4222-8222-222222222222";
    const cookie =
      `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`;

    const responses = await Promise.all([
      POST(
        request(
          { path: "/projects/legacy-archive", requestId },
          cookie,
        ),
      ),
      POST(
        request(
          { path: "/projects/legacy-archive", requestId },
          cookie,
        ),
      ),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(activeState.visitorRegistrationCount).toBe(1);
    expect(activeState.sessions.size).toBe(1);
    expect(activeState.visitor?.total_sessions).toBe(1);
    expect(activeState.pageViews).toHaveLength(1);
    expect(activeState.pageViews[0]?.p_page_path).toBe("/projects/[project]");
  });

  it("records for a new visitor without a saved preference and preserves a declined choice", async () => {
    const visitorId = "a1111111-1111-4111-8111-111111111111";
    const noConsent = await POST(
      request(
        { path: "/", title: "Home" },
        `${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
      ),
    );
    expect(noConsent.status).toBe(200);
    expect(activeState.pageViews).toHaveLength(1);

    const declined = await POST(
      request(
        { path: "/projects", title: "Projects" },
        `${VISITOR_CONSENT_COOKIE}=declined; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
      ),
    );
    expect(declined.status).toBe(204);
    expect(activeState.pageViews).toHaveLength(1);

    const crossOrigin = new NextRequest(
      "http://localhost:3000/api/visitor/page-view",
      {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "https://attacker.example",
          cookie: `${VISITOR_CONSENT_COOKIE}=accepted`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ path: "/", title: "Home" }),
      },
    );
    expect((await POST(crossOrigin)).status).toBe(403);
    expect(activeState.pageViews).toHaveLength(1);
  });

  it("rejects private paths and paths with query parameters", async () => {
    expect((await POST(request({ path: "/admin", title: "Admin" }))).status)
      .toBe(400);
    expect(
      (
        await POST(
          request({
            path: "/certificates/private-record/documents",
            title: "Private document",
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await POST(
          request({
            path: "/storage/v1/object/sign/archive-private/certificates/file.pdf",
            title: "Private storage",
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await POST(request({ path: "/visitor/link", title: "Link history" }))).status,
    ).toBe(400);
    expect(
      (
        await POST(
          request({ path: "/projects?email=private@example.com", title: "Projects" }),
        )
      ).status,
    ).toBe(400);
    expect(activeState.visitor).toBeNull();
  });

  it("requires a server-signed visitor identity before page-view registration", async () => {
    const response = await POST(
      request({ path: "/", title: "Home" }, `${VISITOR_CONSENT_COOKIE}=accepted`),
    );
    expect(response.status).toBe(428);
    expect(activeState.visitor).toBeNull();
  });

  it("fails closed when the service-role ingestion client is unavailable", async () => {
    collaborators.client = null;
    const visitorId = "a1111111-1111-4111-8111-111111111111";

    const response = await POST(
      request(
        { path: "/", title: "Home" },
        `${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
      ),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
    expect(activeState.visitor).toBeNull();
  });

  it("deletes visitor history and synchronizes declined and cleared cookies", async () => {
    const visitorId = "a1111111-1111-4111-8111-111111111111";
    const first = await POST(
      request(
        { path: "/", title: "browser supplied title" },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
      ),
    );
    expect(first.status).toBe(200);

    const response = await DELETE(
      deletionRequest(
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${first.cookies.get(VISITOR_ID_COOKIE)?.value}; ${VISITOR_SESSION_COOKIE}=${first.cookies.get(VISITOR_SESSION_COOKIE)?.value}`,
      ),
    );

    expect(response.status).toBe(200);
    expect(activeState.visitor).toBeNull();
    expect(activeState.revokedVisitors.has(visitorId)).toBe(true);
    expect(response.cookies.get(VISITOR_CONSENT_COOKIE)?.value).toBe("declined");
    expect(response.cookies.get(VISITOR_CONSENT_COOKIE)?.httpOnly).toBe(false);
    expect(response.cookies.get(VISITOR_CONSENT_COOKIE)?.sameSite).toBe("lax");
    expect(response.cookies.get(VISITOR_ID_COOKIE)?.value).toBe("");
    expect(response.cookies.get(VISITOR_ID_COOKIE)?.maxAge).toBe(0);
    expect(response.cookies.get(VISITOR_SESSION_COOKIE)?.value).toBe("");

    const latePageView = await POST(
      request(
        { path: "/", title: "stale request" },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
      ),
    );
    expect(latePageView.status).toBe(204);
    expect(activeState.visitor).toBeNull();
    expect(latePageView.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();
  });

  it("still declines consent and clears cookies when deletion cannot reach storage", async () => {
    activeState.failWithdrawal = true;
    const visitorId = "a1111111-1111-4111-8111-111111111111";
    const response = await DELETE(
      deletionRequest(
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
      ),
    );

    expect(response.status).toBe(503);
    expect(response.cookies.get(VISITOR_CONSENT_COOKIE)?.value).toBe("declined");
    expect(response.cookies.get(VISITOR_ID_COOKIE)?.value).toBe("");
    expect(response.cookies.get(VISITOR_SESSION_COOKIE)?.value).toBe("");
  });

  it("rejects reused requestId across mismatched visitor, session, or page path while preserving lost-response retries and concurrency", async () => {
    const visitorId = "a1111111-1111-4111-8111-111111111111";
    const otherVisitorId = "b2222222-2222-4222-8222-222222222222";
    const sharedRequestId = "c3333333-3333-4333-8333-333333333333";

    const [first, duplicate] = await Promise.all([
      POST(
        request(
          { path: "/projects", requestId: sharedRequestId },
          `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
        ),
      ),
      POST(
        request(
          { path: "/projects", requestId: sharedRequestId },
          `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
        ),
      ),
    ]);
    expect(first.status).toBe(200);
    expect(duplicate.status).toBe(200);
    expect(activeState.pageViews).toHaveLength(1);

    const sessionCookie = first.cookies.get(VISITOR_SESSION_COOKIE)?.value;
    expect(sessionCookie).toBeTruthy();

    // Same requestId with different page path is rejected safely
    const diffPath = await POST(
      request(
        { path: "/profile", requestId: sharedRequestId },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}; ${VISITOR_SESSION_COOKIE}=${sessionCookie}`,
      ),
    );
    expect(diffPath.status).toBe(503);
    expect(await diffPath.json()).toEqual({ status: "unavailable" });

    // Same requestId with different visitor is rejected safely
    const diffVisitor = await POST(
      request(
        { path: "/projects", requestId: sharedRequestId },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", otherVisitorId)}`,
      ),
    );
    expect(diffVisitor.status).toBe(503);

    // Same requestId with a different session is rejected safely
    const secondPageView = await POST(
      request(
        { path: "/profile", requestId: "d4444444-4444-4444-8444-444444444444" },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}`,
      ),
    );
    expect(secondPageView.status).toBe(200);
    const otherSessionId = "e5555555-5555-4555-8555-555555555555";
    activeState.sessions.set(otherSessionId, {
      id: otherSessionId,
      visitor_id: visitorId,
      started_at: new Date().toISOString(),
      last_activity_at: new Date().toISOString(),
      ended_at: null,
    });
    const diffSession = await POST(
      request(
        { path: "/projects", requestId: sharedRequestId },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}; ${VISITOR_SESSION_COOKIE}=${signVisitorCookie("session", otherSessionId)}`,
      ),
    );
    expect(diffSession.status).toBe(503);
    expect(activeState.pageViews).toHaveLength(2);

    // Ended/expired session is not reused; route rotates to a fresh session
    const endedSessionId = "f6666666-6666-4666-8666-666666666666";
    activeState.sessions.set(endedSessionId, {
      id: endedSessionId,
      visitor_id: visitorId,
      started_at: new Date(Date.now() - 3600_000).toISOString(),
      last_activity_at: new Date(Date.now() - 3600_000).toISOString(),
      ended_at: new Date(Date.now() - 1800_000).toISOString(),
    });
    const afterExpired = await POST(
      request(
        { path: "/privacy", requestId: "f7777777-7777-4777-8777-777777777777" },
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signVisitorCookie("visitor", visitorId)}; ${VISITOR_SESSION_COOKIE}=${signVisitorCookie("session", endedSessionId)}`,
      ),
    );
    expect(afterExpired.status).toBe(200);
    expect(afterExpired.cookies.get(VISITOR_SESSION_COOKIE)?.value).not.toBe(
      signVisitorCookie("session", endedSessionId),
    );
  });
});
