import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import {
  getTrustedSiteHostname,
  isSameOrigin,
} from "@/features/visitor-intelligence/server/request-security";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

function makeRequest(
  url: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers,
  });
}

afterEach(() => {
  if (originalSiteUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
  }
});

describe("Visitor Intelligence same-origin validation", () => {
  it("accepts a valid configured origin and ignores spoofed forwarded headers", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://archive.example.org";

    expect(
      isSameOrigin(
        makeRequest("https://internal.cluster/api/visitor/page-view", {
          origin: "https://archive.example.org",
          "sec-fetch-site": "same-origin",
          "x-forwarded-host": "evil.example.com",
          "x-forwarded-proto": "http",
        }),
      ),
    ).toBe(true);
    expect(
      getTrustedSiteHostname(
        makeRequest("https://internal.cluster/api/visitor/page-view", {
          "x-forwarded-host": "evil.example.com",
        }),
      ),
    ).toBe("archive.example.org");
  });

  it("rejects foreign origins, host mismatches, and protocol mismatches", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://archive.example.org";

    expect(
      isSameOrigin(
        makeRequest("https://archive.example.org/api/visitor/page-view", {
          origin: "https://evil.example.com",
        }),
      ),
    ).toBe(false);

    expect(
      isSameOrigin(
        makeRequest("https://archive.example.org/api/visitor/page-view", {
          origin: "https://sub.archive.example.org",
        }),
      ),
    ).toBe(false);

    expect(
      isSameOrigin(
        makeRequest("https://archive.example.org/api/visitor/page-view", {
          origin: "http://archive.example.org",
        }),
      ),
    ).toBe(false);
  });

  it("rejects missing, malformed, and cross-site origins", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://archive.example.org";

    expect(
      isSameOrigin(makeRequest("https://archive.example.org/api/visitor/page-view")),
    ).toBe(false);

    for (const origin of [
      "null",
      "not-a-url",
      "javascript:alert(1)",
      "https://user:pass@archive.example.org",
    ]) {
      expect(
        isSameOrigin(
          makeRequest("https://archive.example.org/api/visitor/page-view", {
            origin,
          }),
        ),
      ).toBe(false);
    }

    expect(
      isSameOrigin(
        makeRequest("https://archive.example.org/api/visitor/page-view", {
          origin: "https://archive.example.org",
          "sec-fetch-site": "cross-site",
        }),
      ),
    ).toBe(false);
  });

  it("rejects forwarded-header spoofing and fails closed on invalid config", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;

    expect(
      isSameOrigin(
        makeRequest("http://localhost:3003/api/visitor/page-view", {
          origin: "https://evil.example.com",
          "x-forwarded-host": "evil.example.com",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe(false);

    expect(
      isSameOrigin(
        makeRequest("http://localhost:3003/api/visitor/page-view", {
          origin: "http://localhost:3003",
          host: "evil.example.com",
        }),
      ),
    ).toBe(false);

    process.env.NEXT_PUBLIC_SITE_URL = "not-a-valid-url";
    expect(
      isSameOrigin(
        makeRequest("http://localhost:3003/api/visitor/page-view", {
          origin: "http://localhost:3003",
        }),
      ),
    ).toBe(false);
  });

  it("preserves local development origins when NEXT_PUBLIC_SITE_URL is unset", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;

    expect(
      isSameOrigin(
        makeRequest("http://localhost:3003/api/visitor/page-view", {
          origin: "http://localhost:3003",
          host: "localhost:3003",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true);
  });
});
