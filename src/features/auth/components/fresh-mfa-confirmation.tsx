"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  MorphingActionButton,
  type MorphingActionState,
} from "@/components/ui/morphing-action-button";
import { ShimmerReveal } from "@/components/ui/shimmer-reveal";

export type FreshMfaOperationResult = {
  success: boolean;
  message: string;
};

export function FreshMfaConfirmation({
  operation,
  description,
  confirmCompletedLabel = "Confirmed ✓",
  onCancel,
  onConfirm,
}: {
  operation: string;
  description?: string;
  confirmCompletedLabel?: string;
  onCancel: () => void;
  onConfirm: (code: string) => Promise<FreshMfaOperationResult>;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirmState, setConfirmState] = useState<MorphingActionState>("idle");
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const mountedRef = useRef(true);
  const closeTimeoutRef = useRef<number | null>(null);
  const isBusyOrCompleted =
    pending || confirmState === "processing" || confirmState === "completed";

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const submit = () => {
    if (isBusyOrCompleted || inFlight.current) return;
    if (!/^\d{6}$/.test(code)) {
      setFeedback("Enter a valid six-digit authenticator code.");
      return;
    }

    inFlight.current = true;
    setFeedback("");
    setConfirmState("processing");
    startTransition(async () => {
      try {
        const result = await onConfirm(code);
        if (!mountedRef.current) return;
        setFeedback(result.message);
        setCode("");
        if (result.success) {
          setConfirmState("completed");
          closeTimeoutRef.current = window.setTimeout(() => {
            if (mountedRef.current) {
              onCancel();
            }
          }, 900);
        } else {
          setConfirmState("idle");
        }
      } catch {
        if (!mountedRef.current) return;
        setFeedback("The operation could not be completed. Check the current record before retrying.");
        setConfirmState("idle");
      } finally {
        if (mountedRef.current) {
          setCode("");
        }
        inFlight.current = false;
      }
    });
  };

  const cancel = () => {
    if (isBusyOrCompleted || inFlight.current) return;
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
          <MorphingActionButton
            completedLabel={confirmCompletedLabel}
            disabled={code.length !== 6 && confirmState === "idle"}
            idleLabel="Confirm operation"
            onClick={submit}
            processingLabel="Verifying and applying"
            state={
              confirmState === "completed"
                ? "completed"
                : pending
                  ? "processing"
                  : confirmState
            }
          />
          <button
            className="admin-action-button admin-action-button--ghost"
            disabled={isBusyOrCompleted}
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
