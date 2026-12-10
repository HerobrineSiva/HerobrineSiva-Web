"use client";

import { useRef } from "react";
import { continueWithGoogleAction } from "@/features/auth/server/actions";

export function SignInForm({ returnTo }: { returnTo: string }) {
  const appOriginInput = useRef<HTMLInputElement>(null);

  return (
    <form
      action={continueWithGoogleAction}
      className="auth-provider-actions"
      onSubmit={() => {
        if (appOriginInput.current) {
          appOriginInput.current.value = window.location.origin;
        }
      }}
    >
      <input type="hidden" name="returnTo" value={returnTo} />
      <input
        ref={appOriginInput}
        type="hidden"
        name="appOrigin"
        defaultValue=""
      />
      <button className="auth-submit auth-submit--google" type="submit">
        Continue with Google
      </button>
    </form>
  );
}
