import "server-only";
import { validateMfaCode } from "@/features/auth/lib/validation";
import { requireAdmin } from "@/features/auth/server/access";
import { getAuthProvider } from "@/features/auth/server/provider";
import type { AuthSession } from "@/features/auth/types";

export type FreshAdminMfaResult =
  | { status: "verified"; session: AuthSession }
  | {
      status: "invalid" | "unavailable" | "error";
      message: string;
      fieldError?: string;
    };

export async function requireFreshAdminMfa(
  codeEntries: readonly unknown[],
  returnTo: string,
): Promise<FreshAdminMfaResult> {
  const session = await requireAdmin(returnTo);
  const validation = validateMfaCode(
    codeEntries.length === 1 ? codeEntries[0] : null,
  );
  if (!validation.success) {
    return {
      status: "invalid",
      message: validation.error,
      fieldError: validation.error,
    };
  }

  const provider = getAuthProvider();
  if (!provider?.verifyFreshMfa) {
    return {
      status: "unavailable",
      message: "Fresh TOTP verification is unavailable. No changes were made.",
    };
  }

  const verification = await provider.verifyFreshMfa(
    session,
    validation.code,
  );
  if (verification.status === "verified") {
    return { status: "verified", session };
  }
  if (verification.status === "invalid") {
    const message =
      "The code is invalid or its challenge has expired. Enter a new six-digit code.";
    return { status: "invalid", message, fieldError: message };
  }
  if (verification.status === "unavailable") {
    return {
      status: "unavailable",
      message:
        "A verified TOTP factor is unavailable for this account. No changes were made.",
    };
  }
  return {
    status: "error",
    message: "Fresh MFA could not be confirmed. No changes were made.",
  };
}
