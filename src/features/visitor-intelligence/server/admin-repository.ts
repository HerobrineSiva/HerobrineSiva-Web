import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";

const PAGE_SIZE = 25;

export type VisitorAnalyticsSummary = {
  totalVisitors: number;
  newVisitors: number;
  returningVisitors: number;
  activeSessions: number;
  totalPageViews: number;
  topPages: readonly { path: string; views: number }[];
  browsers: readonly { name: string; visitors: number }[];
  devices: readonly { name: string; visitors: number }[];
  referrers: readonly { source: string; visits: number }[];
  dailyActivity: readonly { day: string; views: number }[];
};

export type VisitorRegistryEntry = {
  id: string;
  identityStatus: "anonymous" | "google_verified" | "account_linked";
  firstSeenAt: string;
  lastSeenAt: string;
  totalSessions: number;
  totalPageViews: number;
  deviceCategory: string;
  browserName: string;
  browserVersion: string | null;
  operatingSystem: string;
};

export type VisitorAnalyticsData =
  | {
      status: "ready";
      summary: VisitorAnalyticsSummary;
      visitors: readonly VisitorRegistryEntry[];
      page: number;
      pageSize: number;
      totalCount: number;
      search: string;
      device: string;
      identity: string;
      browser: string;
    }
  | { status: "unavailable" | "error" };

export type VisitorPageView = {
  id: string;
  sequenceNumber: number;
  pagePath: string;
  pageTitle: string;
  previousPagePath: string | null;
  viewedAt: string;
};

export type VisitorSession = {
  id: string;
  startedAt: string;
  lastActivityAt: string;
  endedAt: string | null;
  isActive: boolean;
  browserName: string;
  browserVersion: string | null;
  operatingSystem: string;
  deviceCategory: string;
  referrerSource: string | null;
  pageViewCount: number;
  pageViews: readonly VisitorPageView[];
};

export type VisitorDetails = VisitorRegistryEntry & {
  sessions: readonly VisitorSession[];
  linkedAccount: {
    provider: "google" | "email";
    linkedAt: string;
  } | null;
};

export type VisitorDetailsResult =
  | { status: "ready"; visitor: VisitorDetails }
  | { status: "not_found" | "unavailable" | "error" };

type SummaryRow = Record<string, unknown>;

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function summaryRows(value: unknown, key: string): Record<string, unknown>[] {
  const rows = Reflect.get(value as object, key);
  return Array.isArray(rows)
    ? rows.filter(
        (row): row is Record<string, unknown> =>
          typeof row === "object" && row !== null,
      )
    : [];
}

function toSummary(value: unknown): VisitorAnalyticsSummary | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as SummaryRow;
  return {
    totalVisitors: numberValue(record.totalVisitors),
    newVisitors: numberValue(record.newVisitors),
    returningVisitors: numberValue(record.returningVisitors),
    activeSessions: numberValue(record.activeSessions),
    totalPageViews: numberValue(record.totalPageViews),
    topPages: summaryRows(record, "topPages")
      .filter(
        (row): row is { path: string; views: number } =>
          typeof row.path === "string" && typeof row.views === "number",
      )
      .map((row) => ({ path: row.path, views: row.views })),
    browsers: summaryRows(record, "browsers")
      .filter(
        (row): row is { name: string; visitors: number } =>
          typeof row.name === "string" && typeof row.visitors === "number",
      )
      .map((row) => ({ name: row.name, visitors: row.visitors })),
    devices: summaryRows(record, "devices")
      .filter(
        (row): row is { name: string; visitors: number } =>
          typeof row.name === "string" && typeof row.visitors === "number",
      )
      .map((row) => ({ name: row.name, visitors: row.visitors })),
    referrers: summaryRows(record, "referrers")
      .filter(
        (row): row is { source: string; visits: number } =>
          typeof row.source === "string" && typeof row.visits === "number",
      )
      .map((row) => ({ source: row.source, visits: row.visits })),
    dailyActivity: summaryRows(record, "dailyActivity")
      .filter(
        (row): row is { day: string; views: number } =>
          typeof row.day === "string" && typeof row.views === "number",
      )
      .map((row) => ({ day: row.day, views: row.views })),
  };
}

