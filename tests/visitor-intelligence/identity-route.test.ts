import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/visitor-intelligence/server/service-client", () => ({
  getVisitorCookieSecret: () => "i".repeat(32),
}));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/visitor/identity/route";
import {
  signVisitorCookie,
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
} from "@/features/visitor-intelligence/server/cookies";

function request(cookie: string, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/visitor/identity", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin,
      "sec-fetch-site": "same-origin",
      cookie,
    },
  });
}

describe("Visitor identity bootstrap", () => {
  it("issues a signed, HttpOnly visitor cookie only after consent", async () => {
    const response = await POST(
      request(`${VISITOR_CONSENT_COOKIE}=accepted`),
    );
    const visitorCookie = response.cookies.get(VISITOR_ID_COOKIE);

    expect(response.status).toBe(200);
    expect(visitorCookie?.value).toBeTruthy();
    expect(visitorCookie?.httpOnly).toBe(true);
    expect(visitorCookie?.sameSite).toBe("lax");
    expect(
      signVisitorCookie(
        "visitor",
        visitorCookie?.value?.split(".")[0] ?? "",
      ),
    ).toBe(visitorCookie?.value);
  });

  it("reuses a verified cookie and refuses requests without consent or same-origin", async () => {
    const visitorId = "a1111111-1111-4111-8111-111111111111";
    const signedCookie = signVisitorCookie("visitor", visitorId);
    const existing = await POST(
      request(
        `${VISITOR_CONSENT_COOKIE}=accepted; ${VISITOR_ID_COOKIE}=${signedCookie}`,
      ),
    );
    expect(existing.status).toBe(200);
    expect(existing.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();

    const noConsent = await POST(request(""));
    expect(noConsent.status).toBe(204);
    expect(noConsent.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();

    const crossOrigin = await POST(
      request(
        `${VISITOR_CONSENT_COOKIE}=accepted`,
        "https://attacker.example",
      ),
    );
    expect(crossOrigin.status).toBe(403);
    expect(crossOrigin.cookies.get(VISITOR_ID_COOKIE)).toBeUndefined();
  });
});
