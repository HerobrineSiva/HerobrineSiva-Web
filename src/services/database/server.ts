import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/features/auth/server/access";
import { getAuthProvider, getAuthState } from "@/features/auth/server/provider";
import type { AuthSession } from "@/features/auth/types";

export type DatabaseClientResult =
  | { status: "available"; client: SupabaseClient }
  | {
      status: "unavailable";
      reason:
        | "missing_configuration"
        | "invalid_configuration"
        | "provider_not_configured"
        | "database_token_unavailable";
    }
  | { status: "error"; reason: "client_initialization_failed" | "provider_error" };

type SupabaseConfiguration = {
  url: string;
  anonKey: string;
};

function isPublicSupabaseKey(key: string) {
  if (key.startsWith("sb_publishable_")) {
    return true;
  }

  const [, payload, signature] = key.split(".");
  if (!payload || !signature) {
    return false;
  }

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: unknown;
    };
    return claims.role === "anon";
  } catch {
    return false;
  }
}

function getConfiguration():
  | { status: "available"; configuration: SupabaseConfiguration }
  | { status: "unavailable"; reason: "missing_configuration" | "invalid_configuration" } {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return { status: "unavailable", reason: "missing_configuration" };
  }

  try {
    const parsedUrl = new URL(url);
    const localHttp =
      parsedUrl.protocol === "http:" &&
      (parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1");

    if (
      (parsedUrl.protocol !== "https:" && !localHttp) ||
      parsedUrl.username ||
      parsedUrl.password ||
      !isPublicSupabaseKey(anonKey)
    ) {
      return { status: "unavailable", reason: "invalid_configuration" };
    }
  } catch {
    return { status: "unavailable", reason: "invalid_configuration" };
  }

  return { status: "available", configuration: { url, anonKey } };
}

function createServerClient(
  configuration: SupabaseConfiguration,
  accessToken?: string,
): SupabaseClient {
  return createClient(configuration.url, configuration.anonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    ...(accessToken
      ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } }
      : {}),
  });
}

function tokenMatchesSession(accessToken: string, subject: string) {
  const [, payload, signature] = accessToken.split(".");
  if (!payload || !signature) {
    return false;
  }

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: unknown;
      role?: unknown;
      sub?: unknown;
    };

    return (
      claims.sub === subject &&
      claims.role === "authenticated" &&
      typeof claims.exp === "number" &&
      claims.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

async function getClientForSession(
  session: AuthSession,
  configuration: SupabaseConfiguration,
): Promise<DatabaseClientResult> {
  const provider = getAuthProvider();
  if (!provider?.getDatabaseAccessToken) {
    return {
      status: "unavailable",
      reason: "provider_not_configured",
    };
  }

  let accessToken: string | null;
  try {
    accessToken = await provider.getDatabaseAccessToken(session);
  } catch {
    return { status: "error", reason: "provider_error" };
  }
  if (!accessToken || !tokenMatchesSession(accessToken, session.subject)) {
    return {
      status: "unavailable",
      reason: "database_token_unavailable",
    };
  }

  try {
    return {
      status: "available",
      client: createServerClient(configuration, accessToken),
    };
  } catch {
    return { status: "error", reason: "client_initialization_failed" };
  }
}

export function getPublicSupabaseClient(): DatabaseClientResult {
  const configured = getConfiguration();
  if (configured.status !== "available") {
    return configured;
  }

  try {
    return {
      status: "available",
      client: createServerClient(configured.configuration),
    };
  } catch {
    return { status: "error", reason: "client_initialization_failed" };
  }
}

export async function getAuthenticatedSupabaseClient(): Promise<
  DatabaseClientResult | { status: "unauthenticated" }
> {
  const authState = await getAuthState();
  if (authState.status === "unauthenticated") {
    return { status: "unauthenticated" };
  }
  if (authState.status !== "authenticated") {
    if (authState.status === "error") {
      return { status: "error", reason: "provider_error" };
    }
    return { status: "unavailable", reason: "provider_not_configured" };
  }

  const configured = getConfiguration();
  if (configured.status !== "available") {
    return configured;
  }

  return getClientForSession(authState.session, configured.configuration);
}

export async function getAdminSupabaseClient(): Promise<DatabaseClientResult> {
  const session = await requireAdmin();
  const configured = getConfiguration();
  if (configured.status !== "available") {
    return configured;
  }

  return getClientForSession(session, configured.configuration);
}