function parsePage(value: string | string[] | undefined) {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 100000) : 1;
}

function firstValue(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export async function getVisitorAnalyticsData(
  query: {
    page?: string | string[];
    search?: string | string[];
    device?: string | string[];
    identity?: string | string[];
    browser?: string | string[];
  } = {},
): Promise<VisitorAnalyticsData> {
  await requireAdmin("/admin/guestbook");
  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const page = parsePage(query.page);
  const search = firstValue(query.search).slice(0, 80);
  const device = firstValue(query.device);
  const identity = firstValue(query.identity);
  const browser = firstValue(query.browser).slice(0, 40);

  const summaryResult = await database.client.rpc(
    "get_visitor_analytics_summary",
  );
  if (summaryResult.error) return { status: "error" };
  const summary = toSummary(summaryResult.data);
  if (!summary) return { status: "error" };

  let listQuery = database.client
    .from("visitors")
    .select(
      "id,id_text,identity_status,first_seen_at,last_seen_at,total_sessions,total_page_views,device_category,browser_name,browser_version,operating_system",
      { count: "exact" },
    );

  if (device === "desktop" || device === "mobile" || device === "tablet") {
    listQuery = listQuery.eq("device_category", device);
  }
  if (
    identity === "anonymous" ||
    identity === "google_verified" ||
    identity === "account_linked"
  ) {
    listQuery = listQuery.eq("identity_status", identity);
  }
  if (browser) {
    listQuery = listQuery.ilike("browser_name", `%${browser.replace(/[%_]/g, "")}%`);
  }
  if (/^[0-9a-f-]{1,36}$/i.test(search)) {
    listQuery = listQuery.ilike("id_text", `${search}%`);
  } else if (search) {
    listQuery = listQuery.ilike(
      "browser_name",
      `%${search.replace(/[^a-z0-9 ._-]/gi, "")}%`,
    );
  }

  const start = (page - 1) * PAGE_SIZE;
  const visitorsResult = await listQuery
    .order("last_seen_at", { ascending: false })
    .order("id")
    .range(start, start + PAGE_SIZE - 1);
  if (visitorsResult.error || visitorsResult.count === null) {
    return { status: "error" };
  }

  const visitors = (
    (visitorsResult.data ?? []) as Record<string, unknown>[]
  ).flatMap((row): VisitorRegistryEntry[] => {
    if (
      typeof row.id !== "string" ||
      typeof row.identity_status !== "string" ||
      typeof row.first_seen_at !== "string" ||
      typeof row.last_seen_at !== "string" ||
      typeof row.device_category !== "string" ||
      typeof row.browser_name !== "string" ||
      typeof row.operating_system !== "string"
    ) {
      return [];
    }
    return [
      {
        id: row.id,
        identityStatus:
          row.identity_status === "google_verified" ||
          row.identity_status === "account_linked"
            ? row.identity_status
            : "anonymous",
        firstSeenAt: row.first_seen_at,
        lastSeenAt: row.last_seen_at,
        totalSessions: numberValue(row.total_sessions),
        totalPageViews: numberValue(row.total_page_views),
        deviceCategory: row.device_category,
        browserName: row.browser_name,
        browserVersion:
          typeof row.browser_version === "string" ? row.browser_version : null,
        operatingSystem: row.operating_system,
      },
    ];
  });

  return {
    status: "ready",
    summary,
    visitors,
    page,
    pageSize: PAGE_SIZE,
    totalCount: visitorsResult.count,
    search,
    device,
    identity,
    browser,
  };
}

export async function getVisitorDetails(
  visitorId: string,
): Promise<VisitorDetailsResult> {
  await requireAdmin("/admin/guestbook");
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      visitorId,
    )
  ) {
    return { status: "not_found" };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const [visitorResult, sessionsResult, pageViewsResult, linkResult] =
    await Promise.all([
      database.client
        .from("visitors")
        .select(
          "id,identity_status,first_seen_at,last_seen_at,total_sessions,total_page_views,device_category,browser_name,browser_version,operating_system",
        )
        .eq("id", visitorId)
        .maybeSingle(),
      database.client
        .from("visitor_sessions")
        .select(
          "id,started_at,last_activity_at,ended_at,browser_name,browser_version,operating_system,device_category,referrer_source,page_view_count",
        )
        .eq("visitor_id", visitorId)
        .order("started_at", { ascending: false }),
      database.client
        .from("visitor_page_views")
        .select(
          "id,session_id,sequence_number,page_path,page_title,previous_page_path,viewed_at",
        )
        .eq("visitor_id", visitorId)
        .order("viewed_at", { ascending: true }),
      database.client
        .from("visitor_identity_links")
        .select("provider,linked_at")
        .eq("visitor_id", visitorId)
        .maybeSingle(),
    ]);

  if (
    visitorResult.error ||
    sessionsResult.error ||
    pageViewsResult.error ||
    linkResult.error
  ) {
    return { status: "error" };
  }
  if (!visitorResult.data) return { status: "not_found" };

  const visitor = visitorResult.data as Record<string, unknown>;
  const sessionRows = (sessionsResult.data ?? []) as Record<string, unknown>[];
  const pageViewRows = (pageViewsResult.data ?? []) as Record<string, unknown>[];
  const activityReferenceTime = Date.now();
  const pageViewsBySession = new Map<string, VisitorPageView[]>();
  for (const row of pageViewRows) {
    if (
      typeof row.session_id !== "string" ||
      typeof row.id !== "string" ||
      typeof row.sequence_number !== "number" ||
      typeof row.page_path !== "string" ||
      typeof row.page_title !== "string" ||
      typeof row.viewed_at !== "string"
    ) {
      continue;
    }
    const list = pageViewsBySession.get(row.session_id) ?? [];
    list.push({
      id: row.id,
      sequenceNumber: row.sequence_number,
      pagePath: row.page_path,
      pageTitle: row.page_title,
      previousPagePath:
        typeof row.previous_page_path === "string"
          ? row.previous_page_path
          : null,
      viewedAt: row.viewed_at,
    });
    pageViewsBySession.set(row.session_id, list);
  }

  const sessions: VisitorSession[] = sessionRows.flatMap((row) => {
    if (
      typeof row.id !== "string" ||
      typeof row.started_at !== "string" ||
      typeof row.last_activity_at !== "string" ||
      typeof row.browser_name !== "string" ||
      typeof row.operating_system !== "string" ||
      typeof row.device_category !== "string"
    ) {
      return [];
    }
    const endedAt = typeof row.ended_at === "string" ? row.ended_at : null;
    const lastActivityAt = row.last_activity_at;
    return [
      {
        id: row.id,
        startedAt: row.started_at,
        lastActivityAt,
        endedAt,
        isActive:
          !endedAt &&
          activityReferenceTime - Date.parse(lastActivityAt) <
            30 * 60 * 1000,
        browserName: row.browser_name,
        browserVersion:
          typeof row.browser_version === "string" ? row.browser_version : null,
        operatingSystem: row.operating_system,
        deviceCategory: row.device_category,
        referrerSource:
          typeof row.referrer_source === "string"
            ? row.referrer_source
            : null,
        pageViewCount: numberValue(row.page_view_count),
        pageViews: pageViewsBySession.get(row.id) ?? [],
      },
    ];
  });

  const status =
    visitor.identity_status === "google_verified" ||
    visitor.identity_status === "account_linked"
      ? visitor.identity_status
      : "anonymous";
  return {
    status: "ready",
    visitor: {
      id: String(visitor.id),
      identityStatus: status,
      firstSeenAt: String(visitor.first_seen_at),
      lastSeenAt: String(visitor.last_seen_at),
      totalSessions: numberValue(visitor.total_sessions),
      totalPageViews: numberValue(visitor.total_page_views),
      deviceCategory: String(visitor.device_category),
      browserName: String(visitor.browser_name),
      browserVersion:
        typeof visitor.browser_version === "string"
          ? visitor.browser_version
          : null,
      operatingSystem: String(visitor.operating_system),
      sessions,
      linkedAccount:
        linkResult.data &&
        (linkResult.data.provider === "google" ||
          linkResult.data.provider === "email")
          ? {
              provider: linkResult.data.provider,
              linkedAt: linkResult.data.linked_at,
            }
          : null,
    },
  };
}
