"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validateSignInReturnTo } from "@/features/auth/lib/return-to";
import { validateCredentials, validateMfaCode } from "@/features/auth/lib/validation";
import { getAuthProvider, getAuthState } from "@/features/auth/server/provider";
import type { AuthMfaState, AuthSignInState } from "@/features/auth/types";

function isRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    ((error as { digest: string }).digest.startsWith("NEXT_REDIRECT") ||
      (error as { digest: string }).digest.startsWith("NEXT_NOT_FOUND"))
  );
}

export async function continueWithGoogleAction(formData: FormData) {
  const returnTo = validateSignInReturnTo(formData.get("returnTo"));
  if (!returnTo.valid) {
    redirect("/auth/sign-in?notice=error");
  }

  const provider = getAuthProvider();
  if (!provider?.signInWithGoogle) {
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(returnTo.destination)}&notice=error`);
  }

  try {
    const requestedOrigin = formData.get("appOrigin");
    const destination = await provider.signInWithGoogle(
      returnTo.destination,
      typeof requestedOrigin === "string" ? requestedOrigin : undefined,
    );
    if (destination) {
      redirect(destination);
    }
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(returnTo.destination)}&notice=error`);
  }

  redirect(`/auth/sign-in?returnTo=${encodeURIComponent(returnTo.destination)}&notice=error`);
}

export async function verifyMfaAction(
  _: AuthMfaState,
  formData: FormData,
): Promise<AuthMfaState> {
  const validation = validateMfaCode(formData.get("code"));
  const returnTo = validateSignInReturnTo(formData.get("returnTo"));

  if (!returnTo.valid) {
    return {
      status: "invalid",
      message: "The requested destination is not available.",
    };
  }

  if (!validation.success) {
    return {
      status: "invalid",
      fieldErrors: { code: validation.error },
      message: validation.error,
    };
  }

  const provider = getAuthProvider();
  if (!provider?.verifyMfa) {
    return {
      status: "unavailable",
      message: "TOTP verification is unavailable until the Supabase Google provider and MFA configuration are complete.",
    };
  }

  const state = await getAuthState();
  if (state.status !== "mfa_required" && state.status !== "authenticated") {
    redirect(`/auth/sign-in?returnTo=${encodeURIComponent(returnTo.destination)}`);
  }

  const session = state.session;
  if (session.role !== "owner" && session.role !== "admin") {
    redirect(`/auth/access-denied?returnTo=${encodeURIComponent(returnTo.destination)}`);
  }

  try {
    const verified = await provider.verifyMfa(session, validation.code);
    if (verified) {
      revalidatePath("/", "layout");
      redirect(returnTo.destination);
    }

    return {
      status: "invalid",
      message: "That verification code is expired or invalid. Please try again.",
    };
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    return {
      status: "error",
      message: "The MFA check could not be completed. Please try again later.",
    };
  }
}

export async function signInAction(
  _previousState: AuthSignInState,
  formData: FormData,
): Promise<AuthSignInState> {
  const validation = validateCredentials(
    formData.get("email"),
    formData.get("password"),
  );

  if (!validation.success) {
    return { status: "invalid", fieldErrors: validation.errors };
  }

  const returnTo = validateSignInReturnTo(formData.get("returnTo"));
  if (!returnTo.valid) {
    return {
      status: "invalid",
      message: "The requested destination is not available.",
    };
  }

  const provider = getAuthProvider();
  if (!provider) {
    return {
      status: "unavailable",
      message: "Authentication is not configured. Add the Supabase provider and Google OAuth settings before enabling owner sign-in.",
    };
  }

  let session;
  try {
    session = await provider.signIn(validation.credentials);
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    return {
      status: "error",
      message: "Access could not be verified. Please try again later.",
    };
  }

  if (!session) {
    return {
      status: "unauthenticated",
      message: "Those credentials could not be verified.",
    };
  }

  revalidatePath("/", "layout");

  if (session.role !== "owner" && session.role !== "admin") {
    return {
      status: "forbidden",
      message: "This account is not authorized for the owner archive.",
    };
  }

  if (session.mfaVerified === false) {
    redirect(`/auth/mfa?returnTo=${encodeURIComponent(returnTo.destination)}`);
  }

  redirect(returnTo.destination);
}

export async function signOutAction() {
  const provider = getAuthProvider();

  if (!provider) {
    redirect("/auth/sign-in?notice=error");
  }

  try {
    await provider.signOut();
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    redirect("/auth/sign-in?notice=error");
  }

  revalidatePath("/", "layout");
  redirect("/auth/sign-in?notice=signed-out");
}
