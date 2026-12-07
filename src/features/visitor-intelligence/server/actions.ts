"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/features/auth/server/access";
import { getAuthProvider, getAuthState } from "@/features/auth/server/provider";
import { getVisitorServiceClient } from "@/features/visitor-intelligence/server/service-client";
import {
  VISITOR_CONSENT_COOKIE,
  VISITOR_ID_COOKIE,
  verifyVisitorCookie,
} from "@/features/visitor-intelligence/server/cookies";
import { getAdminSupabaseClient } from "@/services/database/server";

export type VisitorLinkState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function beginVisitorGoogleSignInAction() {
  const cookieStore = await cookies();
  const visitorId = verifyVisitorCookie(
    "visitor",
    cookieStore.get(VISITOR_ID_COOKIE)?.value,
  );
  if (
    cookieStore.get(VISITOR_CONSENT_COOKIE)?.value !== "accepted" ||
    !visitorId
  ) {
    redirect("/visitor/link?notice=consent");
  }

  const provider = getAuthProvider();
  if (!provider?.signInWithGoogle) {
    redirect("/visitor/link?notice=unavailable");
  }

  let destination: string | null;
  try {
    destination = await provider.signInWithGoogle("/visitor/link");
  } catch {
    redirect("/visitor/link?notice=unavailable");
  }
  if (destination) redirect(destination);
  redirect("/visitor/link?notice=unavailable");
}

export async function linkVisitorHistoryAction(
  _previousState: VisitorLinkState,
  formData: FormData,
): Promise<VisitorLinkState> {
  if (formData.get("confirmLink") !== "on") {
    return {
      status: "error",
      message: "Confirm that you want to link this browser's visitor history.",
    };
  }

  const cookieStore = await cookies();
  if (cookieStore.get(VISITOR_CONSENT_COOKIE)?.value !== "accepted") {
    return {
      status: "error",
      message: "Visitor analytics consent is required before linking history.",
    };
  }

  const visitorId = verifyVisitorCookie(
    "visitor",
    cookieStore.get(VISITOR_ID_COOKIE)?.value,
  );
  if (!visitorId) {
    return {
      status: "error",
      message: "This browser's verified visitor record is unavailable.",
    };
  }

  const auth = await getAuthState();
  if (
    auth.status !== "authenticated" ||
    ((auth.session.role === "owner" || auth.session.role === "admin") &&
      auth.session.mfaVerified !== true)
  ) {
    return {
      status: "error",
      message: "Sign in and complete any required verification before linking.",
    };
  }

  const provider = auth.session.provider;
  if (provider !== "google" && provider !== "email") {
    return {
      status: "error",
      message: "The authenticated account provider could not be verified.",
    };
  }

  const service = getVisitorServiceClient();
  if (!service) {
    return {
      status: "error",
      message: "Secure account linking is unavailable in this environment.",
    };
  }

  const linked = await service.rpc("link_visitor_account", {
    p_visitor_id: visitorId,
    p_account_id: auth.session.subject,
    p_provider: provider,
  });
  if (linked.error) {
    console.error("Visitor account linking failed.", linked.error.message);
    return {
      status: "error",
      message:
        linked.error.code === "23505"
          ? "This visitor history is already linked to another account."
          : "Visitor history could not be linked. Please try again later.",
    };
  }

  revalidatePath("/admin/guestbook");
  return {
    status: "success",
    message:
      linked.data === "already_linked"
        ? "This browser history is already linked to your account."
        : "This browser's visitor history is now linked to your authenticated account.",
  };
}

export async function deleteVisitorHistoryAction(formData: FormData) {
  await requireAdmin("/admin/guestbook");
  const visitorId = formData.get("visitorId");
  const confirmation = formData.get("confirmation");
  if (
    typeof visitorId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      visitorId,
    ) ||
    confirmation !== "DELETE"
  ) {
    redirect("/admin/guestbook?notice=invalid-delete");
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    redirect("/admin/guestbook?notice=delete-unavailable");
  }

  const deletion = await database.client.rpc("withdraw_visitor_analytics", {
    p_visitor_id: visitorId,
  });
  if (deletion.error) {
    console.error("Administrator visitor-history deletion failed.", deletion.error.message);
    redirect("/admin/guestbook?notice=delete-error");
  }

  revalidatePath("/admin/guestbook");
  redirect("/admin/guestbook?notice=visitor-deleted");
}
