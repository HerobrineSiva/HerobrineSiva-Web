import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export type SupabaseAuthConfig = {
  url: string;
  anonKey: string;
};

export function isPublicSupabaseKey(key: string): boolean {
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

export function getSupabaseAuthConfig(): SupabaseAuthConfig | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  try {
    const parsed = new URL(url);
    const localHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

    if (
      (parsed.protocol !== "https:" && !localHttp) ||
      parsed.username ||
      parsed.password ||
      !isPublicSupabaseKey(anonKey)
    ) {
      return null;
    }
  } catch {
    return null;
  }

  return { url, anonKey };
}

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const config = getSupabaseAuthConfig();
  if (!config) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // In Server Components, writing cookies is not allowed by Next.js.
          // Ignored here; sessions are refreshed in Server Actions and Route Handlers.
        }
      },
    },
  });
}
