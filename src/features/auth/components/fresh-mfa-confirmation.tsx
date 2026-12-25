"use client";

import { useId, useRef, useState, useTransition } from "react";
import { ShimmerReveal } from "@/components/ui/shimmer-reveal";

export type FreshMfaOperationResult = {
  success: boolean;
  message: string;
};

export function FreshMfaConfirmation({
  operation,
  description,
  onCancel,
  onConfirm,
}: {
  operation: string;
  description?: string;
  onCancel: () => void;
  onConfirm: (code: string) => Promise<FreshMfaOperationResult>;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);

  const submit = () => {
    if (pending || inFlight.current) return;
    if (!/^\d{6}$/.test(code)) {
      setFeedback("Enter a valid six-digit authenticator code.");
      return;
    }

    inFlight.current = true;
    setFeedback("");
    startTransition(async () => {
      try {
        const result = await onConfirm(code);
        setFeedback(result.message);
        setCode("");
        if (result.success) onCancel();
      } catch {
        setFeedback("The operation could not be completed. Check the current record before retrying.");
      } finally {
        setCode("");
        inFlight.current = false;
      }
    });
  };

  const cancel = () => {
    setCode("");
    setFeedback("");
    onCancel();
  };

  return (
    <ShimmerReveal revealKey={id}>
      <section
        aria-labelledby={`${id}-title`}
        className="fresh-mfa-confirmation"
      >
      <h3 id={`${id}-title`}>Confirm this operation</h3>
      <p>
        Authorize: <strong>{operation}</strong>
      </p>
      {description && <p>{description}</p>}
      <p>Enter a fresh six-digit code from your authenticator app.</p>
      <div role="group" aria-labelledby={`${id}-title`}>
        <label htmlFor={`${id}-code`}>Authenticator code</label>
        <input
          autoComplete="one-time-code"
          autoFocus
          id={`${id}-code`}
          inputMode="numeric"
          maxLength={6}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
          }}
          onChange={(event) =>
            setCode(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))
          }
          pattern="[0-9]{6}"
          required
          type="text"
          value={code}
        />
        {feedback && (
          <p
            aria-live="polite"
            className="fresh-mfa-confirmation__feedback"
            role={pending ? "status" : "alert"}
          >
            {feedback}
          </p>
        )}
        {pending && (
          <p aria-live="polite" className="admin-visually-hidden" role="status">
            Verifying the fresh authenticator code and applying the operation.
          </p>
        )}
        <div className="fresh-mfa-confirmation__actions">
          <button className="admin-action-button" disabled={pending || code.length !== 6} onClick={submit} type="button">
            {pending ? "Verifying and applying…" : "Confirm operation"}
          </button>
          <button
            className="admin-action-button admin-action-button--ghost"
            disabled={pending}
            onClick={cancel}
            type="button"
          >
            Cancel
          </button>
        </div>
      </div>
      </section>
    </ShimmerReveal>
  );
}
