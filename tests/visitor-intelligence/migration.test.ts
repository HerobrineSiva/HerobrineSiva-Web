import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  new URL(
    "../../supabase/migrations/20261206103700_visitor_intelligence.sql",
    import.meta.url,
  ),
  "utf8",
)
  .replace(/\s+/g, " ")
  .toLowerCase();

const reliabilitySql = readFileSync(
  new URL(
    "../../supabase/migrations/20261206111000_visitor_intelligence_privacy_reliability.sql",
    import.meta.url,
  ),
  "utf8",
)
  .replace(/\s+/g, " ")
  .toLowerCase();

const publicRoutesSql = readFileSync(
  new URL(
    "../../supabase/migrations/20261213123400_visitor_public_routes.sql",
    import.meta.url,
  ),
  "utf8",
)
  .replace(/\s+/g, " ")
  .toLowerCase();

const recordPageViewSql =
  publicRoutesSql.split(
    "create or replace function public.record_visitor_page_view",
  )[1] ?? "";

describe("Visitor analytics migration security", () => {
  it("keeps all visitor tables private behind admin RLS", () => {
    for (const table of [
      "visitors",
      "visitor_sessions",
      "visitor_page_views",
      "visitor_identity_links",
    ]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
      expect(sql).toContain(
        `revoke all on table public.${table} from public, anon, authenticated`,
      );
      expect(sql).toContain(`on public.${table} for all to authenticated`);
    }
    expect(sql).toContain(
      "using (private.is_admin()) with check (private.is_admin())",
    );
    expect(sql).not.toContain("grant select on table public.visitors to anon");
  });

  it("restricts ingestion and account-link RPCs to the trusted server role", () => {
    for (const functionName of [
      "record_visitor_session",
      "record_visitor_page_view",
      "link_visitor_account",
      "prune_visitor_analytics",
    ]) {
      expect(sql).toContain(`function public.${functionName}`);
    }
    expect(sql).toContain("coalesce(auth.role(), '') <> 'service_role'");
    expect(sql).toContain(
      "grant execute on function public.record_visitor_page_view(uuid, uuid, text, text) to service_role",
    );
    expect(sql).toContain(
      "grant execute on function public.link_visitor_account(uuid, uuid, text) to service_role",
    );
    expect(sql).not.toContain("disable row level security");
  });

  it("constrains page paths, orders views per session, and cascades history deletion", () => {
    expect(sql).toContain("position('?' in page_path) = 0");
    expect(sql).toContain("unique (session_id, sequence_number)");
    expect(sql).toContain(
      "references public.visitor_sessions(id, visitor_id) on delete cascade",
    );
    expect(sql).toContain(
      "references public.visitors(id) on delete cascade",
    );
    expect(sql).toContain("references auth.users(id) on delete cascade");
  });

  it("scrubs previously stored routes and titles to the safe public allowlist", () => {
    expect(reliabilitySql).toContain("private.safe_visitor_route(page_path)");
    expect(reliabilitySql).toContain(
      "private.safe_visitor_title(mapped.safe_path)",
    );
    expect(reliabilitySql).toContain("delete from public.visitor_page_views");
    expect(reliabilitySql).toContain("when '/projects/[project]' then 'project details'");
  });

  it("extends both database allowlists for public skills and certificate pages", () => {
    for (const route of [
      "'/skills'",
      "'/skills/[skill]'",
      "'/certificates'",
      "'/certificates/[certificate]'",
    ]) {
      expect(publicRoutesSql).toContain(route);
    }
    expect(publicRoutesSql).toContain(
      "when '/certificates/[certificate]' then 'certificate details'",
    );
    expect(publicRoutesSql).toMatch(
  /grant execute on function public\.record_visitor_page_view\(\s*uuid,\s*uuid,\s*text,\s*text,\s*uuid\s*\) to service_role/i,
);
    expect(publicRoutesSql).toContain(
      "coalesce(auth.role(), '') <> 'service_role'",
    );
    expect(publicRoutesSql).toContain(
      "^/certificates/[a-z0-9][a-z0-9_-]{0,99}$",
    );
    expect(publicRoutesSql).toContain("^/skills/[a-z0-9][a-z0-9_-]{0,99}$");

    for (const route of [
      "'/achievements'",
      "'/achievements/[achievement]'",
      "'/certificates'",
      "'/certificates/[certificate]'",
      "'/skills'",
      "'/skills/[skill]'",
    ]) {
      expect(recordPageViewSql).toContain(route);
    }

    for (const excludedRoute of [
      "'/admin",
      "'/auth",
      "'/visitor/link'",
      "'/storage/",
    ]) {
      expect(recordPageViewSql).not.toContain(excludedRoute);
    }
  });

  it("makes visitor and page-view creation idempotent and blocks withdrawn identities", () => {
    expect(reliabilitySql).toContain("on conflict (id) do update");
    expect(reliabilitySql).toContain(
      "on conflict (creation_request_id) do nothing",
    );
    expect(reliabilitySql).toContain(
      "create unique index visitor_page_views_request_id_idx",
    );
    expect(reliabilitySql).toContain(
      "create unique index visitor_sessions_creation_request_idx",
    );
    expect(reliabilitySql).toContain(
      "private.visitor_analytics_revocations",
    );
    expect(reliabilitySql).toContain(
      "grant execute on function public.withdraw_visitor_analytics(uuid) to authenticated, service_role",
    );
    expect(reliabilitySql).toContain("private.is_admin()");
    expect(reliabilitySql).toContain(
      "pg_catalog.pg_advisory_xact_lock",
    );
  });

  it("hardens page-view idempotency to match visitor, session, path, and title", () => {
    const hardeningSql = readFileSync(
      new URL(
        "../../supabase/migrations/20261206122000_visitor_intelligence_security_hardening.sql",
        import.meta.url,
      ),
      "utf8",
    )
      .replace(/\s+/g, " ")
      .toLowerCase();

    expect(hardeningSql).toContain("v_existing_visitor_id <> p_visitor_id");
    expect(hardeningSql).toContain("v_existing_session_id <> p_session_id");
    expect(hardeningSql).toContain("v_existing_page_path <> p_page_path");
    expect(hardeningSql).toContain("v_existing_page_title <> p_page_title");
    expect(hardeningSql).toContain("interval '30 minutes'");
    expect(hardeningSql).toContain("pg_catalog.pg_advisory_xact_lock");
  });
});
