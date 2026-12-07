import "server-only";
import { getServiceRoleSupabaseClient } from "@/services/database/service-role";

export function getVisitorServiceClient() {
  return getServiceRoleSupabaseClient();
}

export function getVisitorCookieSecret(): string | null {
  const secret = process.env.VISITOR_ANALYTICS_COOKIE_SECRET;
  return secret && Buffer.byteLength(secret, "utf8") >= 32 ? secret : null;
}

export function getVisitorRetentionDays(): number {
  const value = Number(process.env.VISITOR_ANALYTICS_RETENTION_DAYS ?? 180);
  return Number.isInteger(value) && value >= 30 && value <= 730 ? value : 180;
}
