"use server";

import { redirect } from "next/navigation";
import { validateAdminReturnTo } from "@/features/auth/lib/return-to";
import { validateCredentials } from "@/features/auth/lib/validation";
import { requireAdmin } from "@/features/auth/server/access";
import { getAuthProvider } from "@/features/auth/server/provider";
import type { AuthSignInState } from "@/features/auth/types";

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

  const returnTo = validateAdminReturnTo(formData.get("returnTo"));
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
      message: "Authentication is not configured. No credentials were checked or stored.",
    };
  }

  let session;
  try {
    session = await provider.signIn(validation.credentials);
  } catch {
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

  if (session.role !== "owner" && session.role !== "admin") {
    return {
      status: "forbidden",
      message: "This account is not authorized for the owner archive.",
    };
  }

  redirect(returnTo.destination);
}

export async function signOutAction() {
  await requireAdmin();
  const provider = getAuthProvider();

  if (!provider) {
    redirect("/auth/sign-in?notice=error");
  }

  try {
    await provider.signOut();
  } catch {
    redirect("/auth/sign-in?notice=error");
  }

  redirect("/auth/sign-in?notice=signed-out");
}