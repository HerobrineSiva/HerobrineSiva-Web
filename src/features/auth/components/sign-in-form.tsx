"use client";

import { continueWithGoogleAction } from "@/features/auth/server/actions";

export function SignInForm({ returnTo }: { returnTo: string }) {
  return (
    <form action={continueWithGoogleAction} className="auth-provider-actions">
      <input type="hidden" name="returnTo" value={returnTo} />
      <button className="auth-submit auth-submit--google" type="submit">
        Continue with Google
      </button>
    </form>
  );
}
