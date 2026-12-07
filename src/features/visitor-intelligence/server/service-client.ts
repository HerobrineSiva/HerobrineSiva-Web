import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function isServiceRoleKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;

  const [, payload, signature] = key.split(".");
  if (!payload || !signature) return false;

  try {
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { role?: unknown };
    return claims.role === "service_role";
  } catch {
    return false;
  }
}

export function getVisitorServiceClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !isServiceRoleKey(key)) return null;

  try {
    const parsedUrl = new URL(url);
    const localHttp =
      parsedUrl.protocol === "http:" &&
      (parsedUrl.hostname === "localhost" ||
        parsedUrl.hostname === "127.0.0.1");
    if (
      (parsedUrl.protocol !== "https:" && !localHttp) ||
      parsedUrl.username ||
      parsedUrl.password
    ) {
      return null;
    }

    return createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
  } catch {
    return null;
  }
}

export function getVisitorCookieSecret(): string | null {
  const secret = process.env.VISITOR_ANALYTICS_COOKIE_SECRET;
  return secret && Buffer.byteLength(secret, "utf8") >= 32 ? secret : null;
}

export function getVisitorRetentionDays(): number {
  const value = Number(process.env.VISITOR_ANALYTICS_RETENTION_DAYS ?? 180);
  return Number.isInteger(value) && value >= 30 && value <= 730 ? value : 180;
}
