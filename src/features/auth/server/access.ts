import "server-only";
import { redirect } from "next/navigation";
import { validateAdminReturnTo } from "@/features/auth/lib/return-to";
import { getAuthState } from "@/features/auth/server/provider";
import type { AuthSession } from "@/features/auth/types";

function hasAdminAccess(session: AuthSession) {
  return session.role === "owner" || session.role === "admin";
}

export async function requireAdmin(returnTo = "/admin"): Promise<AuthSession> {
  const target = validateAdminReturnTo(returnTo);
  const state = await getAuthState();

  if (state.status === "mfa_required" && hasAdminAccess(state.session)) {
    redirect(`/auth/mfa?returnTo=${encodeURIComponent(target.destination)}`);
  }

  if (state.status === "authenticated" && hasAdminAccess(state.session)) {
    return state.session;
  }

  if (state.status === "authenticated") {
    redirect(`/auth/access-denied?returnTo=${encodeURIComponent(target.destination)}`);
  }

  const errorNotice = state.status === "error" ? "&notice=error" : "";
  redirect(
    `/auth/sign-in?returnTo=${encodeURIComponent(target.destination)}${errorNotice}`,
  );
}