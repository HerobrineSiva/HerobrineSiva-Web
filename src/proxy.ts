import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAuthConfig } from "@/features/auth/server/supabase-server";

type PendingCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};

export async function proxy(request: NextRequest) {
  const config = getSupabaseAuthConfig();
  if (!config) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const responseHeaders = new Headers();
  const responseCookies = new Map<string, PendingCookie>();

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          responseCookies.set(
            JSON.stringify([name, options.domain ?? null, options.path ?? null]),
            { name, value, options },
          );
        });

        Object.entries(headers).forEach(([name, value]) => {
          responseHeaders.set(name, value);
        });

        response = NextResponse.next({ request });
        responseHeaders.forEach((value, name) => {
          response.headers.set(name, value);
        });
        responseCookies.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = await supabase.auth.getClaims();
  if (error) {
    console.error("Supabase Proxy session claim refresh failed", {
      code: error.code,
      status: error.status,
    });
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
