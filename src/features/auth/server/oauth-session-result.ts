import type { SupabaseClient } from "@supabase/supabase-js";

export type OAuthResultStatus =
  | "success"
  | "authentication-failed"
  | "unauthorized"
  | "session-missing";

export type OAuthResultReason =
  | "oauth-return-error"
  | "exchange-failed"
  | "session-unavailable"
  | "verification-unavailable";

export type OAuthSessionResult = {
  status: OAuthResultStatus;
  reason?: OAuthResultReason;
};

export async function getOAuthSessionResult(
  supabase: SupabaseClient,
  { requireAdminAccess = true }: { requireAdminAccess?: boolean } = {},
): Promise<OAuthSessionResult> {
  let phase: "session" | "authorization" = "session";

  try {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (
      userError ||
      sessionError ||
      !user ||
      !session?.expires_at ||
      session.user.id !== user.id ||
      session.expires_at * 1000 <= Date.now()
    ) {
      return { status: "session-missing", reason: "session-unavailable" };
    }

    if (!requireAdminAccess) {
      return { status: "success" };
    }

    phase = "authorization";
    const { data: userRow, error: roleError } = await supabase
      .from("users")
      .select("role, disabled_at")
      .eq("id", user.id)
      .maybeSingle();

    if (roleError) {
      return {
        status: "authentication-failed",
        reason: "verification-unavailable",
      };
    }

    if (
      !userRow ||
      userRow.disabled_at !== null ||
      (userRow.role !== "owner" &&
        userRow.role !== "admin" &&
        userRow.role !== "visitor") ||
      userRow.role === "visitor"
    ) {
      return { status: "unauthorized" };
    }

    return { status: "success" };
  } catch {
    return phase === "session"
      ? { status: "session-missing", reason: "session-unavailable" }
      : {
          status: "authentication-failed",
          reason: "verification-unavailable",
        };
  }
}
