"use client";

import { useActionState } from "react";
import { signInAction } from "@/features/auth/server/actions";
import type { AuthSignInState } from "@/features/auth/types";
import { continueWithGoogleAction } from "@/features/auth/server/actions";

const initialState: AuthSignInState = { status: "idle" };

export function SignInForm({ returnTo }: { returnTo: string }) {
  const [state, action, pending] = useActionState(signInAction, initialState);
  const emailError = state.fieldErrors?.email;
  const passwordError = state.fieldErrors?.password;

  return (
    <>
      <form action={continueWithGoogleAction} className="auth-provider-actions">
        <input type="hidden" name="returnTo" value={returnTo} />
        <button className="auth-submit auth-submit--google" type="submit">
          Continue with Google
        </button>
      </form>

      <div className="auth-divider" aria-hidden="true">
        <span>or</span>
      </div>

      <form className="auth-sign-in-form" action={action}>
        <input type="hidden" name="returnTo" value={returnTo} />
        <div className="auth-form-field">
          <label htmlFor="auth-email">Email address</label>
          <input
            autoComplete="username"
            aria-describedby={emailError ? "auth-email-error" : undefined}
            aria-invalid={emailError ? true : undefined}
            id="auth-email"
            maxLength={320}
            name="email"
            required
            type="email"
          />
          {emailError && (
            <p className="auth-field-error" id="auth-email-error" role="alert">
              {emailError}
            </p>
          )}
        </div>
        <div className="auth-form-field">
          <label htmlFor="auth-password">Password</label>
          <input
            autoComplete="current-password"
            aria-describedby={passwordError ? "auth-password-error" : undefined}
            aria-invalid={passwordError ? true : undefined}
            id="auth-password"
            maxLength={1024}
            name="password"
            required
            type="password"
          />
          {passwordError && (
            <p className="auth-field-error" id="auth-password-error" role="alert">
              {passwordError}
            </p>
          )}
        </div>
        {state.message && (
          <p className="auth-form-message" role="alert">
            {state.message}
          </p>
        )}
        <button className="auth-submit" disabled={pending} type="submit">
          {pending ? "VERIFYING ACCESS..." : "ENTER THE ARCHIVE"}
        </button>
        <p aria-live="polite" className="auth-pending" role="status">
          {pending ? "Verifying access..." : ""}
        </p>
      </form>
    </>
  );
}