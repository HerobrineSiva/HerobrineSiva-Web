import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/features/auth/server/supabase-server";
import { validateAdminReturnTo } from "@/features/auth/lib/return-to";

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

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(new URL(destination, requestUrl.origin));
      }
    }
  }

  return NextResponse.redirect(
    new URL(
      `/auth/sign-in?returnTo=${encodeURIComponent(destination)}&notice=error`,
      requestUrl.origin,
    ),
  );
}
