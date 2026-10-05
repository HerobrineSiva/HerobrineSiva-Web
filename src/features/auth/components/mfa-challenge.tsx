"use client";

import { useActionState } from "react";
import { verifyMfaAction } from "@/features/auth/server/actions";
import type { AuthMfaState } from "@/features/auth/types";

const initialState: AuthMfaState = { status: "idle" };

export function MfaChallenge({
  returnTo,
  notice,
}: {
  returnTo: string;
  notice?: "invalid_code";
}) {
  const [state, action, pending] = useActionState(verifyMfaAction, initialState);

  return (
    <section className="auth-panel archive-surface" aria-labelledby="mfa-panel-title">
      <div className="auth-panel__artifact" aria-hidden="true">
        <span>SECOND FACTOR REQUIRED</span>
        <span className="auth-panel__seal">MFA</span>
        <span>GOOGLE AUTHENTICATOR</span>
      </div>

      <div className="auth-panel__content">
        <p className="page-eyebrow">OWNER ACCESS</p>
        <h2 id="mfa-panel-title">VERIFY YOUR IDENTITY</h2>

        {notice === "invalid_code" && (
          <p className="auth-notice" role="alert">
            The verification code was invalid or expired. Please try again.
          </p>
        )}

        <p className="auth-state-message">
          Enter the 6-digit code from your Google Authenticator app to continue.
        </p>

        <form action={action} className="auth-sign-in-form auth-mfa-form">
          <input type="hidden" name="returnTo" value={returnTo} />
          <div className="auth-form-field">
            <label htmlFor="mfa-code">Verification code</label>
            <input
              autoComplete="one-time-code"
              aria-invalid={state.fieldErrors?.code ? true : undefined}
              aria-describedby={state.fieldErrors?.code ? "mfa-code-error" : undefined}
              id="mfa-code"
              inputMode="numeric"
              maxLength={6}
              minLength={6}
              name="code"
              pattern="[0-9]{6}"
              required
              type="text"
            />
            {state.fieldErrors?.code && (
              <p className="auth-field-error" id="mfa-code-error" role="alert">
                {state.fieldErrors.code}
              </p>
            )}
          </div>

          {state.message && (
            <p className="auth-form-message" role="alert">
              {state.message}
            </p>
          )}

          <button className="auth-submit" disabled={pending} type="submit">
            {pending ? "VERIFYING CODE..." : "VERIFY MFA"}
          </button>

          <p aria-live="polite" className="auth-pending" role="status">
            {pending ? "Checking your authenticator code..." : ""}
          </p>
        </form>
      </div>
    </section>
  );
}