import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getVisitorCookieSecret } from "@/features/visitor-intelligence/server/service-client";

export const VISITOR_ID_COOKIE = "archive_visitor_id";
export const VISITOR_SESSION_COOKIE = "archive_visitor_session";
export const VISITOR_CONSENT_COOKIE = "visitor_analytics_consent";

function sign(kind: "visitor" | "session", id: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`${kind}:${id}`)
    .digest("base64url");
}

export function signVisitorCookie(
  kind: "visitor" | "session",
  id: string,
): string | null {
  const secret = getVisitorCookieSecret();
  if (!secret) return null;
  return `${id}.${sign(kind, id, secret)}`;
}

export function verifyVisitorCookie(
  kind: "visitor" | "session",
  value: string | undefined,
): string | null {
  const secret = getVisitorCookieSecret();
  if (!secret || !value) return null;

  const [id, signature, extra] = value.split(".");
  if (
    extra !== undefined ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id ?? "",
    ) ||
    !signature
  ) {
    return null;
  }

  const expected = Buffer.from(sign(kind, id, secret), "base64url");
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  return id;
}

export function setVisitorCookie(
  response: NextResponse,
  name: string,
  kind: "visitor" | "session",
  id: string,
  maxAge: number,
) {
  const value = signVisitorCookie(kind, id);
  if (!value) return false;
  response.cookies.set(name, value, {
    httpOnly: true,
    maxAge,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return true;
}

export function getVerifiedCookie(
  request: NextRequest,
  name: string,
  kind: "visitor" | "session",
) {
  return verifyVisitorCookie(kind, request.cookies.get(name)?.value);
}

export function clearVisitorCookies(response: NextResponse) {
  for (const name of [VISITOR_ID_COOKIE, VISITOR_SESSION_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      maxAge: 0,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
}
