import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getReferrerSource,
  parseVisitorUserAgent,
  resolveTrackablePage,
} from "@/features/visitor-intelligence/server/metadata";

const trackingRoutesSql = readFileSync(
  path.resolve(
    process.cwd(),
    "supabase/migrations/20261213123400_visitor_public_routes.sql",
  ),
  "utf8",
);

describe("Visitor analytics metadata", () => {
  it("reduces browser data to family, major version, operating system, and device", () => {
    const metadata = parseVisitorUserAgent(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.6367.82 Mobile Safari/537.36",
    );

    expect(metadata).toEqual({
      browserName: "Chrome",
      browserVersion: "124",
      operatingSystem: "Android",
      deviceCategory: "mobile",
    });
    expect(JSON.stringify(metadata)).not.toContain("Pixel");
  });

  it("allows every supported static and dynamic route and normalizes trailing slashes", () => {
    const staticCases = [
      ["/", "/", "Home"],
      ["/achievements", "/achievements", "Achievements"],
      ["/achievements/", "/achievements", "Achievements"],
      ["/certificates", "/certificates", "Certificates"],
      ["/certificates/", "/certificates", "Certificates"],
      ["/hall-of-fame", "/hall-of-fame", "Hall of Fame"],
      ["/knowledge", "/knowledge", "Knowledge"],
      ["/privacy", "/privacy", "Privacy"],
      ["/profile", "/profile", "Profile"],
      ["/projects", "/projects", "Projects"],
      ["/projects/", "/projects", "Projects"],
      ["/skills", "/skills", "Skills"],
      ["/skills/", "/skills", "Skills"],
    ] as const;

    for (const [input, expectedPath, expectedTitle] of staticCases) {
      expect(resolveTrackablePage(input), input).toEqual({
        path: expectedPath,
        title: expectedTitle,
      });
    }

    const dynamicCases = [
      ["/achievements/first-award", "/achievements/[achievement]", "Achievement details"],
      ["/achievements/[achievement]", "/achievements/[achievement]", "Achievement details"],
      ["/certificates/aws-architect", "/certificates/[certificate]", "Certificate details"],
      ["/certificates/[certificate]", "/certificates/[certificate]", "Certificate details"],
      ["/knowledge/a-note/", "/knowledge/[article]", "Knowledge article"],
      ["/knowledge/[article]", "/knowledge/[article]", "Knowledge article"],
      ["/projects/legacy-archive", "/projects/[project]", "Project details"],
      ["/projects/[project]", "/projects/[project]", "Project details"],
      ["/skills/typescript", "/skills/[skill]", "Skill details"],
      ["/skills/[skill]", "/skills/[skill]", "Skill details"],
    ] as const;

    for (const [input, expectedPath, expectedTitle] of dynamicCases) {
      expect(resolveTrackablePage(input), input).toEqual({
        path: expectedPath,
        title: expectedTitle,
      });
    }
  });

  it("rejects unsafe, private, query-bearing, invalid-slug, and unlisted routes", () => {
    for (const pathInput of [
      "/projects/-invalid-leading-hyphen",
      "/projects/alice@example.com",
      "/projects/alice%40example.com",
      "/projects/a/private/segment",
      "/certificates/public-record/documents",
      "/certificates/public-record/storage/document.pdf",
      "/storage/v1/object/sign/archive-private/certificates/document.pdf",
      "/admin/guestbook",
      "/auth/callback",
      "/api/visitor/page-view",
      "/visitor/link",
      "/not-a-public-route",
      "/projects?email=private@example.com",
      "/projects#private-fragment",
      "//external.example/path",
      "/projects\\escaped",
      "/projects/test\n",
    ]) {
      expect(resolveTrackablePage(pathInput), pathInput).toBeNull();
    }
  });

  it("keeps TypeScript and SQL route allowlists consistent", () => {
    for (const route of [
      "'/'",
      "'/achievements'",
      "'/certificates'",
      "'/hall-of-fame'",
      "'/knowledge'",
      "'/privacy'",
      "'/profile'",
      "'/projects'",
      "'/skills'",
      "'/achievements/[achievement]'",
      "'/certificates/[certificate]'",
      "'/knowledge/[article]'",
      "'/projects/[project]'",
      "'/skills/[skill]'",
    ]) {
      expect(trackingRoutesSql).toContain(route);
    }
    expect(trackingRoutesSql).toContain("pg_catalog.strpos(p_path, '?') > 0");
    expect(trackingRoutesSql).toContain("pg_catalog.strpos(p_path, '#') > 0");
    expect(trackingRoutesSql).toContain("pg_catalog.strpos(p_path, '\\') > 0");
    expect(trackingRoutesSql).toContain("p_path ~ '[\\x00-\\x1f\\x7f]'");
  });

  it("uses sanitized predefined titles rather than caller-supplied values", () => {
    const resolved = resolveTrackablePage("/profile");
    expect(resolved?.title).toBe("Profile");
    expect(resolved?.title).not.toContain("private@example.com");
    expect(resolved?.title.length).toBeLessThanOrEqual(80);
  });

  it("normalizes referrer and site hostnames across casing, ports, and sensitive queries", () => {
    expect(
      getReferrerSource(
        "https://SEARCH.EXAMPLE.ORG:443/private/path?token=secret&email=a@b.com",
        "Archive.Example.org:3000",
      ),
    ).toBe("search.example.org");
    expect(
      getReferrerSource(
        "https://ARCHIVE.EXAMPLE.ORG:8443/projects?private=yes",
        "archive.example.org:3000",
      ),
    ).toBeNull();
    expect(getReferrerSource(null, "archive.example.org")).toBeNull();
    expect(getReferrerSource("", "archive.example.org")).toBeNull();
    expect(getReferrerSource("not-a-url", "archive.example.org")).toBeNull();
    expect(
      getReferrerSource("javascript:alert(1)", "archive.example.org"),
    ).toBeNull();
  });
});
