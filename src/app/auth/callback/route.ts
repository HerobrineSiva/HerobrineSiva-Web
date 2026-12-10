import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/features/auth/server/supabase-server";
import { validateAdminReturnTo } from "@/features/auth/lib/return-to";
import { resolvePublicAppOrigin } from "@/features/auth/lib/public-origin";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const returnTo = requestUrl.searchParams.get("returnTo");
  const validated = validateAdminReturnTo(returnTo);
  const destination = validated.valid
    ? validated.destination
    : returnTo === "/visitor/link"
      ? "/visitor/link"
      : "/admin";

  let appOrigin: string;
  try {
    appOrigin = resolvePublicAppOrigin(
      requestUrl.searchParams.get("appOrigin"),
    );
  } catch {
    return NextResponse.json(
      { error: "The OAuth callback origin is not configured." },
      { status: 503 },
    );
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(new URL(destination, appOrigin));
      }
    }
  }

  return NextResponse.redirect(
    new URL(
      `/auth/sign-in?returnTo=${encodeURIComponent(destination)}&notice=error`,
      appOrigin,
    ),
  );
}
